"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bot, CircleAlert, ClipboardCheck, Headset, Radio, ShieldAlert, UserRound, Wrench } from "lucide-react";
import { api } from "../../../../utils/api";
import { Card, PageHeader } from "../../../../components/admin/ui";
import StatusBadge from "../../../../components/ui/StatusBadge";
import { ErrorState } from "../../../../components/ui/States";
import { Skeleton } from "../../../../components/Skeletons";
import { formatDateTime } from "../../../../utils/format";
import { ORDER_STATUS, PAYMENT_STATUS, REQUEST_STATUS } from "../../../../utils/status";
import type { AgentLogRow, AssistantConversationDetail, OrderStatus, PaymentStatus } from "../../../../types";

const LOG_STYLE: Record<string, { label: string; tone: string; icon: typeof Bot }> = {
  user_message: { label: "Customer", tone: "bg-ink-100 text-ink-700", icon: UserRound },
  tool_call: { label: "Tool call", tone: "bg-sky-100 text-sky", icon: Wrench },
  tool_result: { label: "Tool result", tone: "bg-sky-100 text-sky", icon: Wrench },
  policy: { label: "Policy check", tone: "bg-ink-100 text-ink-700", icon: ClipboardCheck },
  manager: { label: "Manager", tone: "bg-marigold-100 text-amber-ink", icon: Bot },
  risk: { label: "Risk", tone: "bg-rhodo-100 text-rhodo", icon: ShieldAlert },
  final: { label: "Reply sent", tone: "bg-leaf-100 text-leaf", icon: Headset },
  error: { label: "Error", tone: "bg-rhodo-100 text-rhodo", icon: CircleAlert },
};

const POLL_MS = 2500;

export default function AdminConversation() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<AssistantConversationDetail | null>(null);
  const [logs, setLogs] = useState<AgentLogRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const lastLog = useRef(0);

  // Live monitor: every few seconds ask only for log rows newer than the last one we have.
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const d = await api.get<AssistantConversationDetail>(`/api/admin/assistant/conversations/${id}/`, lastLog.current ? { after: lastLog.current } : undefined);
        if (stopped) return;
        setDetail(d);
        if (d.logs.length) {
          lastLog.current = d.logs[d.logs.length - 1].id;
          setLogs((cur) => [...cur, ...d.logs]);
        }
        setError(null);
        setLive(true);
      } catch (e) {
        if (stopped) return;
        if (!lastLog.current && !detail) setError((e as Error).message);
        setLive(false);
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => { stopped = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (error) return <ErrorState message={error} onRetry={() => window.location.reload()} />;
  if (!detail) return <div className="space-y-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-96 rounded-2xl" /></div>;

  return (
    <div className="space-y-6">
      <Link href="/admin/assistant" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink"><ArrowLeft size={15} /> All conversations</Link>
      <PageHeader
        title={`${detail.order_number}`}
        description={`${detail.customer_name || detail.customer} · ${detail.customer_email || `@${detail.customer}`}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge meta={ORDER_STATUS[detail.order_status as OrderStatus]} />
            <StatusBadge meta={PAYMENT_STATUS[detail.payment_status as PaymentStatus]} />
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${live ? "bg-leaf-100 text-leaf" : "bg-ink-100 text-ink-500"}`}><Radio size={13} className={live ? "animate-pulse" : ""} /> {live ? "Live" : "Reconnecting"}</span>
          </div>
        }
      />

      {detail.requests.length > 0 && (
        <Card title="Refund and cancellation requests">
          <ul className="divide-y divide-ink-100">
            {detail.requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-sm">
                <div>
                  <p className="font-semibold capitalize">{r.kind} request</p>
                  <p className="mt-0.5 max-w-xl text-ink-500">{r.reason}</p>
                  {r.decision_note && <p className="mt-1 max-w-xl"><span className="font-semibold">Decision note:</span> {r.decision_note}</p>}
                </div>
                <div className="text-right"><StatusBadge meta={REQUEST_STATUS[r.status]} /><p className="mt-1 text-xs text-ink-500">{r.decided_by === "ai_manager" ? "Decided by the AI manager" : r.decided_by === "policy" ? "Decided by policy check" : "Waiting for staff"}</p></div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title="Conversation">
          <ol className="space-y-3 p-5" aria-label="Chat transcript">
            {detail.messages.length === 0 && <li className="text-sm text-ink-500">No messages yet.</li>}
            {detail.messages.map((m) => (
              <li key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "bg-ink text-white" : "bg-ink-50"}`}>
                  <p className="whitespace-pre-line">{m.content}</p>
                  <p className={`mt-1 text-[11px] ${m.role === "user" ? "text-white/60" : "text-ink-500"}`}>{m.role === "user" ? "Customer" : "Maya"} · {formatDateTime(m.created_at)}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <Card title="Agent activity">
          <ol className="max-h-[36rem] space-y-2 overflow-y-auto p-5" aria-label="Agent activity">
            {logs.length === 0 && <li className="text-sm text-ink-500">No activity recorded yet.</li>}
            {logs.map((l) => {
              const s = LOG_STYLE[l.event_type] ?? { label: l.event_type, tone: "bg-ink-100 text-ink-700", icon: Bot };
              const Icon = s.icon;
              return (
                <li key={l.id} className="flex gap-3 text-sm">
                  <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${s.tone}`}><Icon size={14} /></span>
                  <div className="min-w-0">
                    <p><span className="font-semibold">{s.label}</span> <span className="text-xs text-ink-500">{formatDateTime(l.created_at)}</span></p>
                    <p className="break-words text-ink-700">{l.message}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </div>
  );
}
