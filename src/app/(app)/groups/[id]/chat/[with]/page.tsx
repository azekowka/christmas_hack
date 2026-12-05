import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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

  return (
    <div>
      <Link href={`/groups/${id}`} className="mb-3 inline-block text-sm font-semibold text-pine-700 hover:text-pine-900">
        ← {group.name}
      </Link>
      <div className="mb-4 flex items-center gap-3 rounded-2xl bg-snow p-3 shadow-(--shadow-card) ring-1 ring-pine-900/5">
        {counterpart === "recipient" && recipient ? (
          <Avatar name={recipient.display_name} url={recipient.avatar_url} size={44} />
        ) : revealedSanta ? (
          <Avatar name={revealedSanta.display_name} url={revealedSanta.avatar_url} size={44} />
        ) : (
          <SantaAvatar size={44} label={t.chat.santaName} />
        )}
        <div className="min-w-0">
          <p className="text-xs font-semibold text-berry-600">
            {counterpart === "recipient" ? t.chat.withRecipient : t.chat.withSanta}
          </p>
          <h1 className="truncate text-lg leading-tight font-extrabold text-pine-900">
            {counterpart === "recipient"
              ? recipient?.display_name
              : (revealedSanta?.display_name ?? t.chat.santaName)}
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            🔒{" "}
            {counterpart === "recipient"
              ? fmt(t.chat.hintAsSanta, { name: recipient?.display_name ?? "" })
              : t.chat.hintAsRecipient}
          </p>
        </div>
      </div>
      <Chat
        groupId={id}
        threadId={thread.thread_id}
        as={as}
        initialMessages={(messages ?? []) as ChatMessage[]}
        emptyText={t.chat.empty}
        canMask={maskEnabled()}
      />
    </div>
  );
}
