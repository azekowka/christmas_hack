/**
 * Secret Santa draw algorithm.
 *
 * Pure and deterministic given an RNG, so it is fully unit-tested
 * (see algorithm.test.ts). It runs ONLY on the server (src/lib/draw/run.ts);
 * the database re-validates the result in public.commit_draw before storing.
 *
 * Rules:
 *  - everyone gives exactly once and receives exactly once;
 *  - nobody gives to themselves;
 *  - excluded pairs (couples, families) never give to each other — exclusions
 *    are symmetric;
 *  - if that is impossible, we say so clearly instead of breaking a rule.
 *
 * Strategy:
 *  1. Try to build ONE big loop (A→B→C→…→A). It is the classic Secret Santa
 *     shape: no mutual pairs, so nobody can guess their Santa by elimination.
 *     Randomised DFS with a step budget keeps it fast even with exclusions.
 *  2. If no single loop is found (heavy exclusions), fall back to a perfect
 *     bipartite matching (Kuhn's augmenting paths on shuffled adjacency),
 *     which finds a valid assignment whenever one exists. Among a few
 *     random matchings we prefer one without mutual pairs.
 */

export type ParticipantId = string;
export type Pair = { giver: ParticipantId; receiver: ParticipantId };
export type Exclusion = readonly [ParticipantId, ParticipantId];
export type Rng = () => number; // uniform in [0, 1)

export const MIN_PARTICIPANTS = 3;

export type DrawSuccess = {
  ok: true;
  pairs: Pair[];
  strategy: "single_cycle" | "matching";
};

export type DrawFailure =
  | { ok: false; reason: "not_enough_participants"; minimum: number }
  | { ok: false; reason: "duplicate_participant" }
  | {
      ok: false;
      reason: "impossible";
      /** Participants who are excluded with everyone else (if any). */
      blocked: ParticipantId[];
    };

export type DrawResult = DrawSuccess | DrawFailure;

export type DrawOptions = {
  /** Upper bound on DFS steps for the single-loop search. */
  cycleStepBudget?: number;
  /** How many random matchings to try when avoiding mutual pairs. */
  matchingAttempts?: number;
};

/** Cryptographically secure RNG: the draw must not be predictable. */
export const secureRandom: Rng = () => {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
};

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** forbidden[i][j] === true  ⇔  i must not give to j. */
function buildForbidden(
  participants: readonly ParticipantId[],
  exclusions: readonly Exclusion[],
): boolean[][] {
  const n = participants.length;
  const index = new Map(participants.map((p, i) => [p, i] as const));
  const forbidden = range(n).map((i) => range(n).map((j) => i === j));
  for (const [a, b] of exclusions) {
    const ia = index.get(a);
    const ib = index.get(b);
    // exclusions mentioning people who are no longer in the group are ignored
    if (ia === undefined || ib === undefined || ia === ib) continue;
    forbidden[ia][ib] = true;
    forbidden[ib][ia] = true;
  }
  return forbidden;
}

function findSingleCycle(
  n: number,
  forbidden: boolean[][],
  rng: Rng,
  budget: number,
): number[] | null {
  const start = Math.floor(rng() * n);
  const path = [start];
  const used = new Array<boolean>(n).fill(false);
  used[start] = true;
  let steps = 0;

  const dfs = (): boolean => {
    if (++steps > budget) return false;
    const last = path[path.length - 1];
    if (path.length === n) return !forbidden[last][start];
    const candidates = shuffle(
      range(n).filter((j) => !used[j] && !forbidden[last][j]),
      rng,
    );
    for (const j of candidates) {
      used[j] = true;
      path.push(j);
      if (dfs()) return true;
      path.pop();
      used[j] = false;
      if (steps > budget) return false;
    }
    return false;
  };

  return dfs() ? path : null;
}

