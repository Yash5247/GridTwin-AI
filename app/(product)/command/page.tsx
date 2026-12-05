"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFleet } from "@/components/shell/fleet-context";
import { chartAxis, chartTooltip } from "@/components/ui/chart";
import { optimize, optimizerQuery, simulatorQuery } from "@/lib/causal/optimize";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { evaluation, unitStatic } from "@/lib/fleet";
import { formatPercent, formatPoints, formatTimestamp, formatUsd } from "@/lib/format";
import { maintenanceDelayed, SHIFT } from "@/lib/shift";
import { cn } from "@/lib/cn";

type StatusFilter = "all" | "critical" | "watch" | "stable";
type Series = "winding" | "load" | "oil" | "moisture" | "insulation" | "risk";

const seriesMeta: Record<Series, { label: string; unit: string }> = {
  winding: { label: "Winding temperature", unit: "°C" },
  load: { label: "Load", unit: "%" },
  oil: { label: "Oil temperature", unit: "°C" },
  moisture: { label: "Moisture", unit: "ppm" },
  insulation: { label: "Insulation health", unit: "" },
  risk: { label: "Hourly structural risk", unit: "%" },
};

const tone: Record<string, string> = {
  stable: "text-emerald",
  watch: "text-amber",
  critical: "text-crimson",
};

