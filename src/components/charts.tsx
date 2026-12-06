import { money, shortNum } from "@/lib/format";

/* Hand-written SVG charts. Thin marks, rounded data ends, a 2px surface gap between bars,
   recessive grid, a legend for 2+ series, and a <title> tooltip on every mark. */

export type Series = { name: string; color: string; values: number[] };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const s of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (s * p >= v) return s * p;
  return 10 * p;
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-muted">
      {items.map((i) => (
        <span key={i.name} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />{i.name}
        </span>
      ))}
    </div>
  );
}

/** Grouped vertical bars over time buckets; negative values hang below zero. One y-axis only. */
export function GroupedBars({ labels, series, height = 240, empty = "No data in this period.", unit = "KSh " }: { labels: string[]; series: Series[]; height?: number; empty?: string; unit?: string }) {
  const fmt = (v: number) => (unit ? `${unit}${money(v)}` : v.toLocaleString());
  const all = series.flatMap((s) => s.values);
  if (!all.some((v) => v !== 0)) return <p className="grid h-40 place-items-center text-sm text-muted">{empty}</p>;
  const max = niceMax(Math.max(0, ...all)), min = Math.min(0, ...all) < 0 ? -niceMax(-Math.min(...all)) : 0;
  const W = Math.max(560, labels.length * (series.length * 10 + 14)), H = height, L = 48, B = 24, T = 8;
  const y = (v: number) => T + ((max - v) / (max - min)) * (H - T - B);
  const band = (W - L) / labels.length;
  const bw = Math.max(3, Math.min(22, (band - 6) / series.length - 2));
  const every = Math.ceil(labels.length / 12);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => min + (max - min) * f);
  return (
    <div className="space-y-2">
      {series.length > 1 && <Legend items={series} />}
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[560px]" role="img" aria-label={series.map((s) => s.name).join(" and ") + " chart"}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={t === 0 ? 1.5 : 1} />
              <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--muted)">{shortNum(t)}</text>
            </g>
          ))}
          {labels.map((lab, i) => {
            const x0 = L + i * band + (band - series.length * (bw + 2)) / 2;
            return (
              <g key={i}>
                <rect x={L + i * band} y={T} width={band} height={H - T - B} fill="transparent">
                  <title>{`${lab}\n${series.map((s) => `${s.name}: ${fmt(s.values[i])}`).join("\n")}`}</title>
                </rect>
                {series.map((s, k) => {
                  const v = s.values[i];
                  if (!v) return null;
                  const top = Math.min(y(v), y(0)), h = Math.max(1, Math.abs(y(v) - y(0)));
                  return (
                    <rect key={k} x={x0 + k * (bw + 2)} y={top} width={bw} height={h} rx={Math.min(4, bw / 2)} fill={s.color} className="pointer-events-none">
                      <title>{`${lab} · ${s.name}: ${fmt(v)}`}</title>
                    </rect>
                  );
                })}
                {i % every === 0 && <text x={L + i * band + band / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--muted)">{lab}</text>}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/** Ranked horizontal bars (top customers, categories, suppliers). Values are always printed. */
export function HBars({ rows, color = "var(--series-1)", empty }: { rows: { label: string; value: number; note?: string }[]; color?: string; empty: string }) {
  if (!rows.length) return <p className="py-8 text-center text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: KSh ${money(r.value)}`}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate">{r.label}</span>
            <span className="whitespace-nowrap tabular-nums text-muted">KSh {money(r.value)}{r.note && ` · ${r.note}`}</span>
          </div>
          <div className="h-2 rounded-full bg-surface-2">
            <div className="h-2 rounded-full" style={{ width: `${Math.max(1, (Math.abs(r.value) / max) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Donut for share of total, at most 5 slices (top 4 + Others), with a legend carrying percentages. */
export function Donut({ slices, centerLabel, empty }: { slices: { label: string; value: number }[]; centerLabel: string; empty: string }) {
  const pos = slices.filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  if (!pos.length) return <p className="py-8 text-center text-sm text-muted">{empty}</p>;
  const shown = pos.length > 5 ? [...pos.slice(0, 4), { label: "Others", value: pos.slice(4).reduce((a, s) => a + s.value, 0) }] : pos;
  const colors = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-other)"];
  const total = shown.reduce((a, s) => a + s.value, 0);
  const R = 70, r = 46, C = 90;
  const starts = shown.map((_, i) => -Math.PI / 2 + (shown.slice(0, i).reduce((a, s) => a + s.value, 0) / total) * Math.PI * 2);
  const arcs = shown.map((s, i) => {
    const a0 = starts[i], a1 = a0 + (s.value / total) * Math.PI * 2 - (shown.length > 1 ? 0.02 : 0);
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad: number, a: number) => `${C + rad * Math.cos(a)} ${C + rad * Math.sin(a)}`;
    const d = shown.length === 1
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} L ${C - 0.01} ${C - r} A ${r} ${r} 0 1 0 ${C} ${C - r} Z`
      : `M ${p(R, a0)} A ${R} ${R} 0 ${big} 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 ${big} 0 ${p(r, a0)} Z`;
    return { d, color: s.label === "Others" ? colors[4] : colors[i], ...s };
  });
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 180 180" className="h-44 w-44" role="img" aria-label={centerLabel}>
        {arcs.map((a) => <path key={a.label} d={a.d} fill={a.color}><title>{`${a.label}: KSh ${money(a.value)} (${((a.value / total) * 100).toFixed(1)}%)`}</title></path>)}
        <text x={C} y={C - 4} textAnchor="middle" fontSize="10" fill="var(--muted)">{centerLabel}</text>
        <text x={C} y={C + 12} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">{shortNum(total)}</text>
      </svg>
      <ul className="space-y-1.5 text-sm">
        {arcs.map((a) => (
          <li key={a.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: a.color }} />
            <span>{a.label}</span><span className="tabular-nums text-muted">{((a.value / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cumulative sparkline for a KPI tile. */
export function Sparkline({ values, color = "var(--series-1)" }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), W = 120, H = 32;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * W},${H - 3 - ((v - min) / (max - min || 1)) * (H - 6)}`).join(" ");
  return <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-28" aria-hidden><polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

/** KPI tile: value, change vs comparison period (direction-aware colour + arrow + text), sparkline. */
export function Kpi({ label, value, change, changeText, goodWhen = "up", spark, neutral }: {
  label: string; value: string; change: number | null; changeText: string; goodWhen?: "up" | "down"; spark?: number[]; neutral?: boolean;
}) {
  const dir = change === null || Math.abs(change) < 0.05 ? 0 : change > 0 ? 1 : -1;
  const good = goodWhen === "up" ? dir > 0 : dir < 0;
  const tone = neutral || dir === 0 ? "text-muted" : good ? "text-success" : "text-danger";
  return (
    <div className="card card-pad flex flex-col gap-2">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="flex items-end justify-between gap-2">
        <div className="text-2xl font-bold tabular-nums">{value}</div>
        {spark && <Sparkline values={spark} />}
      </div>
      <div className={`text-xs ${tone}`}>{dir > 0 ? "▲ " : dir < 0 ? "▼ " : ""}{changeText}</div>
    </div>
  );
}
