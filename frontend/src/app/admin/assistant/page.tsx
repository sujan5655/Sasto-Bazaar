"use client";

import { useState } from "react";
import Link from "next/link";
import { Bot, CircleCheck, CircleX, Clock, ExternalLink, MessagesSquare, ShieldQuestion } from "lucide-react";
import { useAdminList } from "../../../hooks/useAdminList";
import { useApi } from "../../../hooks/useApi";
import { Card, FilterChips, PageHeader, SearchInput, StatCard, TableWrap, td, th, trClass } from "../../../components/admin/ui";
import StatusBadge from "../../../components/ui/StatusBadge";
import Pagination from "../../../components/ui/Pagination";
import { EmptyState, ErrorState } from "../../../components/ui/States";
import { TableSkeleton } from "../../../components/Skeletons";
import { formatDateTime, timeAgo } from "../../../utils/format";
import { ORDER_STATUS, REQUEST_STATUS } from "../../../utils/status";
import type { AssistantConversationRow, AssistantOverview, OrderStatus, SupportRequestRow } from "../../../types";

const kindLabel = { refund: "Refund", cancellation: "Cancellation" } as const;
const decider: Record<string, string> = { ai_manager: "AI manager", policy: "Policy check", "": "Awaiting staff" };

function Conversations() {
  const list = useAdminList<AssistantConversationRow>("/api/admin/assistant/conversations/", { escalated: "" });
  const rows = list.data?.results ?? [];
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
        <SearchInput value={list.filters.q} onChange={(v) => list.setFilter("q", v)} placeholder="Order number or customer" className="w-full sm:w-72" />
        <FilterChips label="Escalation" value={list.filters.escalated} onChange={(v) => list.setFilter("escalated", v)} options={[{ value: "", label: "All" }, { value: "1", label: "Escalated" }]} />
      </div>
      {list.loading ? <TableSkeleton cols={6} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? (
        <EmptyState icon={MessagesSquare} title="No conversations yet" description="Conversations appear here when customers chat with the support agent from an order page." />
      ) : (
        <>
          <TableWrap>
            <thead><tr><th className={th}>Customer</th><th className={th}>Order</th><th className={th}>Last message</th><th className={th}>Agents</th><th className={th}>Updated</th><th className={`${th} text-right`}>Open</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className={trClass}>
                  <td className={td}>{c.customer_name || c.customer}<span className="block text-xs text-ink-500">@{c.customer}</span></td>
                  <td className={td}>{c.order_number}<span className="mt-1 block"><StatusBadge meta={ORDER_STATUS[c.order_status as OrderStatus]} showIcon={false} /></span></td>
                  <td className={`${td} max-w-xs truncate text-ink-500`}>{c.last_message}</td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold">Support · {c.messages}</span>
                      {c.manager_involved && <span className="rounded-full bg-marigold-100 px-2 py-0.5 text-xs font-semibold text-amber-ink">Manager</span>}
                      {c.risk_assessed && <span className="rounded-full bg-rhodo-100 px-2 py-0.5 text-xs font-semibold text-rhodo">Risk</span>}
                    </div>
                  </td>
                  <td className={`${td} whitespace-nowrap text-xs text-ink-500`} title={formatDateTime(c.updated_at)}>{timeAgo(c.updated_at)}</td>
                  <td className={`${td} text-right`}><Link href={`/admin/assistant/${c.id}`} className="inline-flex items-center gap-1 text-sm font-semibold hover:underline" aria-label={`Open conversation ${c.id}`}>Open <ExternalLink size={14} /></Link></td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <div className="px-5 pb-4"><Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} /></div>
        </>
      )}
    </Card>
  );
}

function Requests() {
  const list = useAdminList<SupportRequestRow>("/api/admin/assistant/requests/", { status: "" });
  const rows = list.data?.results ?? [];
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4">
        <FilterChips label="Decision" value={list.filters.status} onChange={(v) => list.setFilter("status", v)} options={[{ value: "", label: "All" }, { value: "pending", label: "Pending" }, { value: "approved", label: "Approved" }, { value: "denied", label: "Denied" }]} />
      </div>
      {list.loading ? <TableSkeleton cols={6} /> : list.error ? <ErrorState message={list.error} onRetry={list.reload} /> : rows.length === 0 ? (
        <EmptyState icon={ShieldQuestion} title="No refund or cancellation requests" description="Requests the support agent sends to the manager are listed here with the decision and the reason." />
      ) : (
        <>
          <TableWrap>
            <thead><tr><th className={th}>Order</th><th className={th}>Type</th><th className={th}>Customer reason</th><th className={th}>Decision</th><th className={th}>Decided by</th><th className={th}>Note</th><th className={`${th} text-right`}>Chat</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={trClass}>
                  <td className={`${td} font-semibold`}>{r.order_number}<span className="block text-xs font-normal text-ink-500">@{r.customer}</span></td>
                  <td className={td}>{kindLabel[r.kind]}</td>
                  <td className={`${td} max-w-[14rem] text-ink-500`}><span className="line-clamp-2">{r.reason}</span></td>
                  <td className={td}><StatusBadge meta={REQUEST_STATUS[r.status]} /></td>
                  <td className={`${td} text-ink-500`}>{decider[r.decided_by] ?? r.decided_by}</td>
                  <td className={`${td} max-w-[16rem] text-ink-500`}><span className="line-clamp-2">{r.decision_note || "—"}</span></td>
                  <td className={`${td} text-right`}>{r.conversation && <Link href={`/admin/assistant/${r.conversation}`} className="text-sm font-semibold hover:underline">View</Link>}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <div className="px-5 pb-4"><Pagination page={list.page} pageSize={list.pageSize} count={list.data?.count ?? 0} onChange={list.setPage} /></div>
        </>
      )}
    </Card>
  );
}

export default function AdminAssistant() {
  const [tab, setTab] = useState<"conversations" | "requests">("conversations");
  const overview = useApi<AssistantOverview>("/api/admin/assistant/overview/");
  const o = overview.data;
  return (
    <div className="space-y-6">
      <PageHeader title="AI assistant" description="Watch the support agent, the manager agent and the risk agent at work." />
      {o && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Conversations" value={o.conversations} sub={`${o.conversations_today} active today`} icon={MessagesSquare} tone="bg-sky-100 text-sky" />
          <StatCard label="Refund and cancellation requests" value={o.requests} sub={`${o.refunds} refunds · ${o.cancellations} cancellations`} icon={Bot} tone="bg-ink-100 text-ink" />
          <StatCard label="Approved" value={o.approved} icon={CircleCheck} tone="bg-leaf-100 text-leaf" />
          <StatCard label="Denied" value={o.denied} sub={o.pending ? `${o.pending} waiting for staff` : undefined} icon={o.pending ? Clock : CircleX} tone="bg-rhodo-100 text-rhodo" />
        </div>
      )}
      <FilterChips label="View" value={tab} onChange={setTab} options={[{ value: "conversations", label: "Conversations" }, { value: "requests", label: "Requests" }]} />
      {tab === "conversations" ? <Conversations /> : <Requests />}
    </div>
  );
}
