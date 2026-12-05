import { ChevronLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { Avatar, SantaAvatar } from "@/components/ui";
import { fmt } from "@/i18n";
import { getT } from "@/i18n/server";
import { maskEnabled } from "@/lib/ai/mask";
import { getGroupContext, getMyExchange } from "@/lib/groups";
import type { ChatMessage } from "../../../actions";
import { Chat } from "./chat";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).chat.title };
}

export default async function ChatPage({ params }: PageProps<"/groups/[id]/chat/[with]">) {
  const { id, with: counterpart } = await params;
  if (counterpart !== "recipient" && counterpart !== "santa") notFound();
  const t = await getT();
  const { group, memberById, supabase } = await getGroupContext(id);
  const exchange = await getMyExchange(id);

  // chat with my recipient → I write as Santa; chat with my Santa → I write as recipient
  const as = counterpart === "recipient" ? "santa" : "recipient";
  const thread = counterpart === "recipient" ? exchange.as_santa : exchange.as_recipient;
  if (!thread) notFound();

  const { data: messages } = await supabase
    .from("messages")
    .select("id, sender_side, body, created_at")
    .eq("assignment_id", thread.thread_id)
    .order("created_at", { ascending: true })
    .limit(500);

  const recipient = exchange.as_santa ? memberById.get(exchange.as_santa.receiver_id) : undefined;
  const revealedSanta = exchange.as_recipient?.santa_id ? memberById.get(exchange.as_recipient.santa_id) : undefined;

  const avatar = (size: number) =>
    counterpart === "recipient" && recipient ? (
      <Avatar name={recipient.display_name} url={recipient.avatar_url} size={size} />
    ) : revealedSanta ? (
      <Avatar name={revealedSanta.display_name} url={revealedSanta.avatar_url} size={size} />
    ) : (
      <SantaAvatar size={size} label={t.chat.santaName} />
    );

  return (
    <div>
      <Link
        href={`/groups/${id}`}
        className="mb-4 inline-flex min-h-10 items-center gap-1 font-mono text-[11px] font-bold tracking-widest text-pine-950 uppercase hover:text-berry-600"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {group.name}
      </Link>

      <header className="lay relative mb-7 rotate-[-0.4deg] rounded-lg bg-card p-4 pl-5 shadow-(--shadow-card)">
        <span className="tape" style={{ top: -8, right: 22, "--r": "5deg" } as CSSProperties} aria-hidden />
        <div className="flex items-center gap-4">
          {avatar(52)}
          <div className="min-w-0 flex-1">
            <p className="label9 text-berry-600">
              {counterpart === "recipient" ? t.chat.withRecipient : t.chat.withSanta}
            </p>
            <h1 className="truncate font-display text-[1.6rem] leading-tight font-black text-pine-950">
              {counterpart === "recipient"
                ? recipient?.display_name
                : (revealedSanta?.display_name ?? t.chat.santaName)}
            </h1>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-1.5 border-t border-dotted border-pine-900/30 pt-2.5 text-xs text-muted">
          <Lock className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            {counterpart === "recipient"
              ? fmt(t.chat.hintAsSanta, { name: recipient?.display_name ?? "" })
              : t.chat.hintAsRecipient}
          </span>
        </p>
      </header>

      <Chat
        groupId={id}
        threadId={thread.thread_id}
        as={as}
        initialMessages={(messages ?? []) as ChatMessage[]}
        emptyText={t.chat.empty}
        canMask={maskEnabled()}
        theirAvatar={avatar(34)}
      />
    </div>
  );
}
