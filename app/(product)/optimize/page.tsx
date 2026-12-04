"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ResponsiveContainer } from "recharts";
import { useFleet } from "@/components/shell/fleet-context";
import { Slider } from "@/components/ui/slider";
import { explainRecommendation } from "@/lib/causal/explain";
import { optimize } from "@/lib/causal/optimize";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { unitStatic } from "@/lib/fleet";
import { formatPercent, formatUsd } from "@/lib/format";

export default function OptimizePage() {
  const { selected } = useFleet();
  const [target, setTarget] = useState(0.08);
  const [budget, setBudget] = useState(8000);
  const [maxLoad, setMaxLoad] = useState(0.3);
  const [allowCooling, setAllowCooling] = useState(true);
  const [allowMaintenance, setAllowMaintenance] = useState(true);
  const [conservative, setConservative] = useState(false);
  const result = useMemo(
    () =>
      optimize(selected.state as TwinState, unitStatic(selected), selected.hourIndex + 1, {
        targetRisk: target,
        budget,
        horizon: 24,
        maxLoadReduction: maxLoad,
        allowCooling,
        allowMaintenance,
        conservative,
        draws: 8,
        seed: hashSeed(selected.id, 915),
      }),
    [selected, target, budget, maxLoad, allowCooling, allowMaintenance, conservative],
  );
  const points = result.candidates.map((candidate) => ({
    cost: Math.round(candidate.cost),
    risk: Number((candidate.meanRisk * 100).toFixed(2)),
    chosen: result.recommended === candidate ? 1 : 0,
  }));
  const explanation = explainRecommendation(selected.name, result);

  return (
    <div>
      <p className="kicker">Minimum intervention</p>
      <h1 className="mt-2 text-3xl md:text-4xl">The smallest plan that meets the constraint.</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
        The search is an exhaustive 5% grid over load reduction, cooling restoration, and a one-shot maintenance action. Every candidate for {selected.name} shares the same eight shock paths. Cost is a planning assumption from the specification, not a tariff.
      </p>
      <div className="mt-5 grid gap-4 lg:grid-cols-[320px_1fr]">
        <form className="panel space-y-5 p-5" onSubmit={(event) => event.preventDefault()}>
          <label className="block text-sm text-muted">Target 24h risk {formatPercent(target)}
            <div className="mt-3"><Slider label="Target risk" min={0.01} max={0.5} step={0.01} value={target} onValueChange={setTarget} /></div>
          </label>
          <label className="block text-sm text-muted">Budget {formatUsd(budget)}
            <input className="mt-2 w-full rounded-xl border border-white/10 bg-ink px-3 py-2 text-white" type="number" min={0} step={100} value={budget} onChange={(event) => setBudget(Number(event.target.value))} />
          </label>
          <label className="block text-sm text-muted">Max load reduction {Math.round(maxLoad * 100)}%
            <div className="mt-3"><Slider label="Maximum load reduction" min={0} max={0.3} step={0.05} value={maxLoad} onValueChange={setMaxLoad} /></div>
          </label>
          <Check label="Allow cooling restoration" checked={allowCooling} onChange={setAllowCooling} />
          <Check label="Allow maintenance" checked={allowMaintenance} onChange={setAllowMaintenance} />
          <Check label="Plan against the 90th percentile risk" checked={conservative} onChange={setConservative} />
        </form>
        <div className="space-y-4">
          <div className={`panel p-5 ${result.feasible ? "" : "border-amber/40"}`}>
            <p className="kicker">{result.feasible ? "Recommended plan" : "Infeasible"}</p>
            {result.recommended ? (
              <div className="mt-3">
                <h2 className="text-2xl">{planTitle(result.recommended)}</h2>
                <p className="mono mt-2 text-lg">{formatUsd(result.recommended.cost)} · risk {formatPercent(result.recommended.meanRisk)} · band {formatPercent(result.recommended.p10)}–{formatPercent(result.recommended.p90)}</p>
              </div>
            ) : (
              <h2 className="mt-3 text-2xl">No feasible combination.</h2>
            )}
            <p className="mt-3 text-sm leading-6 text-muted" aria-live="polite">{explanation}</p>
            {!result.feasible && (
              <p className="mt-3 text-sm text-amber">
                Inside the budget, the lowest-risk grid point is {planTitle(result.bestInBudget)} at {formatUsd(result.bestInBudget.cost)}, reaching {formatPercent(result.bestInBudget.meanRisk)}.
              </p>
            )}
          </div>
          <div className="panel h-72 p-4">
            <p className="kicker">Every evaluated plan</p>
            <ResponsiveContainer width="100%" height="88%">
              <ScatterChart>
                <CartesianGrid stroke="rgba(168,196,230,0.08)" />
                <XAxis dataKey="cost" name="Cost" unit="$" stroke="#9aafc6" fontSize={11} />
                <YAxis dataKey="risk" name="Risk" unit="%" stroke="#9aafc6" fontSize={11} />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ background: "#0c121c", border: "1px solid rgba(168,196,230,0.2)" }} />
                <Scatter data={points} fill="#39d6ff" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="panel overflow-x-auto p-4">
            <p className="kicker">Alternatives inside the constraints</p>
            {result.alternatives.length === 0 ? <p className="mt-3 text-sm text-muted">No other feasible plan on this grid.</p> : (
              <table className="mt-3 w-full text-left text-sm">
                <thead className="text-xs uppercase text-muted"><tr><th className="py-2">Plan</th><th>Cost</th><th>Risk</th><th>Reduction</th></tr></thead>
                <tbody>
                  {result.alternatives.map((candidate) => (
                    <tr key={`${candidate.loadScale}-${candidate.coolingDelta}-${candidate.maintenance}`} className="border-t border-white/10">
                      <td className="py-2">{planTitle(candidate)}</td>
                      <td className="mono">{formatUsd(candidate.cost)}</td>
                      <td className="mono">{formatPercent(candidate.meanRisk)}</td>
                      <td className="mono">{formatPercent(candidate.riskReduction)}</td>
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

function planTitle(candidate: { loadScale: number; coolingDelta: number; maintenance: boolean }) {
  const parts = [];
  if (candidate.loadScale < 0.999) parts.push(`load ${Math.round(candidate.loadScale * 100)}%`);
  if (candidate.coolingDelta > 0) parts.push(`cooling +${candidate.coolingDelta.toFixed(2)}`);
  if (candidate.maintenance) parts.push("maintenance");
  return parts.length ? parts.join(" · ") : "No intervention";
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      {label}
      <input type="checkbox" className="h-4 w-4 accent-cyan" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