/** Returns receiverOf[giver] or null if no perfect matching exists. */
function findPerfectMatching(
  n: number,
  forbidden: boolean[][],
  rng: Rng,
): number[] | null {
  const adj = range(n).map((i) =>
    shuffle(
      range(n).filter((j) => !forbidden[i][j]),
      rng,
    ),
  );
  const giverOf = new Array<number>(n).fill(-1);

  const augment = (g: number, seen: boolean[]): boolean => {
    for (const r of adj[g]) {
      if (seen[r]) continue;
      seen[r] = true;
      if (giverOf[r] === -1 || augment(giverOf[r], seen)) {
        giverOf[r] = g;
        return true;
      }
    }
    return false;
  };

  for (const g of shuffle(range(n), rng)) {
    if (!augment(g, new Array<boolean>(n).fill(false))) return null;
  }

  const receiverOf = new Array<number>(n);
  giverOf.forEach((g, r) => {
    receiverOf[g] = r;
  });
  return receiverOf;
}

function countMutualPairs(receiverOf: number[]): number {
  let mutual = 0;
  receiverOf.forEach((r, g) => {
    if (receiverOf[r] === g && g < r) mutual++;
  });
  return mutual;
}

export function drawAssignments(
  participants: readonly ParticipantId[],
  exclusions: readonly Exclusion[] = [],
  rng: Rng = secureRandom,
  options: DrawOptions = {},
): DrawResult {
  const n = participants.length;
  if (new Set(participants).size !== n) {
    return { ok: false, reason: "duplicate_participant" };
  }
  if (n < MIN_PARTICIPANTS) {
    return { ok: false, reason: "not_enough_participants", minimum: MIN_PARTICIPANTS };
  }

  const forbidden = buildForbidden(participants, exclusions);

  const blocked = participants.filter((_, i) => forbidden[i].every(Boolean));
  if (blocked.length > 0) {
    return { ok: false, reason: "impossible", blocked };
  }

  const toPairs = (receiverOf: number[]): Pair[] =>
    receiverOf.map((r, g) => ({ giver: participants[g], receiver: participants[r] }));

  // 1) one big loop
  const cycle = findSingleCycle(n, forbidden, rng, options.cycleStepBudget ?? 20_000);
  if (cycle) {
    const receiverOf = new Array<number>(n);
    cycle.forEach((g, i) => {
      receiverOf[g] = cycle[(i + 1) % n];
    });
    return { ok: true, pairs: toPairs(receiverOf), strategy: "single_cycle" };
  }

  // 2) any valid assignment, preferring fewer mutual pairs
  let best: number[] | null = null;
  let bestMutual = Infinity;
  const attempts = Math.max(1, options.matchingAttempts ?? 25);
  for (let k = 0; k < attempts; k++) {
    const m = findPerfectMatching(n, forbidden, rng);
    if (!m) break; // existence does not depend on randomness
    const mutual = countMutualPairs(m);
    if (mutual < bestMutual) {
      best = m;
      bestMutual = mutual;
      if (mutual === 0) break;
    }
  }

  if (!best) return { ok: false, reason: "impossible", blocked: [] };
  return { ok: true, pairs: toPairs(best), strategy: "matching" };
}

/**
 * Independent check of a finished draw. Used by tests and by the server
 * right before committing (the database checks the same rules again).
 */
export function validateAssignment(
  participants: readonly ParticipantId[],
  exclusions: readonly Exclusion[],
  pairs: readonly Pair[],
): string[] {
  const errors: string[] = [];
  const set = new Set(participants);
  const givers = new Set<ParticipantId>();
  const receivers = new Set<ParticipantId>();
  const excluded = new Set(
    exclusions.flatMap(([a, b]) => [`${a}\u0000${b}`, `${b}\u0000${a}`]),
  );

  if (pairs.length !== participants.length) errors.push("pair_count_mismatch");
  for (const { giver, receiver } of pairs) {
    if (!set.has(giver) || !set.has(receiver)) errors.push("unknown_participant");
    if (giver === receiver) errors.push("self_gift");
    if (givers.has(giver)) errors.push("gives_twice");
    if (receivers.has(receiver)) errors.push("receives_twice");
    if (excluded.has(`${giver}\u0000${receiver}`)) errors.push("excluded_pair");
    givers.add(giver);
    receivers.add(receiver);
  }
  if (givers.size !== set.size || receivers.size !== set.size) errors.push("not_everyone_included");
  return [...new Set(errors)];
}
