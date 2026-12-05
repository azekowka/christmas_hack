"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { useT } from "@/i18n/client";
import { suggestGiftIdeas } from "../../gift-actions";

/** Starts an AI run; the page re-renders with the new ideas when it finishes. */
export function IdeasButton({ groupId, hasIdeas }: { groupId: string; hasIdeas: boolean }) {
  const { t } = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant={hasIdeas ? "secondary" : "primary"}
        className="w-full"
        disabled={pending}
        onClick={() => {
          setError(null);
          start(async () => {
            const result = await suggestGiftIdeas(groupId);
            if (result.error) setError(result.error);
          });
        }}
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        {pending ? t.gifts.helperPending : hasIdeas ? t.gifts.helperRegenerate : t.gifts.helperCta}
      </Button>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}
