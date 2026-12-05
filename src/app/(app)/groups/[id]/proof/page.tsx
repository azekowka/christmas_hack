import { ChevronLeft, CircleCheck, Download, Hourglass, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Label9, Stamp, Sticker } from "@/components/ui";
import { fmt } from "@/i18n";
import { misc } from "@/i18n/extra/misc";
import { getI18n } from "@/i18n/server";
import { stampPendingProofs } from "@/lib/draw/proof";
import { getGroupContext } from "@/lib/groups";
import { VerifyMyPair } from "./verify";
import "./mx-proof.css";

export const metadata: Metadata = { title: "Честная жеребьёвка" };

export default async function ProofPage({ params }: PageProps<"/groups/[id]/proof">) {
  const { id } = await params;
  const { t, locale } = await getI18n();
  const x = misc[locale];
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
    <div className="space-y-5">
      <Link
        href={`/groups/${id}`}
        className="inline-flex min-h-10 items-center gap-1 font-mono text-[11px] font-bold tracking-widest text-pine-950 uppercase hover:text-berry-600"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {group.name}
      </Link>

      <section className="mx-cert lay mt-9">
        <Sticker color="var(--color-fir)" rotate={-5} className="mx-cert-seal size-[68px]">
          <ShieldCheck className="size-8" aria-hidden />
        </Sticker>
        <Label9 className="block text-center">{x.proofNo}</Label9>
        <h1 className="mx-cert-title mt-1">{t.proof.title}</h1>
        <p className="mx-cert-how">{t.proof.how}</p>

        <div className="mx-cert-rule" />

        {!latest ? (
          <p className="text-center text-sm text-muted">{t.proof.none}</p>
        ) : (
          <div>
            <div className="mx-field">
              <Label9>{t.proof.root}</Label9>
              <Badge tone="gray">{fmt(t.proof.version, { n: latest.version })}</Badge>
            </div>
            <code className="mx-hash" data-testid="proof-root">
              {latest.root}
            </code>
            <p className={"mx-state " + (latest.ots ? "mx-state--ok" : "mx-state--wait")}>
              {latest.ots ? <CircleCheck aria-hidden /> : <Hourglass aria-hidden />}
              {latest.ots ? t.proof.stamped : t.proof.pending}
            </p>

            <div className="mx-cert-rule" />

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

            <div className="mt-6">
              <a
                className="mx-attach"
                download={`${file}.txt`}
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(latest.leaves.join("\n"))}`}
              >
                <Download aria-hidden />
                {t.proof.downloadList}
              </a>
              {latest.ots ? (
                <a
                  className="mx-attach"
                  download={`${file}.txt.ots`}
                  href={`data:application/octet-stream;base64,${latest.ots}`}
                >
                  <Download aria-hidden />
                  {t.proof.downloadOts}
                </a>
              ) : null}
              <p className="mt-3 text-xs leading-relaxed text-muted">
                {t.proof.verifyHint}{" "}
                <a className="font-bold text-fir underline" href="https://opentimestamps.org" target="_blank" rel="noreferrer">
                  opentimestamps.org
                </a>
              </p>
            </div>
            {proofs!.length > 1 ? <p className="mt-3 text-xs text-muted">{t.proof.rebuilt}</p> : null}

            <div className="mx-stamp-place">
              <Stamp tone={latest.ots ? "green" : "ink"} rotate={-9} slam>
                {latest.ots ? x.proofSealed : x.proofWaiting}
              </Stamp>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
