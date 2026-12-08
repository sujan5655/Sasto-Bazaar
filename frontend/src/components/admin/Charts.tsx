"use client";

import { useState } from "react";
import { formatCompact, formatPrice } from "../../utils/format";

interface Point { label: string; value: number; detail?: string }

const W = 640;
const H = 240;
const PAD = { l: 48, r: 12, t: 12, b: 28 };

function niceMax(max: number) {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  const n = max / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

function Frame({ title, ticks, max, children, onLeave }: { title: string; ticks: number; max: number; children: React.ReactNode; onLeave?: () => void }) {
  const ih = H - PAD.t - PAD.b;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="h-auto w-full overflow-visible" onMouseLeave={onLeave}>
      <title>{title}</title>
      {Array.from({ length: ticks + 1 }).map((_, i) => {
        const y = PAD.t + ih - (i / ticks) * ih;
        return (
          <g key={i}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y} y2={y} stroke="var(--color-ink-100)" strokeWidth={1} />
            <text x={PAD.l - 8} y={y + 4} textAnchor="end" fontSize={11} fill="var(--color-ink-500)">{formatCompact((i / ticks) * max)}</text>
          </g>
        );
      })}
      {children}
    </svg>
  );
}

function Tooltip({ x, p, money, unit }: { x: number; p: Point; money: boolean; unit: string }) {
  const left = x > W * 0.7;
  return (
    <foreignObject x={left ? x - 150 : x + 10} y={PAD.t} width={140} height={64} pointerEvents="none">
      <div className="rounded-xl bg-ink px-3 py-2 text-xs text-white shadow-lg">
        <p className="text-white/70">{p.label}</p>
        <p className="font-display text-sm font-bold">{money ? formatPrice(p.value) : `${p.value} ${unit}`}</p>
        {p.detail && <p className="text-white/70">{p.detail}</p>}
      </div>
    </foreignObject>
  );
}

/** Single-series area chart with a crosshair tooltip (keyboard: arrow keys when focused). */
export function AreaChart({ data, title, money = true, unit = "orders" }: { data: Point[]; title: string; money?: boolean; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const x = (i: number) => PAD.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(data.length - 1)},${PAD.t + ih} L${x(0)},${PAD.t + ih} Z`;
  const labelEvery = Math.ceil(data.length / 6);

  return (
    <div
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1));
        if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? data.length) - 1));
        if (e.key === "Escape") setHover(null);
      }}
      onBlur={() => setHover(null)}
      className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ink"
    >
      <Frame title={title} ticks={4} max={max} onLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--color-marigold)" stopOpacity={0.55} />
            <stop offset="100%" stopColor="var(--color-marigold)" stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#area-fill)" />
        <path d={line} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {data.map((d, i) => i % labelEvery === 0 && (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--color-ink-500)">{d.label.slice(5).replace("-", "/")}</text>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} stroke="var(--color-ink-300)" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(data[hover].value)} r={5} fill="var(--color-ink)" stroke="white" strokeWidth={2} />
            <Tooltip x={x(hover)} p={data[hover]} money={money} unit={unit} />
          </g>
        )}
        {data.map((_, i) => (
          <rect key={i} x={x(i) - iw / data.length / 2} y={PAD.t} width={iw / data.length} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </Frame>
    </div>
  );
}

/** Single-series vertical bars, 4px rounded tops, per-bar hover tooltip. */
export function BarChart({ data, title, money = true }: { data: Point[]; title: string; money?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const slot = iw / data.length;
  const bw = Math.min(28, slot * 0.6);
  return (
    <Frame title={title} ticks={4} max={max} onLeave={() => setHover(null)}>
      {data.map((d, i) => {
        const h = (d.value / max) * ih;
        const cx = PAD.l + slot * i + slot / 2;
        return (
          <g key={i} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${d.label}: ${money ? formatPrice(d.value) : d.value}`}>
            <rect x={PAD.l + slot * i} y={PAD.t} width={slot} height={ih} fill="transparent" />
            <path
              d={`M${cx - bw / 2},${PAD.t + ih} v${-Math.max(h - 4, 0)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 v${Math.max(h - 4, 0)} z`}
              fill={hover === i ? "var(--color-ink)" : "var(--color-ink-700)"}
              opacity={hover === null || hover === i ? 1 : 0.55}
              className="origin-bottom animate-grow-up"
              style={{ transformBox: "fill-box" }}
            />
            <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--color-ink-500)">{d.label.slice(5) ? new Date(`${d.label}-01`).toLocaleString("en", { month: "short" }) : d.label}</text>
          </g>
        );
      })}
      {hover !== null && <Tooltip x={PAD.l + slot * hover + slot / 2} p={{ ...data[hover], label: new Date(`${data[hover].label}-01`).toLocaleString("en", { month: "long", year: "numeric" }) }} money={money} unit="orders" />}
    </Frame>
  );
}
