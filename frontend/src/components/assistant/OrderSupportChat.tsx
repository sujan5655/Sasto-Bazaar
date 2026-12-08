"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Headset, LoaderCircle, Send } from "lucide-react";
import { api } from "../../utils/api";
import type { ChatTurn, SupportMessage } from "../../types";

interface Reply {
  reply: string;
  order_status: string;
  payment_status: string;
}

const QUICK = ["Where is my order?", "I want to cancel this order", "I want a refund", "What is your return policy?"];
const GREETING = "Hi, I am Maya from customer support. I can check this order for you, answer policy questions, and pass cancellation or refund requests to our manager.";

/** Order help chat. Maya, the support agent, only ever sees this customer's own order. */
export default function OrderSupportChat({ orderNumber, onOrderChanged }: { orderNumber: string; onOrderChanged?: () => void }) {
  const [turns, setTurns] = useState<(ChatTurn & { id?: number; failed?: boolean })[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    api.get<{ messages: SupportMessage[] }>(`/api/assistant/orders/${orderNumber}/chat/`)
      .then((r) => !cancelled && setTurns(r.messages))
      .catch(() => undefined)
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [orderNumber]);

  useEffect(() => {
    const box = boxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [turns, busy]);

  const send = async (message: string) => {
    const content = message.trim();
    if (!content || busy) return;
    setTurns((t) => [...t, { role: "user", content }]);
    setText("");
    setBusy(true);
    try {
      const res = await api.post<Reply>(`/api/assistant/orders/${orderNumber}/chat/`, { message: content });
      setTurns((t) => [...t, { role: "assistant", content: res.reply }]);
      onOrderChanged?.(); // the agent may have cancelled the order or marked it refunded
    } catch (e) {
      setTurns((t) => [...t, { role: "assistant", content: (e as Error).message || "Something went wrong. Please try again.", failed: true }]);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => { e.preventDefault(); send(text); };

  return (
    <section className="rounded-3xl bg-white p-5 sm:p-7" aria-labelledby="help-h">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-sky-100 text-sky"><Headset size={20} /></span>
        <div>
          <h2 id="help-h" className="text-lg font-bold">Need help with this order?</h2>
          <p className="text-sm text-ink-500">Chat with Maya, our AI support agent.</p>
        </div>
      </div>

      <div ref={boxRef} className="mt-5 max-h-80 min-h-40 space-y-3 overflow-y-auto rounded-2xl bg-ink-50 p-4" aria-live="polite">
        {loading ? <p className="text-sm text-ink-500">Loading conversation…</p> : (
          <>
            <p className="max-w-[85%] rounded-2xl bg-white px-4 py-2.5 text-sm shadow-sm">{GREETING}</p>
            {turns.map((t, i) => (
              <div key={t.id ?? `n${i}`} className={t.role === "user" ? "flex justify-end" : ""}>
                <p className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${t.role === "user" ? "bg-ink text-white" : t.failed ? "bg-rhodo-100 text-rhodo" : "bg-white shadow-sm"}`}>{t.content}</p>
              </div>
            ))}
            {busy && <p className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm text-ink-500 shadow-sm"><LoaderCircle size={15} className="animate-spin" /> Maya is checking…</p>}
          </>
        )}
      </div>

      {turns.length === 0 && !loading && (
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK.map((q) => <button key={q} type="button" onClick={() => send(q)} disabled={busy} className="rounded-full border border-ink-200 px-3.5 py-1.5 text-xs font-semibold transition hover:border-ink disabled:opacity-50">{q}</button>)}
        </div>
      )}

      <form onSubmit={submit} className="mt-3 flex items-center gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} aria-label="Message to support" placeholder="Type your question…" className="h-11 min-w-0 flex-1 rounded-full border border-ink-200 px-4 text-sm outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60" />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send message" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-white transition hover:bg-ink-700 disabled:opacity-50"><Send size={17} /></button>
      </form>
      <p className="mt-2 text-xs text-ink-500">Replies are written by AI. Decisions on cancellations and refunds follow store policy.</p>
    </section>
  );
}
