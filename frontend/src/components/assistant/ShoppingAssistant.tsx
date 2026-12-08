"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, Send, Sparkles, X } from "lucide-react";
import { api } from "../../utils/api";
import type { ChatTurn, ProductSuggestion, RecommendResponse } from "../../types";
import SuggestionCard from "./SuggestionCard";

interface Entry extends ChatTurn {
  products?: ProductSuggestion[];
  failed?: boolean;
}

const GREETING: Entry = {
  role: "assistant",
  content: "Hi, I am the Sasto Bazaar shopping assistant. Tell me what you are looking for, your budget or who it is for, and I will suggest products from our store.",
};
const IDEAS = ["A gift under Rs. 2000", "Something for my kitchen", "Best rated products", "Cheap and useful"];

/** Floating AI shopping assistant. Every suggestion is a real catalogue product with its photo, features and description. */
export default function ShoppingAssistant() {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([GREETING]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [entries, busy, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const send = async (message: string) => {
    const content = message.trim();
    if (!content || busy) return;
    const history: ChatTurn[] = [...entries.filter((e) => !e.failed), { role: "user" as const, content }]
      .slice(1) // drop the greeting
      .map((e) => ({ role: e.role, content: e.content }));
    setEntries((list) => [...list, { role: "user", content }]);
    setText("");
    setBusy(true);
    try {
      const res = await api.post<RecommendResponse>("/api/assistant/recommend/", { messages: history }, { auth: false });
      setEntries((list) => [...list, { role: "assistant", content: res.message, products: res.products }]);
    } catch (e) {
      setEntries((list) => [...list, { role: "assistant", content: (e as Error).message || "Something went wrong. Please try again.", failed: true }]);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(text);
  };

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Open the shopping assistant" className="fixed bottom-5 right-5 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-white shadow-xl shadow-ink/25 transition hover:-translate-y-0.5 hover:bg-ink-700">
          <Sparkles size={18} className="text-marigold" /> Ask AI
        </button>
      )}
      {open && (
        <section role="dialog" aria-label="Shopping assistant" className="fixed inset-x-3 bottom-3 z-50 flex max-h-[min(40rem,calc(100dvh-1.5rem))] flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-2xl shadow-ink/20 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[26rem]">
          <header className="flex items-center justify-between gap-3 bg-ink px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-marigold text-ink"><Sparkles size={18} /></span>
              <div>
                <p className="font-bold leading-tight">Shopping assistant</p>
                <p className="text-xs text-white/60">Suggests products from our store</p>
              </div>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close assistant" className="rounded-full p-2 transition hover:bg-white/10"><X size={18} /></button>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto bg-ink-50/60 p-4" aria-live="polite">
            {entries.map((e, i) => (
              <div key={i} className={e.role === "user" ? "flex justify-end" : "flex flex-col items-start gap-3"}>
                <p className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${e.role === "user" ? "bg-ink text-white" : e.failed ? "bg-rhodo-100 text-rhodo" : "bg-white text-ink shadow-sm"}`}>{e.content}</p>
                {e.products && e.products.length > 0 && (
                  <div className="w-full space-y-3">
                    {e.products.map((p) => <SuggestionCard key={p.id} product={p} variant="compact" onNavigate={() => setOpen(false)} />)}
                  </div>
                )}
              </div>
            ))}
            {busy && <p className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm text-ink-500 shadow-sm"><LoaderCircle size={15} className="animate-spin" /> Finding products…</p>}
            {entries.length === 1 && !busy && (
              <div className="flex flex-wrap gap-2">
                {IDEAS.map((idea) => <button key={idea} type="button" onClick={() => send(idea)} className="rounded-full border border-ink-200 bg-white px-3.5 py-1.5 text-xs font-semibold transition hover:border-ink">{idea}</button>)}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={submit} className="flex items-center gap-2 border-t border-ink-100 bg-white p-3">
            <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} aria-label="Message" placeholder="What are you looking for?" className="h-11 min-w-0 flex-1 rounded-full border border-ink-200 px-4 text-sm outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-marigold text-ink transition hover:bg-marigold-600 disabled:opacity-50"><Send size={17} /></button>
          </form>
        </section>
      )}
    </>
  );
}
