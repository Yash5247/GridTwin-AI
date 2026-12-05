"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CartesianGrid, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { useFleet } from "@/components/shell/fleet-context";
import { chartAxis, chartTooltip } from "@/components/ui/chart";
import { Slider } from "@/components/ui/slider";
import { explainRecommendation } from "@/lib/causal/explain";
import { costParts, optimize, simulatorQuery, type Candidate } from "@/lib/causal/optimize";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { unitStatic } from "@/lib/fleet";
import { formatPercent, formatPoints, formatUsd } from "@/lib/format";
import { maintenanceDelayed, SHIFT } from "@/lib/shift";

export default function OptimizePage() {
  const { selected } = useFleet();
  const params = useSearchParams();
  const queryKey = params.toString();
  const [target, setTarget] = useState<number>(SHIFT.targetRisk);
  const [budget, setBudget] = useState<number>(SHIFT.budget);
  const [maxLoad, setMaxLoad] = useState<number>(SHIFT.maxLoadReduction);
  const [allowCooling, setAllowCooling] = useState(true);
  const [allowMaintenance, setAllowMaintenance] = useState(false);
  const [conservative, setConservative] = useState(false);
  const delayed = maintenanceDelayed(selected.id);
  const appliedQuery = useRef("");

  useEffect(() => {
    const current = new URLSearchParams(queryKey);
    current.delete("unit");
    const key = current.toString();
    if (key === appliedQuery.current) return;
    appliedQuery.current = key;
    const nextTarget = numberParam(current.get("target"));
    const nextBudget = numberParam(current.get("budget"));
    const nextLoad = numberParam(current.get("maxload"));
    if (nextTarget != null) setTarget(clamp(nextTarget, 0.01, 0.8));
    if (nextBudget != null) setBudget(Math.max(0, nextBudget));
    if (nextLoad != null) setMaxLoad(clamp(nextLoad, 0, 0.3));
    if (current.get("cooling") === "1" || current.get("cooling") === "0") setAllowCooling(current.get("cooling") === "1");
    if (current.get("maint") === "1" || current.get("maint") === "0") setAllowMaintenance(current.get("maint") === "1");
    if (current.get("conservative") === "1" || current.get("conservative") === "0") setConservative(current.get("conservative") === "1");
  }, [queryKey]);

  const result = useMemo(
    () =>
      optimize(selected.state as TwinState, unitStatic(selected), selected.hourIndex + 1, {
        targetRisk: target,
        budget,
        horizon: SHIFT.horizon,
        maxLoadReduction: maxLoad,
        allowCooling,
        allowMaintenance,
        conservative,
        draws: 8,
        seed: hashSeed(selected.id, 915),
      }),
    [selected, target, budget, maxLoad, allowCooling, allowMaintenance, conservative],
  );
  const focus = result.recommended ?? result.bestInBudget;
  const parts = costParts({ loadScale: focus.loadScale, coolingDelta: focus.coolingDelta, maintenance: focus.maintenance }, SHIFT.horizon);
  const points = result.candidates.map((candidate) => ({
    cost: Math.round(candidate.cost),
    risk: Number((candidate.meanRisk * 100).toFixed(2)),
    focus: samePlan(candidate, focus) ? 1 : 0,
  }));
  const cloud = points.filter((point) => point.focus === 0);
  const marked = points.filter((point) => point.focus === 1);
  const explanation = explainRecommendation(selected.name, result);

  function applyScenario(next: { target: number; budget: number; maxLoad: number; cooling: boolean; maintenance: boolean; conservative: boolean }) {
    setTarget(clamp(next.target, 0.01, 0.8));
    setBudget(next.budget);
    setMaxLoad(next.maxLoad);
    setAllowCooling(next.cooling);
    setAllowMaintenance(next.maintenance);
    setConservative(next.conservative);
  }

  function reset() {
    applyScenario({ target: SHIFT.targetRisk, budget: SHIFT.budget, maxLoad: SHIFT.maxLoadReduction, cooling: true, maintenance: false, conservative: false });
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="kicker">Optimizer · {SHIFT.horizon}h horizon · synthetic</p>
          <h1 className="mt-1 text-2xl md:text-3xl">{selected.name}</h1>
        </div>
        <div className="flex flex-wrap gap-1">
          <button type="button" className="choice" onClick={reset}>Reset</button>
          <button type="button" className="choice" onClick={() => applyScenario({ target: Math.max(0.02, result.baseline.meanRisk * 0.8), budget: SHIFT.budget, maxLoad: SHIFT.maxLoadReduction, cooling: true, maintenance: !delayed, conservative: false })}>80% of baseline</button>
          <button type="button" className="choice" onClick={() => applyScenario({ target: 0.01, budget: 300, maxLoad: 0.05, cooling: false, maintenance: false, conservative: false })}>Infeasible case</button>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <form className="panel space-y-4 p-4" onSubmit={(event) => event.preventDefault()}>
          <label className="block text-sm text-muted">Target 24h risk {formatPercent(target)}
            <div className="mt-2"><Slider label="Target risk" min={0.01} max={0.8} step={0.01} value={target} onValueChange={setTarget} /></div>
          </label>
          <label className="block text-sm text-muted">Budget {formatUsd(budget)}
            <input className="field mt-2" aria-label="Budget" type="number" min={0} step={100} value={budget} onChange={(event) => setBudget(Number(event.target.value))} />
          </label>
          <label className="block text-sm text-muted">Max load reduction {Math.round(maxLoad * 100)}%
            <div className="mt-2"><Slider label="Maximum load reduction" min={0} max={0.3} step={0.05} value={maxLoad} onValueChange={setMaxLoad} /></div>
          </label>
          <Check label="Allow cooling restoration" checked={allowCooling} onChange={setAllowCooling} />
          <Check label="Allow maintenance" checked={allowMaintenance} onChange={setAllowMaintenance} />
          <Check label="Use the 90th percentile risk" checked={conservative} onChange={setConservative} />
        </form>
        <div className="min-w-0 space-y-4">
          <div className={`panel p-4 ${result.feasible ? "" : "border-amber"}`} aria-live="polite">
            <p className="kicker">{result.feasible ? "Recommended plan" : "Infeasible target"}</p>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
              <h2 className="text-xl">{result.feasible ? planTitle(result.recommended!) : `Best in budget · ${planTitle(result.bestInBudget)}`}</h2>
              <Link className="rounded-md bg-amber px-3 py-1.5 text-sm font-medium text-ink" href={simulatorQuery(selected.id, focus, SHIFT.horizon)}>
                Open in simulator
              </Link>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Figure label="Baseline" value={formatPercent(result.baseline.meanRisk)} />
              <Figure label={result.feasible ? "Plan" : "Best in budget"} value={formatPercent(focus.meanRisk)} />
              <Figure label="Change" value={formatPoints(focus.meanRisk - result.baseline.meanRisk)} />
              <Figure label="p10–p90" value={`${formatPercent(focus.p10)}–${formatPercent(focus.p90)}`} />
            </dl>
            <div className="mt-3 grid gap-3 text-sm md:grid-cols-[auto_1fr]">
              <p className="mono text-lg text-amber">{formatUsd(focus.cost)}</p>
              <ul className="grid gap-1 text-muted sm:grid-cols-2">
                <li>Budget {formatUsd(budget)}</li>
                <li>Load cut ≤ {Math.round(maxLoad * 100)}%</li>
                <li>{allowCooling ? "Cooling allowed" : "Cooling off"}</li>
                <li>{allowMaintenance ? "Maintenance allowed" : delayed ? `Maintenance off · crew in ${SHIFT.delayHours}h` : "Maintenance off"}</li>
                <li>Target {formatPercent(target)}</li>
                <li>{conservative ? "Judged on p90" : "Judged on the mean"}</li>
              </ul>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <Cost label="Load" value={parts.load} />
              <Cost label="Cooling" value={parts.cooling} />
              <Cost label="Maintenance" value={parts.maintenance} />
              <Cost label="Total" value={parts.load + parts.cooling + parts.maintenance} />
            </dl>
            <p className="mt-3 text-sm leading-6 text-muted">{explanation}</p>
          </div>
          <div className="panel h-72 p-3">
            <p className="kicker">Planning credits against 24-hour structural risk (%)</p>
            <ResponsiveContainer width="100%" height="88%">
              <ScatterChart margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="#39473e" />
                <XAxis dataKey="cost" name="Cost" unit=" cr" {...chartAxis} />
                <YAxis dataKey="risk" name="Risk" unit="%" {...chartAxis} width={48} />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={chartTooltip} />
                <Legend />
                <Scatter name="Evaluated plans" data={cloud} fill="#a8cbbc" />
                <Scatter name={result.feasible ? "Recommended" : "Best in budget"} data={marked} fill="#ffc14d" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="panel overflow-x-auto p-4">
            <p className="kicker">Other feasible plans</p>
            {result.alternatives.length === 0 ? (
              <p className="mt-2 text-sm text-muted">{result.feasible ? "No other feasible plan on this grid." : "None. The in-budget result above is not a plan that meets the target."}</p>
            ) : (
              <table className="mt-2 w-full text-left text-sm">
                <thead className="text-xs uppercase text-muted"><tr><th className="py-2">Plan</th><th>Cost</th><th>Risk</th><th>Change</th><th /></tr></thead>
                <tbody>
                  {result.alternatives.map((candidate) => (
                    <tr key={`${candidate.loadScale}-${candidate.coolingDelta}-${candidate.maintenance}`} className="border-t border-line">
                      <td className="py-2">{planTitle(candidate)}</td>
                      <td className="mono">{formatUsd(candidate.cost)}</td>
                      <td className="mono">{formatPercent(candidate.meanRisk)}</td>
                      <td className="mono">{formatPoints(candidate.meanRisk - result.baseline.meanRisk)}</td>
                      <td className="py-2 text-right"><Link className="underline" href={simulatorQuery(selected.id, candidate, SHIFT.horizon)}>Simulate</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function samePlan(candidate: Candidate, focus: Candidate) {
  return candidate.loadScale === focus.loadScale && candidate.coolingDelta === focus.coolingDelta && candidate.maintenance === focus.maintenance;
}

function planTitle(candidate: { loadScale: number; coolingDelta: number; maintenance: boolean }) {
  const parts = [];
  if (candidate.loadScale < 0.999) parts.push(`load ${Math.round(candidate.loadScale * 100)}%`);
  if (candidate.coolingDelta > 0) parts.push(`cooling +${candidate.coolingDelta.toFixed(2)}`);
  if (candidate.maintenance) parts.push("maintenance");
  return parts.length ? parts.join(" · ") : "No intervention";
}

function numberParam(value: string | null) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="kicker">{label}</div>
      <div className="mono text-xl">{value}</div>
    </div>
  );
}

function Cost({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="kicker">{label}</div>
      <div className="mono">{formatUsd(value)}</div>
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      {label}
      <input type="checkbox" className="h-4 w-4 accent-amber" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
