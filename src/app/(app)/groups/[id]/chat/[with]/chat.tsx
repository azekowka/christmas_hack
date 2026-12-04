"use client";

import { SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { LocalTime } from "@/components/client-ui";
import { Alert, buttonClass } from "@/components/ui";
import { useT } from "@/i18n/client";
import { subscribeAsUser } from "@/lib/supabase/client";
import { markChatRead, sendChatMessage, type ChatMessage } from "../../../actions";

type Props = {
  groupId: string;
  threadId: string;
  /** my side in this thread */
  as: "santa" | "recipient";
  initialMessages: ChatMessage[];
  emptyText: string;
};

export function Chat({ groupId, threadId, as, initialMessages, emptyText }: Props) {
  const { t } = useT();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);

  // live updates; RLS on Realtime delivers only this thread's messages to us
  useEffect(() => {
    const unsubscribe = subscribeAsUser((supabase) =>
      supabase
        .channel(`thread:${threadId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages", filter: `assignment_id=eq.${threadId}` },
          (payload) => {
            const m = payload.new as ChatMessage & { assignment_id: string };
            setMessages((prev) =>
              prev.some((x) => x.id === m.id)
                ? prev
                : [...prev, { id: m.id, sender_side: m.sender_side, body: m.body, created_at: m.created_at }],
            );
            if (m.sender_side !== as) void markChatRead(groupId, as);
          },
        ),
    );
    void markChatRead(groupId, as);
    return unsubscribe;
  }, [groupId, threadId, as]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  function send() {
    const body = text.trim();
    if (!body || pending) return;
    if (body.length > 2000) {
      setError(t.chat.tooLong);
      return;
    }
    setError(null);
    const tempId = `temp-${crypto.randomUUID()}`;
    setMessages((prev) => [...prev, { id: tempId, sender_side: as, body, created_at: new Date().toISOString() }]);
    setText("");
    startTransition(async () => {
      const res = await sendChatMessage(groupId, as, body);
      setMessages((prev) => {
        const without = prev.filter((m) => m.id !== tempId);
        if (!res.message) return without;
        return without.some((m) => m.id === res.message!.id) ? without : [...without, res.message];
      });
      if (res.error) {
        setError(res.error);
        setText(body);
      }
    });
  }

  return (
    <div className="flex min-h-[60dvh] flex-col">
      <div className="flex-1 space-y-2 pb-4" aria-live="polite">
        {messages.length === 0 ? <p className="py-10 text-center text-muted">{emptyText}</p> : null}
        {messages.map((m) => {
          const mine = m.sender_side === as;
          const isSanta = m.sender_side === "santa";
          return (
            <div key={m.id} className={mine ? "flex justify-end" : "flex justify-start"}>
              <div
                className={
                  "max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm " +
                  (mine ? "rounded-br-md bg-berry-500 text-white" : "rounded-bl-md bg-snow text-ink ring-1 ring-pine-900/5")
                }
              >
                {!mine ? (
                  <p className="mb-0.5 text-xs font-extrabold text-berry-600">
                    {isSanta ? t.chat.santaLabel : null}
                  </p>
                ) : null}
                <p className="break-words whitespace-pre-wrap">{m.body}</p>
                <p className={"mt-1 text-right text-[11px] tabular-nums " + (mine ? "text-white/75" : "text-muted")}>
                  {m.id.startsWith("temp-") ? "…" : <LocalTime iso={m.created_at} />}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="sticky bottom-0 -mx-4 bg-gradient-to-t from-frost via-frost/95 to-transparent px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {error ? (
          <Alert tone="error" className="mb-2">
            {error}
          </Alert>
        ) : null}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label htmlFor="chat-input" className="sr-only">
            {t.chat.placeholder}
          </label>
          <textarea
            id="chat-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={t.chat.placeholder}
            className="max-h-36 min-h-12 flex-1 resize-none rounded-2xl border-0 bg-white px-4 py-3 text-[16px] shadow-sm ring-1 ring-pine-900/15 focus:ring-2 focus:ring-pine-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!text.trim() || pending}
            aria-label={t.chat.send}
            className={buttonClass("primary", "md", "size-12 !px-0")}
          >
            <SendHorizontal className="size-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
