import { ChevronLeft, Dices, Drama, Flag, Gift, Hand, ListOrdered, Package, PartyPopper, Snowflake, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ActionButton } from "@/components/action-form";
import { Avatar, Badge, Card, CardTitle, Gifticon, wrapFor } from "@/components/ui";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { getGroupContext } from "@/lib/groups";
import { grinchMove, grinchOp } from "../../actions";
import { GrinchGiftForm, GrinchLive } from "./live";
import "./mx-grinch.css";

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

/** A scrap of the gift's own wrapping paper, for the edge of a lot ticket. */
const paperOf = (id: string) => ({ "--w": `var(--w-${wrapFor(id).wrap})` }) as CSSProperties;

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
      <Link
        href={`/groups/${id}`}
        className="inline-flex min-h-10 items-center gap-1 font-mono text-[11px] font-bold tracking-widest text-pine-950 uppercase hover:text-berry-600"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {group.name}
      </Link>

      <div className="mat mx-mat">
        <Card className="lay rotate-[-0.4deg] text-ink">
          <span className="tape" style={{ top: -8, left: 18, "--r": "-5deg" } as CSSProperties} aria-hidden />
          <CardTitle icon={<Drama />}>{t.grinch.title}</CardTitle>
          <p className="text-sm text-muted">{t.grinch.rules}</p>
        </Card>

        {!game ? (
          <div className="space-y-3">
            {isOrganizer ? (
              <ActionButton action={grinchOp.bind(null, id, "launch")} size="lg" className="w-full">
                <Sparkles className="size-5" />
                {t.grinch.launch}
              </ActionButton>
            ) : (
              <p className="mx-turn">
                <Package aria-hidden />
                {t.grinch.notStarted}
              </p>
            )}
          </div>
        ) : null}

        {game?.status === "collecting" ? (
          <>
            <Card className="lay text-ink" style={{ "--d": "80ms" } as CSSProperties}>
              <CardTitle icon={<Gift />}>{t.grinch.yourGift}</CardTitle>
              {myGift ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Gifticon seed={myGift.id} size={48} drop label={myGift.wrapping} />
                    <div className="min-w-0">
                      <p className="font-display font-black break-words">{myGift.title}</p>
                      <p className="flex items-center gap-1 font-mono text-xs text-muted">
                        <Package className="size-3.5 shrink-0" aria-hidden />
                        <span className="min-w-0 break-words">{myGift.wrapping}</span>
                      </p>
                    </div>
                  </div>
                  <ActionButton action={grinchOp.bind(null, id, "remove")} variant="ghost" size="sm">
                    {t.grinch.removeGift}
                  </ActionButton>
                </div>
              ) : (
                <GrinchGiftForm groupId={id} />
              )}
            </Card>

            <section>
              <h2 className="mx-mat-h">
                <Gift aria-hidden />
                {fmt(t.grinch.underTree, { count: game.gifts.length })}
              </h2>
              <ul className="mx-minis">
                {game.gifts.map((g) => (
                  <li key={g.id}>
                    <Gifticon seed={g.id} size={52} drop label={g.wrapping} />
                    {g.wrapping}
                  </li>
                ))}
              </ul>
            </section>

            {isOrganizer ? (
              <ActionButton
                action={grinchOp.bind(null, id, "start")}
                size="lg"
                className="w-full"
                confirm={t.grinch.startConfirm}
              >
                <Dices className="size-5" />
                {t.grinch.start}
              </ActionButton>
            ) : null}
          </>
        ) : null}

        {game?.status === "playing" ? (
          <>
            <p role="status" className={"mx-turn lay" + (myTurn ? " mx-turn--me" : "")} style={{ "--d": "80ms" } as CSSProperties}>
              {myTurn ? <Hand aria-hidden /> : <Package aria-hidden />}
              {myTurn ? t.grinch.yourTurn : fmt(t.grinch.turnOf, { name: name(game.current_player) })}
            </p>

            <section>
              <h2 className="mx-mat-h">
                <Package aria-hidden />
                {t.grinch.wrapped}
                <span className="mx-mat-count">{wrapped.length}</span>
              </h2>
              <ul className="mx-boxes">
                {wrapped.map((g) => (
                  <li key={g.id} className="mx-box">
                    <Gifticon seed={g.id} size={84} drop label={g.wrapping} />
                    <span className="twine h-4" aria-hidden />
                    <div className="paper-shadow">
                      <div className="tag mx-box-tag">
                        {g.wrapping}
                        {g.mine ? (
                          <small>
                            <Badge tone="gray">{t.grinch.mine}</Badge>
                          </small>
                        ) : null}
                      </div>
                    </div>
                    {myTurn ? (
                      <ActionButton
                        action={grinchMove.bind(null, id, "open", g.id)}
                        variant="gold"
                        size="sm"
                        className="mt-3 w-full"
                        formClassName="w-full max-w-[132px]"
                      >
                        {t.grinch.openGift}
                      </ActionButton>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>

            {opened.length > 0 ? (
              <section>
                <h2 className="mx-mat-h">
                  <PartyPopper aria-hidden />
                  {t.grinch.opened}
                </h2>
                <ul className="mx-lots">
                  {opened.map((g) => {
                    const frozen = g.steals >= 2;
                    const canSteal = myTurn && g.holder_id !== user.id && !frozen && g.id !== game.blocked_gift;
                    return (
                      <li key={g.id} className={"mx-lot" + (frozen ? " mx-lot--frozen" : "")} style={paperOf(g.id)}>
                        <Avatar name={name(g.holder_id)} url={memberById.get(g.holder_id ?? "")?.avatar_url} size={36} />
                        <div className="mx-lot-body">
                          <p className="mx-lot-title">{g.title}</p>
                          <p className="mx-lot-meta">
                            {fmt(t.grinch.holder, { name: name(g.holder_id) })}
                            {g.steals > 0 ? ` · ${fmt(t.grinch.stolen, { count: g.steals })}` : ""}
                            {frozen ? (
                              <span className="ml-1.5 inline-flex items-center gap-1 text-fir">
                                <Snowflake className="size-3" aria-hidden />
                                {t.grinch.frozen}
                              </span>
                            ) : null}
                          </p>
                        </div>
                        {canSteal ? (
                          <ActionButton action={grinchMove.bind(null, id, "steal", g.id)} variant="danger" size="sm">
                            <Hand className="size-4" />
                            {t.grinch.steal}
                          </ActionButton>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            <section>
              <h2 className="mx-mat-h">
                <ListOrdered aria-hidden />
                {t.grinch.order}
              </h2>
              <ol className="mx-order">
                {game.players.map((p, i) => (
                  <li key={p} className={"mx-chip" + (p === game.current_player ? " mx-chip--now" : "")}>
                    <b>{i + 1}</b>
                    <span>{name(p)}</span>
                  </li>
                ))}
              </ol>
              {isOrganizer ? (
                <ActionButton
                  action={grinchOp.bind(null, id, "finish")}
                  variant="secondary"
                  size="sm"
                  className="mt-5"
                  confirm={t.grinch.finishConfirm}
                >
                  <Flag className="size-4" />
                  {t.grinch.finish}
                </ActionButton>
              ) : null}
            </section>
          </>
        ) : null}

        {game?.status === "done" ? (
          <section>
            <h2 className="mx-mat-h">
              <Flag aria-hidden />
              {t.grinch.done}
            </h2>
            <ul className="mx-lots">
              {opened.map((g) => (
                <li key={g.id} className="mx-lot" style={paperOf(g.id)}>
                  <Avatar name={name(g.holder_id)} url={memberById.get(g.holder_id ?? "")?.avatar_url} size={36} />
                  <div className="mx-lot-body">
                    <p className="mx-lot-title">{g.title}</p>
                    <p className="mx-lot-meta">{name(g.holder_id)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
