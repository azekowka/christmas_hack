"use client";

import { Ban, FileUp, Mail } from "lucide-react";
import { ActionForm, PendingSubmit } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui";
import { useT } from "@/i18n/client";
import { excludeWithinTeams, importInvites, sendInvites, setMemberTeam } from "../../corporate-actions";

export function ImportForm({ groupId }: { groupId: string }) {
  const { t } = useT();
  return (
    <ActionForm action={importInvites.bind(null, groupId)} resetOnSuccess className="space-y-3">
      <Field label={t.corporate.file} htmlFor="csv-file">
        <input
          id="csv-file"
          name="file"
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          className="block w-full text-sm text-muted file:mr-3 file:rounded-xl file:border-0 file:bg-pine-100 file:px-4 file:py-2 file:font-semibold file:text-pine-900 hover:file:bg-pine-50"
        />
      </Field>
      <Field label={t.corporate.paste} htmlFor="csv-text">
        <Textarea id="csv-text" name="text" rows={4} placeholder={t.corporate.pastePlaceholder} className="font-mono text-sm" />
      </Field>
      <PendingSubmit className="w-full">
        <FileUp className="size-4" />
        {t.corporate.importButton}
      </PendingSubmit>
    </ActionForm>
  );
}

/** Mail all pending invites (or one, when inviteId is given) and show how many went out. */
export function SendInvitesButton({ groupId, inviteId, label }: { groupId: string; inviteId?: string; label: string }) {
  return (
    <ActionForm action={() => sendInvites(groupId, inviteId)} className={inviteId ? undefined : "w-full"}>
      <PendingSubmit variant={inviteId ? "ghost" : "primary"} size={inviteId ? "sm" : "md"} className={inviteId ? "!px-2" : "w-full"}>
        <Mail className="size-4" />
        <span className={inviteId ? "sr-only" : undefined}>{label}</span>
      </PendingSubmit>
    </ActionForm>
  );
}

export function TeamInput({ groupId, userId, team }: { groupId: string; userId: string; team: string | null }) {
  const { t } = useT();
  return (
    <ActionForm action={setMemberTeam.bind(null, groupId, userId)} showSuccess={false}>
      <Input
        name="team"
        defaultValue={team ?? ""}
        placeholder={t.corporate.teamPlaceholder}
        aria-label={t.corporate.teamPlaceholder}
        maxLength={60}
        className="!py-2 text-sm sm:w-44"
        onBlur={(e) => {
          if (e.currentTarget.value !== (team ?? "")) e.currentTarget.form?.requestSubmit();
        }}
      />
    </ActionForm>
  );
}

export function ExcludeTeamsButton({ groupId }: { groupId: string }) {
  const { t } = useT();
  return (
    <ActionForm action={() => excludeWithinTeams(groupId)}>
      <PendingSubmit variant="secondary" className="w-full">
        <Ban className="size-4" />
        {t.corporate.excludeTeams}
      </PendingSubmit>
    </ActionForm>
  );
}
