"use client";

import { CircleCheck, CircleX, ScanSearch } from "lucide-react";
import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { useT } from "@/i18n/client";

const sha256 = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** Recomputes everything in the browser: nothing to trust on the server's word. */
export function VerifyMyPair(props: { groupId: string; giverId: string; receiverId: string; salt: string; leaves: string[]; root: string }) {
  const { t } = useT();
  const [ok, setOk] = useState<boolean | null>(null);
  async function check() {
    const leaf = await sha256(`${props.groupId}:${props.giverId}:${props.receiverId}:${props.salt}`);
    setOk(props.leaves.includes(leaf) && (await sha256(props.leaves.join("\n"))) === props.root);
  }
  return (
    <div className="space-y-2">
      <Button onClick={check} variant="gold" className="w-full">
        <ScanSearch className="size-5" />
        {t.proof.check}
      </Button>
      {ok === null ? null : (
        <Alert tone={ok ? "success" : "error"}>
          <span className="flex items-start gap-2 font-bold">
            {ok ? <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden />}
            {ok ? t.proof.myPairOk : t.proof.myPairBad}
          </span>
        </Alert>
      )}
    </div>
  );
}
