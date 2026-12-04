import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { Alert, Avatar, Badge, Card, CardTitle } from "@/components/ui";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { getGroupContext } from "@/lib/groups";
import { grinchMove, grinchOp } from "../../actions";
import { GrinchGiftForm, GrinchLive } from "./live";

export const metadata: Metadata = { title: "Гринч" };

type Gift = {
  id: string;
  wrapping: string;
  title: string | null;
  opened: boolean;
  holder_id: string | null;
  steals: number;
  mine: boolean;
};
type Game = {
  status: "collecting" | "playing" | "done";
  players: string[];
  current_player: string | null;
  blocked_gift: string | null;
  gifts: Gift[];
};

export default async function GrinchPage({ params }: PageProps<"/groups/[id]/grinch">) {
  const { id } = await params;
  const t = await getT();
  const { group, memberById, isOrganizer, user, supabase } = await getGroupContext(id);
  const { data } = await supabase.rpc("grinch_state", { p_group_id: id });
  const game = data as Game | null;
  const name = (uid: string | null) => (uid ? (memberById.get(uid)?.display_name ?? "—") : "—");
  const myTurn = game?.status === "playing" && game.current_player === user.id;
  const myGift = game?.gifts.find((g) => g.mine);
  const wrapped = game?.gifts.filter((g) => !g.opened) ?? [];
  const opened = game?.gifts.filter((g) => g.opened) ?? [];

  return (
    <div className="space-y-4">
      <GrinchLive groupId={id} />
      <Link href={`/groups/${id}`} className="inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>

      <Card>
        <CardTitle icon="😈">{t.grinch.title}</CardTitle>
        <p className="text-sm text-muted">{t.grinch.rules}</p>
      </Card>

      {!game ? (
        <Card>
          {isOrganizer ? (
            <ActionButton action={grinchOp.bind(null, id, "launch")} size="lg" className="w-full">
              {t.grinch.launch}
            </ActionButton>
          ) : (
            <p className="text-sm text-muted">{t.grinch.notStarted}</p>
          )}
        </Card>
      ) : null}

      {game?.status === "collecting" ? (
        <Card>
          <CardTitle icon="🎁">{t.grinch.yourGift}</CardTitle>
          {myGift ? (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold">{myGift.title}</p>
                <p className="text-sm text-muted">📦 {myGift.wrapping}</p>
              </div>
              <ActionButton action={grinchOp.bind(null, id, "remove")} variant="ghost" size="sm">
                {t.grinch.removeGift}
              </ActionButton>
            </div>
          ) : (
            <GrinchGiftForm groupId={id} />
          )}
          <p className="mt-4 text-sm font-bold">{fmt(t.grinch.underTree, { count: game.gifts.length })}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {game.gifts.map((g) => (
              <li key={g.id}>
                <Badge tone="gold">📦 {g.wrapping}</Badge>
              </li>
            ))}
          </ul>
          {isOrganizer ? (
            <ActionButton
              action={grinchOp.bind(null, id, "start")}
              size="lg"
              className="mt-4 w-full"
              confirm={t.grinch.startConfirm}
            >
              {t.grinch.start}
            </ActionButton>
          ) : null}
        </Card>
      ) : null}

      {game?.status === "playing" ? (
        <>
          <Alert tone={myTurn ? "success" : "info"}>
            {myTurn ? `👉 ${t.grinch.yourTurn}` : fmt(t.grinch.turnOf, { name: name(game.current_player) })}
          </Alert>

          <Card>
            <CardTitle icon="📦">{t.grinch.wrapped}</CardTitle>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {wrapped.map((g) => (
                <li key={g.id} className="flex flex-col items-center gap-2 rounded-2xl bg-gold-100/60 p-3 text-center">
                  <span className="text-4xl" aria-hidden>
                    🎁
                  </span>
                  <span className="text-sm font-semibold">{g.wrapping}</span>
                  {g.mine ? <Badge tone="gray">{t.grinch.mine}</Badge> : null}
                  {myTurn ? (
                    <ActionButton action={grinchMove.bind(null, id, "open", g.id)} size="sm" className="w-full">
                      {t.grinch.openGift}
                    </ActionButton>
                  ) : null}
                </li>
              ))}
            </ul>
          </Card>

          {opened.length > 0 ? (
            <Card>
              <CardTitle icon="🎉">{t.grinch.opened}</CardTitle>
              <ul className="space-y-2">
                {opened.map((g) => {
                  const frozen = g.steals >= 2;
                  const canSteal = myTurn && g.holder_id !== user.id && !frozen && g.id !== game.blocked_gift;
                  return (
                    <li key={g.id} className="flex items-center gap-3 rounded-2xl bg-pine-50 px-3 py-2">
                      <Avatar name={name(g.holder_id)} url={memberById.get(g.holder_id ?? "")?.avatar_url} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold">{g.title}</p>
                        <p className="text-xs text-muted">
                          {fmt(t.grinch.holder, { name: name(g.holder_id) })}
                          {g.steals > 0 ? ` · ${fmt(t.grinch.stolen, { count: g.steals })}` : ""}
                          {frozen ? ` · 🧊 ${t.grinch.frozen}` : ""}
                        </p>
                      </div>
                      {canSteal ? (
                        <ActionButton action={grinchMove.bind(null, id, "steal", g.id)} variant="danger" size="sm">
                          😈 {t.grinch.steal}
                        </ActionButton>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </Card>
          ) : null}

          <Card>
            <CardTitle icon="🎲">{t.grinch.order}</CardTitle>
            <ol className="flex flex-wrap gap-2 text-sm">
              {game.players.map((p, i) => (
                <li key={p}>
                  <Badge tone={p === game.current_player ? "berry" : "gray"}>
                    {i + 1}. {name(p)}
                  </Badge>
                </li>
              ))}
            </ol>
            {isOrganizer ? (
              <ActionButton
                action={grinchOp.bind(null, id, "finish")}
                variant="ghost"
                size="sm"
                className="mt-3"
                confirm={t.grinch.finishConfirm}
              >
                {t.grinch.finish}
              </ActionButton>
            ) : null}
          </Card>
        </>
      ) : null}

      {game?.status === "done" ? (
        <Card>
          <CardTitle icon="🏁">{t.grinch.done}</CardTitle>
          <ul className="space-y-2">
            {opened.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-2xl bg-gold-100/60 px-3 py-2 text-sm">
                <Avatar name={name(g.holder_id)} url={memberById.get(g.holder_id ?? "")?.avatar_url} size={28} />
                <b className="truncate">{name(g.holder_id)}</b>
                <span aria-hidden>🎁</span>
                <span className="truncate">{g.title}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
