"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartAxis, chartTooltip } from "@/components/ui/chart";
import { Slider } from "@/components/ui/slider";
import { comparePlans } from "@/lib/causal/simulate";
import { planCost, simulatorQuery } from "@/lib/causal/optimize";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { DEMO_UNIT_ID, evaluation, fleet, unitStatic } from "@/lib/fleet";
import { formatPercent, formatPoints, formatUsd } from "@/lib/format";
import { SHIFT } from "@/lib/shift";

type Lever = "load" | "cooling";

export function HomeView() {
  const unit = fleet.transformers.find((item) => item.id === DEMO_UNIT_ID) ?? fleet.transformers[0];
  const [lever, setLever] = useState<Lever>("load");
  const [reduction, setReduction] = useState<number>(SHIFT.loadCutPct);
  const [cooling, setCooling] = useState<number>(SHIFT.coolingDelta);
  const plan = useMemo(
    () => (lever === "load" ? { loadScale: 1 - reduction / 100 } : { coolingDelta: cooling }),
    [lever, reduction, cooling],
  );
  const result = useMemo(
    () =>
      comparePlans({
        initial: unit.state as TwinState,
        unit: unitStatic(unit),
        startHour: unit.hourIndex + 1,
        horizon: SHIFT.horizon,
        plan,
        seed: hashSeed(unit.id, 704),
        draws: 10,
      }),
    [plan, unit],
  );
  const chart = result.baselinePath.map((point, index) => ({
    hour: point.hour,
    baseline: point.winding,
    action: result.intervenedPath[index]?.winding,
  }));
  const cost = planCost(plan, SHIFT.horizon);
  const actionLabel = lever === "load" ? `Load −${reduction}%` : `Cooling +${cooling.toFixed(2)}`;
  const summary = evaluation.summary;

  return (
    <div>
      <header className="flex items-center justify-between gap-3 px-4 py-4 md:px-8">
        <Link href="/" className="text-sm tracking-[0.22em] text-cyan">GRIDTWIN</Link>
        <Link href={`/command?unit=${unit.id}`} className="rounded-md border border-line px-3 py-2 text-sm">Command</Link>
      </header>

      <section className="grid items-start gap-6 px-4 pb-10 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:px-8">
        <div>
          <p className="kicker">Synthetic fleet · {unit.id}</p>
          <h1 className="mt-3 max-w-xl text-4xl font-semibold leading-tight md:text-5xl">
            {unit.name} is hot. Maintenance is {SHIFT.delayHours} hours out.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-muted">
            Compare a sustained load cut with a one-shot cooling restoration on a {SHIFT.horizon}-hour horizon. Neither action waits for the crew. The numbers are structural simulations, not the predictive score.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link className="rounded-md bg-amber px-4 py-2 text-sm font-medium text-ink" href={simulatorQuery(unit.id, { loadScale: 1 - reduction / 100, coolingDelta: lever === "cooling" ? cooling : 0, maintenance: false }, SHIFT.horizon)}>
              Compare in the simulator
            </Link>
            <Link className="rounded-md border border-line px-4 py-2 text-sm" href={`/optimize?unit=${unit.id}&target=${SHIFT.targetRisk}&budget=${SHIFT.budget}&maxload=${SHIFT.maxLoadReduction}&cooling=1&maint=0`}>
              Find a plan within {formatUsd(SHIFT.budget)}
            </Link>
          </div>
          <dl className="mt-8 grid max-w-md grid-cols-3 gap-3 border-t border-line pt-4">
            <Stat label="Predictive PR-AUC" value={summary.bestPrAuc.toFixed(2)} />
            <Stat label="Discovery F1" value={summary.discoveryF1.toFixed(2)} />
            <Stat label="Band coverage" value={formatPercent(summary.uncertaintyCoverage, 0)} />
          </dl>
        </div>

        <div className="panel p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="kicker">{SHIFT.horizon}-hour horizon · synthetic</p>
              <h2 className="mt-1 text-xl">{unit.name} · {unit.kv} kV · {unit.substation}</h2>
            </div>
            <p className="text-sm text-muted">Maintenance excluded · {formatUsd(cost)}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Intervention">
            <button type="button" className="choice" aria-pressed={lever === "load"} onClick={() => setLever("load")}>Load cut</button>
            <button type="button" className="choice" aria-pressed={lever === "cooling"} onClick={() => setLever("cooling")}>Cooling change</button>
          </div>
          <label className="mt-4 block text-sm text-muted">
            {lever === "load" ? `Sustained load reduction ${reduction}%` : `Cooling restoration ${cooling.toFixed(2)}`}
            <div className="mt-2">
              {lever === "load" ? (
                <Slider label="Load reduction" min={0} max={30} step={1} value={reduction} onValueChange={setReduction} />
              ) : (
                <Slider label="Cooling restoration" min={0} max={0.2} step={0.01} value={cooling} onValueChange={setCooling} />
              )}
            </div>
          </label>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Figure label="Baseline" value={formatPercent(result.baselineRisk)} />
            <Figure label={actionLabel} value={formatPercent(result.intervenedRisk)} />
            <Figure label="Change" value={formatPoints(result.intervenedRisk - result.baselineRisk)} />
            <Figure label="p10–p90" value={`${formatPercent(result.p10)}–${formatPercent(result.p90)}`} />
          </dl>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#39473e" />
                <XAxis dataKey="hour" {...chartAxis} label={{ value: "Hour", position: "insideBottom", offset: -2, fill: "#adbbb1", fontSize: 11 }} height={36} />
                <YAxis {...chartAxis} unit="°" width={46} label={{ value: "Winding °C", angle: -90, position: "insideLeft", fill: "#adbbb1", fontSize: 11 }} />
                <Tooltip contentStyle={chartTooltip} />
                <Legend />
                <Line dataKey="baseline" name="Baseline" stroke="#adbbb1" dot={false} strokeDasharray="4 4" />
                <Line dataKey="action" name={actionLabel} stroke="#ffc14d" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
      <footer className="px-4 pb-8 text-sm text-muted md:px-8">
        Synthetic research prototype. Study metrics are from the committed evaluation artifact, seed {evaluation.seed}.
      </footer>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="kicker">{label}</dt>
      <dd className="mono mt-1 text-xl">{value}</dd>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-line px-2 py-2">
      <dt className="kicker">{label}</dt>
      <dd className="mono mt-1 text-lg">{value}</dd>
    </div>
  );
}
