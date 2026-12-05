"use client";

import { Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Alert, Button, Textarea } from "@/components/ui";
import { useT } from "@/i18n/client";
import { draftSummary, saveSummary } from "../../../gift-actions";
import "../swipe.css";

export function SummaryForm({
  groupId,
  defaultValue,
  aiEnabled,
  canDraft,
}: {
  groupId: string;
  defaultValue: string;
  aiEnabled: boolean;
  canDraft: boolean;
}) {
  const { t } = useT();
  const [value, setValue] = useState(defaultValue);
  const [note, setNote] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [drafting, startDraft] = useTransition();

  function draft() {
    setNote(null);
    startDraft(async () => {
      const result = await draftSummary(groupId);
      if (result.ok) {
        setValue(result.data);
        setNote({ tone: "info", text: t.gifts.summaryDrafted });
      } else {
        setNote({ tone: "error", text: result.error });
      }
    });
  }

  return (
    <ActionForm action={saveSummary.bind(null, groupId)} className="space-y-3">
      <Textarea
        name="summary"
        rows={5}
        maxLength={2000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={t.gifts.summaryPlaceholder}
        aria-label={t.gifts.summaryTitle}
        disabled={drafting}
        className="sw-note-area"
      />
      {note ? <Alert tone={note.tone}>{note.text}</Alert> : null}
      {aiEnabled && !canDraft ? <p className="text-sm text-pine-800">{t.gifts.summaryNeedSwipes}</p> : null}
      <div className="grid gap-3 pt-1 sm:grid-cols-2">
        {aiEnabled ? (
          <Button type="button" variant="secondary" onClick={draft} disabled={drafting || !canDraft}>
            {drafting ? <Loader2 className="size-4 animate-spin" /> : null}
            {t.gifts.summaryGenerate}
          </Button>
        ) : null}
        <PendingSubmit variant="primary" className={aiEnabled ? "" : "sm:col-span-2"} disabled={drafting}>
          {t.gifts.summarySave}
        </PendingSubmit>
      </div>
    </ActionForm>
  );
}
