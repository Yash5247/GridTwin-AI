"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFleet } from "@/components/shell/fleet-context";
import { chartAxis, chartTooltip } from "@/components/ui/chart";
import { Slider } from "@/components/ui/slider";
import { explainSimulation } from "@/lib/causal/explain";
import { planCost } from "@/lib/causal/optimize";
import { comparePlans, type PathPoint, type Plan } from "@/lib/causal/simulate";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { unitStatic } from "@/lib/fleet";
import { formatPercent, formatPoints, formatUsd } from "@/lib/format";
import { maintenanceDelayed, SHIFT } from "@/lib/shift";

type Metric = "winding" | "load" | "oil" | "moisture" | "insulation" | "cooling" | "risk" | "voltage";

const metrics: { id: Metric; label: string; unit: string }[] = [
  { id: "winding", label: "Winding temperature", unit: "°C" },
  { id: "oil", label: "Oil temperature", unit: "°C" },
  { id: "load", label: "Load", unit: "%" },
  { id: "moisture", label: "Moisture", unit: "ppm" },
  { id: "insulation", label: "Insulation health", unit: "" },
  { id: "cooling", label: "Cooling efficiency", unit: "" },
  { id: "risk", label: "Hourly structural risk", unit: "%" },
  { id: "voltage", label: "Voltage fluctuation", unit: "" },
];

