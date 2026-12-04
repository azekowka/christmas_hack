import { describe, expect, it } from "vitest";
import {
  drawAssignments,
  MIN_PARTICIPANTS,
  secureRandom,
  validateAssignment,
  type Exclusion,
  type Pair,
  type Rng,
} from "./algorithm";

/** Small deterministic PRNG so failures are reproducible. */
function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

function cycleLengths(pairs: Pair[]): number[] {
  const next = new Map(pairs.map((p) => [p.giver, p.receiver]));
  const seen = new Set<string>();
  const lengths: number[] = [];
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    let len = 0;
    let cur = start;
    while (!seen.has(cur)) {
      seen.add(cur);
      cur = next.get(cur)!;
      len++;
    }
    lengths.push(len);
  }
  return lengths;
}

function expectValid(participants: string[], exclusions: Exclusion[], seed: number) {
  const result = drawAssignments(participants, exclusions, seeded(seed));
  expect(result.ok, `seed ${seed}`).toBe(true);
  if (!result.ok) throw new Error("unreachable");
  expect(validateAssignment(participants, exclusions, result.pairs)).toEqual([]);
  return result;
}

describe("drawAssignments — basic rules", () => {
  it("gives exactly once, receives exactly once, never to self (n = 3..60, many seeds)", () => {
    for (let n = MIN_PARTICIPANTS; n <= 60; n++) {
      for (let seed = 1; seed <= 15; seed++) {
        const ps = people(n);
        const { pairs } = expectValid(ps, [], seed * 1000 + n);
        expect(new Set(pairs.map((p) => p.giver)).size).toBe(n);
        expect(new Set(pairs.map((p) => p.receiver)).size).toBe(n);
        expect(pairs.every((p) => p.giver !== p.receiver)).toBe(true);
      }
    }
  });

  it("builds a single loop when there are no exclusions (no guessing by elimination)", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const ps = people(3 + (seed % 10));
      const result = expectValid(ps, [], seed);
      expect(result.strategy).toBe("single_cycle");
      expect(cycleLengths(result.pairs)).toEqual([ps.length]);
    }
  });

  it("works with the production secure RNG", () => {
    const ps = people(6);
    const result = drawAssignments(ps, [["p1", "p2"]], secureRandom);
    expect(result.ok).toBe(true);
    if (result.ok) expect(validateAssignment(ps, [["p1", "p2"]], result.pairs)).toEqual([]);
  });

  it("is random: different seeds give different results", () => {
    const ps = people(6);
    const outcomes = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const r = drawAssignments(ps, [], seeded(seed));
      if (r.ok) outcomes.add(JSON.stringify(r.pairs.map((p) => p.receiver)));
    }
    // 6 people → 5! = 120 possible loops; we should see plenty of them
    expect(outcomes.size).toBeGreaterThan(40);
  });

  it("does not depend on input order (every participant can get anyone allowed)", () => {
    const ps = people(4);
    const receiversOfP1 = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const r = drawAssignments(ps, [], seeded(seed));
      if (r.ok) receiversOfP1.add(r.pairs.find((p) => p.giver === "p1")!.receiver);
    }
    expect([...receiversOfP1].sort()).toEqual(["p2", "p3", "p4"]);
  });
});

