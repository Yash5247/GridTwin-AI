"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFleet } from "@/components/shell/fleet-context";
import { Slider } from "@/components/ui/slider";
import { explainSimulation } from "@/lib/causal/explain";
import { comparePlans, type Plan } from "@/lib/causal/simulate";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { unitStatic } from "@/lib/fleet";
import { formatPercent } from "@/lib/format";

export default function SimulatePage() {
  const { selected } = useFleet();
  const [reduction, setReduction] = useState(15);
  const [cooling, setCooling] = useState(0);
  const [maintenance, setMaintenance] = useState(false);
  const [clampVoltage, setClampVoltage] = useState(false);
  const [horizon, setHorizon] = useState(24);
  const plan = useMemo<Plan>(
    () => ({
      loadScale: 1 - reduction / 100,
      coolingDelta: cooling,
      maintenance,
      voltageSetpoint: clampVoltage ? 0.4 : undefined,
    }),
    [reduction, cooling, maintenance, clampVoltage],
  );
  const result = useMemo(
    () =>
      comparePlans({
        initial: selected.state as TwinState,
        unit: unitStatic(selected),
        startHour: selected.hourIndex + 1,
        horizon,
        seed: hashSeed(selected.id, 704),
        draws: 10,
        plan,
      }),
    [selected, horizon, plan],
  );
  const voltageOnly = useMemo(
    () =>
      comparePlans({
        initial: selected.state as TwinState,
        unit: unitStatic(selected),
        startHour: selected.hourIndex + 1,
        horizon,
        seed: hashSeed(selected.id, 704),
        draws: 10,
        plan: { voltageSetpoint: 0.4 },
      }),
    [selected, horizon],
  );
  const loadOnly = useMemo(
    () =>
      comparePlans({
        initial: selected.state as TwinState,
        unit: unitStatic(selected),
        startHour: selected.hourIndex + 1,
        horizon,
        seed: hashSeed(selected.id, 704),
        draws: 10,
        plan: { loadScale: 0.85 },
      }),
    [selected, horizon],
  );
  const chart = result.baselinePath.map((point, index) => ({
    hour: point.hour,
    baseline: point.winding,
    intervened: result.intervenedPath[index]?.winding,
    low: result.bands[index]?.windingLow,
    high: result.bands[index]?.windingHigh,
  }));
  const explanation = explainSimulation({
    name: selected.name,
    planLabel: describe(plan),
    result,
    spurious: clampVoltage && reduction === 0 && cooling === 0 && !maintenance,
  });

  return (
    <div>
      <p className="kicker">What-if simulator</p>
      <h1 className="mt-2 text-3xl md:text-4xl">Edit a mechanism. Watch the path move.</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
        Load reduction is applied every hour. Cooling restoration and maintenance are one-shot at the first hour and then persist through the dynamics. The risk numbers average {10} shared-noise futures. The chart’s two lines are one of those futures, so the baseline and the intervention experience the same shocks.
      </p>
      <div className="mt-5 grid gap-4 lg:grid-cols-[320px_1fr]">
        <form className="panel space-y-5 p-5" onSubmit={(event) => event.preventDefault()}>
          <Field label={`Load reduction ${reduction}%`}>
            <Slider label="Load reduction" min={0} max={30} step={1} value={reduction} onValueChange={setReduction} />
          </Field>
          <Field label={`Cooling restoration ${cooling.toFixed(2)}`}>
            <Slider label="Cooling restoration" min={0} max={0.2} step={0.01} value={cooling} onValueChange={setCooling} />
          </Field>
          <Toggle checked={maintenance} onChange={setMaintenance} label="Perform maintenance at hour 1" />
          <Toggle checked={clampVoltage} onChange={setClampVoltage} label="Clamp voltage fluctuation (no structural path)" />
          <label className="block text-sm text-muted">
            Horizon
            <select className="mt-2 w-full rounded-xl border border-white/10 bg-ink px-3 py-2 text-white" value={horizon} onChange={(event) => setHorizon(Number(event.target.value))}>
              {[12, 24, 48, 72].map((item) => <option key={item} value={item}>{item} hours</option>)}
            </select>
          </label>
          <button type="button" className="text-sm text-cyan" onClick={() => { setReduction(0); setCooling(0); setMaintenance(false); setClampVoltage(false); }}>
            Reset to baseline
          </button>
        </form>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card label="Baseline" value={formatPercent(result.baselineRisk)} />
            <Card label="Intervention" value={formatPercent(result.intervenedRisk)} />
            <Card label="Reduction" value={formatPercent(result.riskReduction)} />
          </div>
          <div className="panel h-80 p-4">
            <p className="kicker">Winding temperature, shared shocks</p>
            <ResponsiveContainer width="100%" height="88%">
              <LineChart data={chart}>
                <CartesianGrid stroke="rgba(168,196,230,0.08)" />
                <XAxis dataKey="hour" stroke="#9aafc6" fontSize={11} />
                <YAxis stroke="#9aafc6" fontSize={11} />
                <Tooltip contentStyle={{ background: "#0c121c", border: "1px solid rgba(168,196,230,0.2)" }} />
                <Line dataKey="baseline" name="Baseline" stroke="#9aafc6" dot={false} />
                <Line dataKey="intervened" name="Intervention" stroke="#39d6ff" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="panel p-4 text-sm leading-6">
              <p className="kicker">Downstream change on the displayed path</p>
              <ul className="mt-3 space-y-1 text-muted">
                {Object.entries(result.deltas).map(([key, value]) => (
                  <li key={key} className="flex justify-between"><span className="capitalize">{key}</span><span className="mono text-white">{value.toFixed(2)}</span></li>
                ))}
              </ul>
            </div>
            <div className="panel p-4 text-sm leading-6 text-muted">
              <p className="kicker">The trap, computed on this unit</p>
              <p className="mt-3">Clamp voltage only: {formatPercent(voltageOnly.riskReduction)} risk reduction. Cut load 15% only: {formatPercent(loadOnly.riskReduction)} risk reduction. Same horizon, same shocks.</p>
              <p className="mt-3">Intervened horizon band {formatPercent(result.p10)}–{formatPercent(result.p90)}.</p>
            </div>
          </div>
          <p className="text-sm leading-6 text-muted" aria-live="polite">{explanation}</p>
        </div>
      </div>
    </div>
  );
}

function describe(plan: Plan) {
  const parts = [];
  if ((plan.loadScale ?? 1) < 0.999) parts.push(`reducing load to ${Math.round((plan.loadScale ?? 1) * 100)}%`);
  if (plan.coolingDelta) parts.push(`restoring cooling by ${plan.coolingDelta.toFixed(2)}`);
  if (plan.maintenance) parts.push("performing maintenance");
  if (plan.voltageSetpoint != null) parts.push("clamping voltage fluctuation");
  return parts.length ? parts.join(", ") : "Leaving the mechanisms unchanged";
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm text-muted">{label}<div className="mt-3">{children}</div></label>;
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <input type="checkbox" className="h-4 w-4 accent-cyan" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return <div className="panel p-4"><div className="kicker">{label}</div><div className="mono mt-2 text-3xl">{value}</div></div>;
}