export default function SimulatePage() {
  const { selected } = useFleet();
  const params = useSearchParams();
  const queryKey = params.toString();
  const [reduction, setReduction] = useState<number>(SHIFT.loadCutPct);
  const [cooling, setCooling] = useState(0);
  const [maintenance, setMaintenance] = useState(false);
  const [clampVoltage, setClampVoltage] = useState(false);
  const [horizon, setHorizon] = useState<number>(SHIFT.horizon);
  const [metric, setMetric] = useState<Metric>("winding");
  const delayed = maintenanceDelayed(selected.id);
  const appliedQuery = useRef("");

  useEffect(() => {
    const current = new URLSearchParams(queryKey);
    current.delete("unit");
    const key = current.toString();
    if (key === appliedQuery.current) return;
    appliedQuery.current = key;
    const load = numberParam(current.get("load"));
    const coolingValue = numberParam(current.get("cooling"));
    const hours = numberParam(current.get("horizon"));
    if (load != null) setReduction(clamp(load, 0, 30));
    if (coolingValue != null) setCooling(clamp(coolingValue, 0, 0.2));
    if (current.get("maint") === "1" || current.get("maint") === "0") setMaintenance(current.get("maint") === "1");
    if (current.get("voltage") === "1" || current.get("voltage") === "0") setClampVoltage(current.get("voltage") === "1");
    if (hours != null && [6, 12, 24, 48, 72].includes(hours)) setHorizon(hours);
  }, [queryKey]);

  const plan = useMemo<Plan>(
    () => ({
      loadScale: 1 - reduction / 100,
      coolingDelta: cooling,
      maintenance,
      voltageSetpoint: clampVoltage ? 0.4 : undefined,
    }),
    [reduction, cooling, maintenance, clampVoltage],
  );
  const base = useMemo(
    () => ({
      initial: selected.state as TwinState,
      unit: unitStatic(selected),
      startHour: selected.hourIndex + 1,
      seed: hashSeed(selected.id, 704),
      draws: 10,
      horizon,
    }),
    [selected, horizon],
  );
  const result = useMemo(() => comparePlans({ ...base, plan }), [base, plan]);
  const loadRef = useMemo(() => comparePlans({ ...base, plan: { loadScale: 1 - SHIFT.loadCutPct / 100 } }), [base]);
  const coolRef = useMemo(() => comparePlans({ ...base, plan: { coolingDelta: SHIFT.coolingDelta } }), [base]);
  const voltageOnly = useMemo(() => comparePlans({ ...base, plan: { voltageSetpoint: 0.4 } }), [base]);
  const loadActive = reduction === SHIFT.loadCutPct && cooling === 0 && !maintenance && !clampVoltage;
  const coolActive = reduction === 0 && Math.abs(cooling - SHIFT.coolingDelta) < 0.001 && !maintenance && !clampVoltage;
  const custom = !loadActive && !coolActive;
  const meta = metrics.find((item) => item.id === metric) ?? metrics[0];
  const chart = result.baselinePath.map((point, index) => ({
    hour: point.hour,
    baseline: reading(point, metric),
    load: reading(loadRef.intervenedPath[index], metric),
    cooling: reading(coolRef.intervenedPath[index], metric),
    proposal: custom ? reading(result.intervenedPath[index], metric) : undefined,
    low: metric === "winding" ? result.bands[index]?.windingLow : metric === "risk" ? (result.bands[index]?.riskLow ?? 0) * 100 : undefined,
  }));
  const explanation = explainSimulation({
    name: selected.name,
    planLabel: describe(plan),
    result,
    spurious: clampVoltage && reduction === 0 && cooling === 0 && !maintenance,
  });
  const cost = planCost(plan, horizon);

  function applyPreset(next: { reduction: number; cooling: number; maintenance: boolean; voltage: boolean }) {
    setReduction(next.reduction);
    setCooling(next.cooling);
    setMaintenance(next.maintenance);
    setClampVoltage(next.voltage);
  }

  function reset() {
    applyPreset({ reduction: 0, cooling: 0, maintenance: false, voltage: false });
    setHorizon(SHIFT.horizon);
    setMetric("winding");
  }

  function downloadBrief() {
    const payload = {
      unit: selected.id,
      name: selected.name,
      horizon,
      plan,
      cost,
      baselineRisk: result.baselineRisk,
      intervenedRisk: result.intervenedRisk,
      change: result.intervenedRisk - result.baselineRisk,
      p10: result.p10,
      p90: result.p90,
      deltas: result.deltas,
      synthetic: true,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${selected.id}-scenario.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="kicker">Simulator · {horizon}h horizon · synthetic</p>
          <h1 className="mt-1 text-2xl md:text-3xl">{selected.name}</h1>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Scenario presets">
          <button type="button" className="choice" onClick={reset}>Reset</button>
          <button type="button" className="choice" aria-pressed={loadActive} onClick={() => applyPreset({ reduction: SHIFT.loadCutPct, cooling: 0, maintenance: false, voltage: false })}>Load −{SHIFT.loadCutPct}%</button>
          <button type="button" className="choice" aria-pressed={coolActive} onClick={() => applyPreset({ reduction: 0, cooling: SHIFT.coolingDelta, maintenance: false, voltage: false })}>Cooling +{SHIFT.coolingDelta.toFixed(2)}</button>
          <button type="button" className="choice" aria-pressed={clampVoltage && reduction === 0 && cooling === 0 && !maintenance} onClick={() => applyPreset({ reduction: 0, cooling: 0, maintenance: false, voltage: true })}>Voltage trap</button>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <form className="panel space-y-4 p-4" onSubmit={(event) => event.preventDefault()}>
          <Field label={`Load reduction ${reduction}%`}>
            <Slider label="Load reduction" min={0} max={30} step={1} value={reduction} onValueChange={setReduction} />
          </Field>
          <Field label={`Cooling restoration ${cooling.toFixed(2)}`}>
            <Slider label="Cooling restoration" min={0} max={0.2} step={0.01} value={cooling} onValueChange={setCooling} />
          </Field>
          <Toggle checked={maintenance} onChange={setMaintenance} label="Maintenance at hour 1" />
          <Toggle checked={clampVoltage} onChange={setClampVoltage} label="Clamp voltage fluctuation" />
          <label className="block text-sm text-muted">
            Horizon
            <select className="field mt-2" aria-label="Horizon" value={horizon} onChange={(event) => setHorizon(Number(event.target.value))}>
              {[6, 12, 24, 48, 72].map((item) => <option key={item} value={item}>{item} hours</option>)}
            </select>
          </label>
          <button type="button" className="text-sm underline" onClick={downloadBrief}>Download scenario</button>
        </form>
        <div className="min-w-0 space-y-4">
          <div className="panel p-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Figure label="Baseline" value={formatPercent(result.baselineRisk)} />
              <Figure label="Proposed" value={formatPercent(result.intervenedRisk)} />
              <Figure label="Change" value={formatPoints(result.intervenedRisk - result.baselineRisk)} />
              <Figure label="p10–p90" value={`${formatPercent(result.p10)}–${formatPercent(result.p90)}`} />
            </div>
            <div className="mt-3 grid gap-3 text-sm md:grid-cols-[auto_1fr]">
              <p className="mono text-lg text-amber">{formatUsd(cost)}</p>
              <ul className="grid gap-1 text-muted sm:grid-cols-2">
                <li>Load {reduction === 0 ? "unchanged" : `−${reduction}% every hour`}</li>
                <li>Cooling {cooling === 0 ? "unchanged" : `+${cooling.toFixed(2)} at hour 1`}</li>
                <li>{maintenance ? "Maintenance at hour 1" : delayed ? `Maintenance off · crew in ${SHIFT.delayHours}h` : "Maintenance off"}</li>
                <li>{clampVoltage ? "Voltage clamped · no structural path" : "Voltage follows the model"}</li>
              </ul>
            </div>
            <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              <p>Load −{SHIFT.loadCutPct}% alone: {formatPoints(loadRef.intervenedRisk - loadRef.baselineRisk)} · {formatUsd(planCost({ loadScale: 1 - SHIFT.loadCutPct / 100 }, horizon))}</p>
              <p>Cooling +{SHIFT.coolingDelta.toFixed(2)} alone: {formatPoints(coolRef.intervenedRisk - coolRef.baselineRisk)} · {formatUsd(planCost({ coolingDelta: SHIFT.coolingDelta }, horizon))}</p>
            </div>
          </div>
          <div className="panel h-80 p-3 md:h-96">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="kicker">{meta.label}{meta.unit ? ` (${meta.unit})` : ""} · shared shocks</p>
              <div className="flex max-w-full flex-wrap gap-1" role="group" aria-label="Chart series">
                {metrics.map((item) => (
                  <button key={item.id} type="button" className="choice" aria-pressed={metric === item.id} onClick={() => setMetric(item.id)}>{item.label}</button>
                ))}
              </div>
            </div>
            <ResponsiveContainer width="100%" height="82%">
              <LineChart data={chart} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="#39473e" />
                <XAxis dataKey="hour" {...chartAxis} label={{ value: "Hour", position: "insideBottom", offset: -2, fill: "#adbbb1", fontSize: 11 }} height={32} />
                <YAxis {...chartAxis} width={48} unit={meta.unit === "°C" ? "°" : meta.unit === "%" ? "%" : undefined} />
                <Tooltip contentStyle={chartTooltip} />
                <Legend />
                {(metric === "winding" || metric === "risk") && <Line dataKey="low" name="p10" stroke="#6d7f74" dot={false} strokeDasharray="2 3" legendType="none" />}
                <Line dataKey="baseline" name="Baseline" stroke="#adbbb1" dot={false} strokeDasharray="4 4" />
                <Line dataKey="load" name={`Load −${SHIFT.loadCutPct}%`} stroke={loadActive ? "#ffc14d" : "#a8cbbc"} dot={false} strokeWidth={loadActive ? 2 : 1} />
                <Line dataKey="cooling" name={`Cooling +${SHIFT.coolingDelta.toFixed(2)}`} stroke={coolActive ? "#ffc14d" : "#7ea2c4"} dot={false} strokeWidth={coolActive ? 2 : 1} />
                {custom && <Line dataKey="proposal" name="Proposed action" stroke="#ffc14d" dot={false} strokeWidth={2} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="panel p-4 text-sm">
              <p className="kicker">Change on the shared path</p>
              <ul className="mt-2">
                {Object.entries(result.deltas).map(([key, value]) => (
                  <li key={key} className="flex justify-between border-b border-line py-1">
                    <span className="capitalize text-muted">{key}</span>
                    <span className="mono">{value.toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="panel p-4 text-sm leading-6 text-muted">
              <p className="kicker">Voltage check</p>
              <p className="mt-2">Clamp voltage only: {formatPoints(voltageOnly.intervenedRisk - voltageOnly.baselineRisk)}. Load −15% only: {formatPoints(loadRef.intervenedRisk - loadRef.baselineRisk)}. Same horizon and shocks.</p>
              <p className="mt-2">Winding and hourly risk can show a p10 band. Other series are the single shared path.</p>
            </div>
          </div>
          <p className="text-sm leading-6 text-muted" aria-live="polite">{explanation}</p>
        </div>
      </div>
    </div>
  );
}

function reading(point: PathPoint | undefined, metric: Metric) {
  if (!point) return undefined;
  return metric === "risk" ? point.risk * 100 : point[metric];
}

function numberParam(value: string | null) {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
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
  return <label className="block text-sm text-muted">{label}<div className="mt-2">{children}</div></label>;
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <input type="checkbox" className="h-4 w-4 accent-amber" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="kicker">{label}</div>
      <div className="mono text-xl">{value}</div>
    </div>
  );
}
