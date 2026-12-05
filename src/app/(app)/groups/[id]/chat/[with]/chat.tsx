"use client";

import { PencilLine, SendHorizontal, Undo2, VenetianMask } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { LocalTime } from "@/components/client-ui";
import { Alert, buttonClass } from "@/components/ui";
import { useT } from "@/i18n/client";
import { subscribeAsUser } from "@/lib/supabase/client";
import { markChatRead, maskChatMessage, sendChatMessage, type ChatMessage } from "../../../actions";
import "./mx-chat.css";

type Props = {
  groupId: string;
  threadId: string;
  /** my side in this thread */
  as: "santa" | "recipient";
  initialMessages: ChatMessage[];
  emptyText: string;
  canMask: boolean;
  /** who sits next to the other side's slips (the anonymous Santa box or the recipient) */
  theirAvatar: ReactNode;
};

export function Chat({ groupId, threadId, as, initialMessages, emptyText, canMask, theirAvatar }: Props) {
  const { t } = useT();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [masking, startMasking] = useTransition();
  const [original, setOriginal] = useState<string | null>(null);
  const [maskNote, setMaskNote] = useState<string | null>(null);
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
    setOriginal(null);
    setMaskNote(null);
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

  function mask() {
    const body = text.trim();
    if (!body || masking) return;
    setError(null);
    startMasking(async () => {
      const res = await maskChatMessage(groupId, body);
      if (res.error || !res.text) return setError(res.error ?? t.chat.maskFailed);
      setOriginal(body);
      setText(res.text);
      setMaskNote(res.removedIdentity ? t.chat.maskRemovedIdentity : t.chat.masked);
    });
  }

  return (
    <div className="flex min-h-[60dvh] flex-col">
      <div className="mx-thread flex-1 pb-6" aria-live="polite">
        {messages.length === 0 ? (
          <p className="mx-blank">
            <PencilLine className="size-7" aria-hidden />
            {emptyText}
          </p>
        ) : null}
        {messages.map((m) => {
          const mine = m.sender_side === as;
          const isSanta = m.sender_side === "santa";
          const sending = m.id.startsWith("temp-");
          return (
            <div key={m.id} className={mine ? "mx-row mx-row--me" : "mx-row"}>
              {!mine ? <span className="shrink-0 pb-1">{theirAvatar}</span> : null}
              <div className={"mx-slip " + (mine ? "mx-slip--me" : "mx-slip--them") + (sending ? " mx-slip--sending" : "")}>
                {!mine && isSanta ? <span className="mx-slip-from">{t.chat.santaLabel}</span> : null}
                <p className="mx-slip-body">{m.body}</p>
                <span className="mx-slip-meta">{sending ? "…" : <LocalTime iso={m.created_at} />}</span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="mx-composer">
        <div className="mx-composer-sheet">
          <div className="mx-composer-paper zigt">
            {error ? (
              <Alert tone="error" className="mb-2">
                {error}
              </Alert>
            ) : null}
            {maskNote ? (
              <p className="mb-2 flex items-center justify-between gap-2 text-sm text-pine-800">
                <span>{maskNote}</span>
                <button
                  type="button"
                  onClick={() => {
                    setText(original ?? text);
                    setOriginal(null);
                    setMaskNote(null);
                  }}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1 font-bold text-fir hover:text-fir-dark"
                >
                  <Undo2 className="size-4" /> {t.chat.unmask}
                </button>
              </p>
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
                className="mx-input min-w-0 flex-1"
              />
              {canMask && as === "santa" ? (
                <button
                  type="button"
                  onClick={mask}
                  disabled={!text.trim() || masking || pending}
                  aria-label={t.chat.mask}
                  title={t.chat.mask}
                  className={buttonClass("secondary", "md", "size-12 shrink-0 !px-0" + (masking ? " animate-pulse" : ""))}
                >
                  <VenetianMask className="size-5" />
                </button>
              ) : null}
              <button
                type="submit"
                disabled={!text.trim() || pending || masking}
                aria-label={t.chat.send}
                className={buttonClass("primary", "md", "size-12 shrink-0 !px-0")}
              >
                <SendHorizontal className="size-5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