export default function CommandPage() {
  const { summaries, selected, summary, select } = useFleet();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [region, setRegion] = useState("all");
  const [series, setSeries] = useState<Series>("winding");
  const [eventType, setEventType] = useState("all");
  const delayed = maintenanceDelayed(selected.id);
  const regions = ["all", ...Array.from(new Set(summaries.map((item) => item.unit.region)))];
  const visible = summaries.filter((item) => {
    const haystack = `${item.unit.id} ${item.unit.name} ${item.unit.substation} ${item.unit.region}`.toLowerCase();
    if (query && !haystack.includes(query.toLowerCase())) return false;
    if (status !== "all" && item.status !== status) return false;
    if (region !== "all" && item.unit.region !== region) return false;
    return true;
  });
  const events = selected.recentEvents.filter((event) => eventType === "all" || event.type === eventType).slice().reverse();
  const meta = seriesMeta[series];
  const chart = selected.history.map((point) => ({
    t: formatTimestamp(point.timestamp),
    value: series === "risk" ? point.risk * 100 : point[series],
  }));
  const target = Math.max(0.02, summary.mean * 0.8);
  const advice = useMemo(
    () =>
      optimize(selected.state as TwinState, unitStatic(selected), selected.hourIndex + 1, {
        targetRisk: target,
        budget: SHIFT.budget,
        horizon: SHIFT.horizon,
        maxLoadReduction: SHIFT.maxLoadReduction,
        allowCooling: true,
        allowMaintenance: !delayed,
        conservative: false,
        draws: 6,
        seed: hashSeed(selected.id, 915),
      }),
    [selected, target, delayed],
  );
  const plan = advice.recommended ?? advice.bestInBudget;
  const state = selected.state;
  const sensors: Array<[string, string]> = [
    ["Load", `${state.load_pct.toFixed(1)}%`],
    ["Winding", `${state.winding_temp_c.toFixed(1)}°C`],
    ["Oil", `${state.oil_temp_c.toFixed(1)}°C`],
    ["Moisture", `${state.oil_moisture_ppm.toFixed(1)} ppm`],
    ["Cooling", state.cooling_efficiency.toFixed(2)],
    ["Insulation", state.insulation_health.toFixed(1)],
    ["Voltage", state.voltage_fluctuation_pct.toFixed(2)],
    ["Grid stress", state.grid_stress.toFixed(2)],
  ];

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="kicker">Command</p>
          <h1 className="mt-1 text-2xl md:text-3xl">{selected.name}</h1>
        </div>
        <button
          type="button"
          className="rounded-md border border-line px-3 py-1.5 text-sm"
          onClick={() => navigator.clipboard.writeText(`${selected.name}: structural 24h ${formatPercent(summary.mean)}, predictive ${formatPercent(summary.predictive)}. In-budget plan ${formatPercent(plan.meanRisk)} at ${formatUsd(plan.cost)}. Synthetic.`)}
        >
          Copy briefing
        </button>
      </header>

      <div className="mt-4 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="panel flex max-h-[720px] flex-col">
          <div className="space-y-2 border-b border-line p-2">
            <input className="field" placeholder="Name, id, substation" aria-label="Search transformers" value={query} onChange={(event) => setQuery(event.target.value)} />
            <div className="flex flex-wrap gap-1" role="group" aria-label="Status">
              {(["all", "critical", "watch", "stable"] as StatusFilter[]).map((item) => (
                <button key={item} type="button" className="choice capitalize" aria-pressed={status === item} onClick={() => setStatus(item)}>{item}</button>
              ))}
            </div>
            <select className="field" aria-label="Filter by region" value={region} onChange={(event) => setRegion(event.target.value)}>
              {regions.map((item) => <option key={item} value={item}>{item === "all" ? "All regions" : item}</option>)}
            </select>
          </div>
          <div className="overflow-auto" aria-label="Fleet">
            {visible.length === 0 && <p className="px-3 py-4 text-sm text-muted">No transformer matches.</p>}
            {visible.map((item) => (
              <button
                key={item.unit.id}
                type="button"
                aria-pressed={item.unit.id === selected.id}
                onClick={() => select(item.unit.id)}
                className={cn(
                  "grid w-full grid-cols-[3.4rem_minmax(0,1fr)_auto] items-baseline gap-2 border-b border-line px-2 py-1.5 text-left text-sm",
                  item.unit.id === selected.id && "border-l-2 border-l-amber bg-panel2",
                )}
              >
                <span className="mono text-xs text-muted">{item.unit.id}</span>
                <span className="truncate">{item.unit.name} <span className="text-xs text-muted">{item.unit.region}</span></span>
                <span className={cn("mono text-xs", tone[item.status])}>{formatPercent(item.mean)}</span>
              </button>
            ))}
          </div>
        </div>

        <section className="min-w-0 space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <Reading label="Structural 24h" value={formatPercent(summary.mean)} note="Mean of 8 shared-noise rollouts" />
            <Reading label="Predictive 24h" value={formatPercent(summary.predictive)} note="Deployed logistic model" />
            <Reading label="Last-hour structural" value={formatPercent(state.failure_probability)} note="Risk equation now" />
          </div>

          <div className="panel p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="kicker">Simulated plan · {SHIFT.horizon}h · synthetic</p>
                <h2 className="mt-1 text-xl">{advice.feasible ? "Target met" : "Target infeasible"} · {planTitle(plan)}</h2>
              </div>
              <Link className="rounded-md bg-amber px-3 py-1.5 text-sm font-medium text-ink" href={simulatorQuery(selected.id, plan, SHIFT.horizon)}>
                Open in simulator
              </Link>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Reading label="Baseline" value={formatPercent(advice.baseline.meanRisk)} />
              <Reading label={advice.feasible ? "Recommended" : "Best in budget"} value={formatPercent(plan.meanRisk)} />
              <Reading label="Change" value={formatPoints(plan.meanRisk - advice.baseline.meanRisk)} />
              <Reading label="p10–p90" value={`${formatPercent(plan.p10)}–${formatPercent(plan.p90)}`} />
            </dl>
            <div className="mt-3 grid gap-3 text-sm md:grid-cols-[auto_1fr] md:items-start">
              <p className="mono text-lg text-amber">{formatUsd(plan.cost)}</p>
              <ul className="grid gap-1 text-muted sm:grid-cols-2">
                <li>Budget {formatUsd(SHIFT.budget)}</li>
                <li>Load cut ≤ {Math.round(SHIFT.maxLoadReduction * 100)}%</li>
                <li>Cooling allowed</li>
                <li>{delayed ? `Maintenance unavailable for ${SHIFT.delayHours}h` : "Maintenance allowed"}</li>
                <li>Target {formatPercent(target)}</li>
                <li>Mean risk, not the 90th percentile</li>
              </ul>
            </div>
            {!advice.feasible && (
              <p className="mt-3 text-sm text-amber">
                No grid point meets {formatPercent(target)} inside the budget. Lowest in-budget risk is {formatPercent(advice.bestInBudget.meanRisk)} at {formatUsd(advice.bestInBudget.cost)}.
              </p>
            )}
            <p className="mt-3 text-sm">
              <Link className="underline" href={optimizerQuery(selected.id, { target, budget: SHIFT.budget, maxLoad: SHIFT.maxLoadReduction, cooling: true, maintenance: !delayed })}>
                Adjust the constraints
              </Link>
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
            {sensors.map(([label, value]) => (
              <div key={label} className="bg-panel px-3 py-2">
                <dt className="kicker">{label}</dt>
                <dd className="mono text-base">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="panel h-72 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="kicker">Last 72 hours · {meta.label}{meta.unit ? ` (${meta.unit})` : ""}</p>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Chart series">
                {(Object.keys(seriesMeta) as Series[]).map((item) => (
                  <button key={item} type="button" className="choice" aria-pressed={series === item} onClick={() => setSeries(item)}>{seriesMeta[item].label}</button>
                ))}
              </div>
            </div>
            <ResponsiveContainer width="100%" height="78%">
              <LineChart data={chart}>
                <CartesianGrid stroke="#39473e" />
                <XAxis dataKey="t" hide />
                <YAxis {...chartAxis} unit={meta.unit === "°C" ? "°" : meta.unit === "%" ? "%" : undefined} width={48} />
                <Tooltip contentStyle={chartTooltip} />
                <Legend />
                <Line dataKey="value" name={`${meta.label}${meta.unit ? ` (${meta.unit})` : ""}`} stroke="#ffc14d" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="panel p-4">
              <p className="kicker">Causal evidence · fleet held-out window</p>
              <ul className="mt-2 text-sm">
                {evaluation.effects.map((effect) => (
                  <li key={effect.id} className="flex items-center justify-between gap-3 border-b border-line py-1.5">
                    <span>{effect.label}</span>
                    <span className="text-right text-xs uppercase text-muted">{effect.verdict.replaceAll("-", " ")}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="panel p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="kicker">Recent events</p>
                <select className="field w-auto" aria-label="Filter events" value={eventType} onChange={(event) => setEventType(event.target.value)}>
                  <option value="all">All types</option>
                  <option value="failure">Failures</option>
                  <option value="overload">Overloads</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="cooling_degradation">Cooling degradation</option>
                </select>
              </div>
              {events.length === 0 ? (
                <p className="mt-3 text-sm text-muted">None in the recent window.</p>
              ) : (
                <ul className="mt-2 text-sm">
                  {events.map((event, index) => (
                    <li key={`${event.timestamp}-${event.type}-${index}`} className="flex justify-between gap-3 border-b border-line py-1.5">
                      <span className="capitalize">{event.type.replaceAll("_", " ")}</span>
                      <span className="text-muted">{formatTimestamp(event.timestamp)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function planTitle(candidate: { loadScale: number; coolingDelta: number; maintenance: boolean }) {
  const parts = [];
  if (candidate.loadScale < 0.999) parts.push(`load ${Math.round(candidate.loadScale * 100)}%`);
  if (candidate.coolingDelta > 0) parts.push(`cooling +${candidate.coolingDelta.toFixed(2)}`);
  if (candidate.maintenance) parts.push("maintenance");
  return parts.length ? parts.join(" · ") : "No intervention";
}

function Reading({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border border-line bg-panel px-3 py-2">
      <div className="kicker">{label}</div>
      <div className="mono text-xl">{value}</div>
      {note && <div className="mt-1 text-xs text-muted">{note}</div>}
    </div>
  );
}
