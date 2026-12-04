import { RefreshCw, Trash2, Users, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-form";
import { Alert, Avatar, Badge, Card, CardTitle, LinkButton, PageTitle } from "@/components/ui";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { utcIsoToZonedLocal } from "@/lib/format";
import { getGroupContext } from "@/lib/groups";
import { deleteGroup, regenerateInvite, removeExclusion, removeMember, updateGroup } from "../../actions";
import { GroupForm } from "../../group-form";
import { ExclusionForm } from "./exclusion-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).settings.title };
}

export default async function GroupSettingsPage({ params }: PageProps<"/groups/[id]/settings">) {
  const { id } = await params;
  const t = await getT();
  const { group, members, memberById, isOrganizer, user, supabase } = await getGroupContext(id);
  if (!isOrganizer) notFound();
  const drawn = group.status === "drawn";

  // RLS returns exclusions to the organizer only, and only before the draw
  const { data: exclusions } = drawn
    ? { data: [] }
    : await supabase.from("exclusions").select("id, user_a, user_b").eq("group_id", id).order("created_at");

  return (
    <div className="space-y-4">
      <Link href={`/groups/${id}`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>
      <PageTitle>{t.settings.title}</PageTitle>

      <Card>
        <GroupForm
          mode="edit"
          drawLocked={drawn}
          action={updateGroup.bind(null, id)}
          defaults={{
            name: group.name,
            description: group.description,
            budget: group.budget,
            currency: group.currency,
            drawAtLocal: utcIsoToZonedLocal(group.draw_at, group.timezone),
            exchangeDate: group.exchange_date,
          }}
        />
        <p className="mt-2 text-center text-xs text-muted">🕒 {group.timezone}</p>
      </Card>

      <Card id="exclusions" className="scroll-mt-20">
        <CardTitle icon="🚫">{t.settings.exclusionsTitle}</CardTitle>
        {drawn ? (
          <p className="text-sm text-muted">{t.settings.exclusionsLocked}</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted">{t.settings.exclusionsText}</p>
            {(exclusions ?? []).length === 0 ? (
              <p className="mb-4 text-sm font-semibold">{t.settings.exclusionsEmpty}</p>
            ) : (
              <ul className="mb-4 space-y-2">
                {(exclusions ?? []).map((e) => (
                  <li key={e.id} className="flex items-center gap-2 rounded-2xl bg-berry-50 px-3 py-2 ring-1 ring-berry-500/20">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                      {memberById.get(e.user_a)?.display_name ?? "—"} <span aria-hidden>⇄</span>{" "}
                      {memberById.get(e.user_b)?.display_name ?? "—"}
                    </span>
                    <ActionButton action={removeExclusion.bind(null, id, e.id)} variant="ghost" size="sm" className="!px-2">
                      <X className="size-4" aria-label={t.common.delete} />
                    </ActionButton>
                  </li>
                ))}
              </ul>
            )}
            {members.length >= 2 ? <ExclusionForm groupId={id} members={members} /> : null}
          </>
        )}
      </Card>

      <Card>
        <CardTitle icon="👥">
          {t.settings.membersTitle} · {members.length}
        </CardTitle>
        {drawn ? <Alert className="mb-3">{t.settings.removeAfterDraw}</Alert> : null}
        <ul className="divide-y divide-pine-900/8">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 py-2.5">
              <Avatar name={m.display_name} url={m.avatar_url} size={36} />
              <span className="min-w-0 flex-1 truncate font-semibold">
                {m.display_name}
                {m.user_id === user.id ? <span className="font-normal text-muted"> ({t.common.you})</span> : null}
              </span>
              {m.role === "organizer" ? (
                <Badge tone="gold">👑</Badge>
              ) : (
                <ActionButton
                  action={removeMember.bind(null, id, m.user_id)}
                  variant="danger"
                  size="sm"
                  confirm={fmt(t.settings.removeConfirm, { name: m.display_name })}
                >
                  {t.settings.remove}
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {!drawn ? (
        <Card>
          <CardTitle icon="🔑">{t.settings.inviteTitle}</CardTitle>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-2xl font-extrabold tracking-[0.2em] text-pine-800">{group.invite_code}</span>
            <ActionButton action={regenerateInvite.bind(null, id)} variant="secondary" size="sm">
              <RefreshCw className="size-4" />
              {t.settings.regenerate}
            </ActionButton>
          </div>
          <p className="mt-2 text-xs text-muted">{t.settings.regenerateHint}</p>
          <LinkButton href={`/groups/${id}/invites`} variant="secondary" className="mt-3 w-full">
            <Users className="size-4" />
            {t.group.inviteList}
          </LinkButton>
        </Card>
      ) : null}

      <Card className="ring-2 ring-berry-500/30">
        <CardTitle icon="⚠️">{t.settings.dangerTitle}</CardTitle>
        <ActionButton
          action={deleteGroup.bind(null, id)}
          variant="danger"
          className="w-full"
          confirm={fmt(t.settings.deleteGroupConfirm, { name: group.name })}
        >
          <Trash2 className="size-4" />
          {t.settings.deleteGroup}
        </ActionButton>
      </Card>
    </div>
  );
}
