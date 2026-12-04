import { X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-form";
import { Alert, Avatar, Badge, Card, CardTitle, PageTitle } from "@/components/ui";
import { getT } from "@/i18n/server";
import { getGroupContext } from "@/lib/groups";
import { emailConfigured } from "@/lib/notifications/email";
import { removeInvite } from "../../corporate-actions";
import { ExcludeTeamsButton, ImportForm, SendInvitesButton, TeamInput } from "./forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).corporate.title };
}

/** Corporate mode: CSV import, bulk e-mail invites and departments. Organizer only. */
export default async function InvitesPage({ params }: PageProps<"/groups/[id]/invites">) {
  const { id } = await params;
  const t = await getT();
  const { group, members, isOrganizer, user, supabase } = await getGroupContext(id);
  if (!isOrganizer) notFound();
  const open = group.status === "open";

  // RLS: invites (people's e-mails) are readable by the organizer only
  const { data: invites } = await supabase
    .from("group_invites")
    .select("id, email, name, team, sent_at, accepted_at")
    .eq("group_id", id)
    .order("created_at");
  const pending = (invites ?? []).filter((i) => !i.accepted_at);
  const teams = new Set(members.map((m) => m.team).filter(Boolean));

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>
      <PageTitle subtitle={t.corporate.subtitle}>🏢 {t.corporate.title}</PageTitle>

      {!open ? <Alert tone="warning">{t.corporate.locked}</Alert> : null}

      {open ? (
        <Card>
          <CardTitle icon="📄">{t.corporate.importTitle}</CardTitle>
          <p className="mb-3 text-sm text-muted">{t.corporate.importText}</p>
          <ImportForm groupId={id} />
        </Card>
      ) : null}

      <Card>
        <CardTitle icon="✉️" action={<Badge tone="gray">{invites?.length ?? 0}</Badge>}>
          {t.corporate.invitesTitle}
        </CardTitle>
        {(invites ?? []).length === 0 ? (
          <p className="text-sm text-muted">{t.corporate.invitesEmpty}</p>
        ) : (
          <>
            {open && pending.length > 0 ? (
              <div className="mb-3">
                {emailConfigured() ? (
                  <SendInvitesButton groupId={id} label={`${t.corporate.sendAll} · ${pending.length}`} />
                ) : (
                  <Alert tone="warning">{t.corporate.noSmtp}</Alert>
                )}
              </div>
            ) : null}
            <ul className="max-h-[28rem] divide-y divide-pine-900/8 overflow-y-auto overscroll-contain">
              {(invites ?? []).map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{i.name ?? i.email}</span>
                    <span className="block truncate text-xs text-muted">
                      {i.name ? i.email : null}
                      {i.team ? `${i.name ? " · " : ""}${i.team}` : null}
                    </span>
                  </span>
                  {i.accepted_at ? (
                    <Badge>✓ {t.corporate.statusJoined}</Badge>
                  ) : i.sent_at ? (
                    <Badge tone="gold">{t.corporate.statusSent}</Badge>
                  ) : (
                    <Badge tone="gray">{t.corporate.statusNew}</Badge>
                  )}
                  {open && !i.accepted_at && i.sent_at && emailConfigured() ? (
                    <SendInvitesButton groupId={id} inviteId={i.id} label={t.corporate.resend} />
                  ) : null}
                  {!i.accepted_at ? (
                    <ActionButton action={removeInvite.bind(null, id, i.id)} variant="ghost" size="sm" className="!px-2">
                      <X className="size-4" aria-label={t.common.delete} />
                    </ActionButton>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-3 text-xs text-muted">{t.corporate.privacyNote}</p>
      </Card>

      {open ? (
        <Card>
          <CardTitle icon="🧩" action={teams.size > 0 ? <Badge tone="gray">{teams.size}</Badge> : null}>
            {t.corporate.teamsTitle}
          </CardTitle>
          <p className="mb-3 text-sm text-muted">{t.corporate.teamsText}</p>
          <ul className="mb-4 max-h-[28rem] divide-y divide-pine-900/8 overflow-y-auto overscroll-contain">
            {members.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center gap-3 py-2">
                <Avatar name={m.display_name} url={m.avatar_url} size={32} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {m.display_name}
                  {m.user_id === user.id ? <span className="font-normal text-muted"> ({t.common.you})</span> : null}
                </span>
                <TeamInput groupId={id} userId={m.user_id} team={m.team} />
              </li>
            ))}
          </ul>
          <ExcludeTeamsButton groupId={id} />
          <p className="mt-2 text-xs text-muted">{t.corporate.excludeTeamsHint}</p>
        </Card>
      ) : null}
    </div>
  );
}