describe("drawAssignments — exclusions", () => {
  it("never pairs excluded couples, in either direction", () => {
    const ps = people(6);
    const exclusions: Exclusion[] = [
      ["p1", "p2"],
      ["p3", "p4"],
    ];
    for (let seed = 1; seed <= 300; seed++) {
      const { pairs } = expectValid(ps, exclusions, seed);
      for (const { giver, receiver } of pairs) {
        const key = [giver, receiver].sort().join("-");
        expect(["p1-p2", "p3-p4"]).not.toContain(key);
      }
    }
  });

  it("supports families: nobody inside a family gifts another family member", () => {
    const family = ["p1", "p2", "p3"];
    const ps = people(7);
    const exclusions: Exclusion[] = [
      ["p1", "p2"],
      ["p1", "p3"],
      ["p2", "p3"],
    ];
    for (let seed = 1; seed <= 300; seed++) {
      const { pairs } = expectValid(ps, exclusions, seed);
      for (const { giver, receiver } of pairs) {
        expect(family.includes(giver) && family.includes(receiver)).toBe(false);
      }
    }
  });

  it("falls back to a valid assignment when only mutual pairs are possible", () => {
    // allowed: p1↔p2, p3↔p4 only
    const ps = people(4);
    const exclusions: Exclusion[] = [
      ["p1", "p3"],
      ["p1", "p4"],
      ["p2", "p3"],
      ["p2", "p4"],
    ];
    const result = expectValid(ps, exclusions, 42);
    expect(result.strategy).toBe("matching");
    const map = Object.fromEntries(result.pairs.map((p) => [p.giver, p.receiver]));
    expect(map).toEqual({ p1: "p2", p2: "p1", p3: "p4", p4: "p3" });
  });

  it("ignores exclusions that mention people no longer in the group", () => {
    const ps = people(4);
    expectValid(ps, [["p1", "ghost"], ["p2", "p2"]], 7);
  });

  it("handles a big corporate group with many exclusions quickly", () => {
    const ps = people(300);
    const exclusions: Exclusion[] = [];
    // teams of 5 must not gift inside their own team
    for (let t = 0; t < 60; t++) {
      const team = ps.slice(t * 5, t * 5 + 5);
      for (let i = 0; i < team.length; i++)
        for (let j = i + 1; j < team.length; j++) exclusions.push([team[i], team[j]]);
    }
    const started = performance.now();
    expectValid(ps, exclusions, 2024);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("still finds an assignment when a single loop is impossible but a matching exists", () => {
    // p1 may only gift p2; everyone else is free → p1 and p2 must swap gifts.
    const ps = people(5);
    const exclusions: Exclusion[] = [
      ["p1", "p3"],
      ["p1", "p4"],
      ["p1", "p5"],
    ];
    for (let seed = 1; seed <= 50; seed++) {
      const result = expectValid(ps, exclusions, seed);
      const map = Object.fromEntries(result.pairs.map((p) => [p.giver, p.receiver]));
      expect(map.p1).toBe("p2");
      expect(map.p2).toBe("p1");
    }
  });
});

describe("drawAssignments — impossible cases give a clear answer", () => {
  it("requires at least 3 participants", () => {
    expect(drawAssignments([], [], seeded(1))).toEqual({
      ok: false,
      reason: "not_enough_participants",
      minimum: 3,
    });
    expect(drawAssignments(people(2), [], seeded(1))).toMatchObject({
      ok: false,
      reason: "not_enough_participants",
    });
  });

  it("rejects duplicate participants", () => {
    expect(drawAssignments(["a", "b", "a"], [], seeded(1))).toEqual({
      ok: false,
      reason: "duplicate_participant",
    });
  });

  it("names the participant who is excluded with everyone", () => {
    const ps = people(4);
    const result = drawAssignments(
      ps,
      [
        ["p1", "p2"],
        ["p1", "p3"],
        ["p1", "p4"],
      ],
      seeded(3),
    );
    expect(result).toEqual({ ok: false, reason: "impossible", blocked: ["p1"] });
  });

  it("detects impossibility that no single person explains (Hall's condition)", () => {
    // 3 people, p1 and p2 excluded: both would have to gift p3 → impossible
    const result = drawAssignments(people(3), [["p1", "p2"]], seeded(5));
    expect(result).toEqual({ ok: false, reason: "impossible", blocked: [] });

    // 5 people, family p1-p2-p3: three givers but only p4/p5 to receive from them
    const result2 = drawAssignments(
      people(5),
      [
        ["p1", "p2"],
        ["p1", "p3"],
        ["p2", "p3"],
      ],
      seeded(9),
    );
    expect(result2).toMatchObject({ ok: false, reason: "impossible" });
  });
});

describe("validateAssignment", () => {
  const ps = ["a", "b", "c"];
  it("accepts a correct loop", () => {
    expect(
      validateAssignment(ps, [], [
        { giver: "a", receiver: "b" },
        { giver: "b", receiver: "c" },
        { giver: "c", receiver: "a" },
      ]),
    ).toEqual([]);
  });
  it("catches every kind of broken draw", () => {
    expect(validateAssignment(ps, [], [{ giver: "a", receiver: "a" }])).toEqual(
      expect.arrayContaining(["pair_count_mismatch", "self_gift", "not_everyone_included"]),
    );
    expect(
      validateAssignment(ps, [["a", "b"]], [
        { giver: "a", receiver: "b" },
        { giver: "b", receiver: "c" },
        { giver: "c", receiver: "a" },
      ]),
    ).toContain("excluded_pair");
    expect(
      validateAssignment(ps, [], [
        { giver: "a", receiver: "b" },
        { giver: "a", receiver: "c" },
        { giver: "c", receiver: "b" },
      ]),
    ).toEqual(expect.arrayContaining(["gives_twice", "receives_twice"]));
  });
});
