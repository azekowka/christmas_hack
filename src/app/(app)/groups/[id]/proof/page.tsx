import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardTitle } from "@/components/ui";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { stampPendingProofs } from "@/lib/draw/proof";
import { getGroupContext } from "@/lib/groups";
import { VerifyMyPair } from "./verify";

export const metadata: Metadata = { title: "Честная жеребьёвка" };

export default async function ProofPage({ params }: PageProps<"/groups/[id]/proof">) {
  const { id } = await params;
  const t = await getT();
  const { group, user, supabase } = await getGroupContext(id);
  await stampPendingProofs(id);

  const [{ data: proofs }, { data: mine }] = await Promise.all([
    supabase.from("draw_proofs").select("version, leaves, root, ots, created_at").eq("group_id", id).order("version", { ascending: false }),
    // RLS: only my own row as a giver, salt included
    supabase.from("assignments").select("receiver_id, leaf_salt").eq("group_id", id).eq("giver_id", user.id).maybeSingle(),
  ]);
  const latest = proofs?.[0];
  const file = `santa-${id.slice(0, 8)}-v${latest?.version}`;

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>
      <Card>
        <CardTitle icon="🔐">{t.proof.title}</CardTitle>
        <p className="text-sm text-muted">{t.proof.how}</p>
      </Card>

      {!latest ? (
        <Card>
          <p className="text-sm text-muted">{t.proof.none}</p>
        </Card>
      ) : (
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold">{t.proof.root}</p>
            <Badge tone="gray">{fmt(t.proof.version, { n: latest.version })}</Badge>
          </div>
          <p className="rounded-xl bg-pine-50 p-3 font-mono text-xs break-all" data-testid="proof-root">
            {latest.root}
          </p>
          <p className="text-sm font-semibold">{latest.ots ? t.proof.stamped : t.proof.pending}</p>

          {mine ? (
            <VerifyMyPair
              groupId={id}
              giverId={user.id}
              receiverId={mine.receiver_id}
              salt={mine.leaf_salt}
              leaves={latest.leaves}
              root={latest.root}
            />
          ) : (
            <p className="text-sm text-muted">{t.proof.noPair}</p>
          )}

          <div className="space-y-1 text-sm">
            <a
              className="block font-semibold text-pine-700 hover:underline"
              download={`${file}.txt`}
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(latest.leaves.join("\n"))}`}
            >
              ⬇️ {t.proof.downloadList}
            </a>
            {latest.ots ? (
              <a
                className="block font-semibold text-pine-700 hover:underline"
                download={`${file}.txt.ots`}
                href={`data:application/octet-stream;base64,${latest.ots}`}
              >
                ⬇️ {t.proof.downloadOts}
              </a>
            ) : null}
            <p className="text-xs text-muted">
              {t.proof.verifyHint}{" "}
              <a className="underline" href="https://opentimestamps.org" target="_blank" rel="noreferrer">
                opentimestamps.org
              </a>
            </p>
          </div>
          {proofs!.length > 1 ? <p className="text-xs text-muted">{t.proof.rebuilt}</p> : null}
        </Card>
      )}
    </div>
  );
}
