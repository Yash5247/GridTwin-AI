"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFleet } from "@/components/shell/fleet-context";
import { chartAxis, chartTooltip } from "@/components/ui/chart";
import { comparePlans, type Plan } from "@/lib/causal/simulate";
import { optimize, optimizerQuery, simulatorQuery } from "@/lib/causal/optimize";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { unitStatic } from "@/lib/fleet";
import { formatCredits, formatPercent, formatPoints, formatTimestamp } from "@/lib/format";
import { scoreFailure } from "@/lib/prediction/score";
import { maintenanceDelayed, SHIFT } from "@/lib/shift";
import { VoltageContrast } from "@/components/demo/voltage-contrast";
import { IncidentPanel } from "@/components/demo/incident-panel";

const HORIZON = 6;

type Mode = "baseline" | "load" | "cooling";

export default function GuidedDemoPage() {
  const { selected } = useFleet();
  const latest = selected.history[selected.history.length - 1];
  const delayed = maintenanceDelayed(selected.id);
  const [mode, setMode] = useState<Mode>("baseline");
  const [revealed, setRevealed] = useState(false);
  const [trace, setTrace] = useState(0);
  const [decided, setDecided] = useState(false);
  const [why, setWhy] = useState(false);

  const plan = useMemo<Plan>(() => {
    if (mode === "load") return { loadScale: 1 - SHIFT.loadCutPct / 100 };
    if (mode === "cooling") return { coolingDelta: SHIFT.coolingDelta };
    return {};
  }, [mode]);

  const compared = useMemo(
    () =>
      comparePlans({
        initial: selected.state as TwinState,
        unit: unitStatic(selected),
        startHour: selected.hourIndex + 1,
        horizon: HORIZON,
        seed: hashSeed(selected.id, 704),
        draws: 10,
        plan,
      }),
    [selected, plan],
  );

  const searchBaseline = useMemo(
    () =>
      comparePlans({
        initial: selected.state as TwinState,
        unit: unitStatic(selected),
        startHour: selected.hourIndex + 1,
        horizon: HORIZON,
        seed: hashSeed(selected.id, 915),
        draws: 8,
        plan: {},
      }).baselineRisk,
    [selected],
  );
  const advice = useMemo(() => {
    if (!decided) return null;
    const target = Math.max(0.02, searchBaseline * 0.8);
    return {
      target,
      result: optimize(selected.state as TwinState, unitStatic(selected), selected.hourIndex + 1, {
        targetRisk: target,
        budget: SHIFT.budget,
        horizon: HORIZON,
        maxLoadReduction: SHIFT.maxLoadReduction,
        allowCooling: true,
        allowMaintenance: !delayed,
        conservative: false,
        draws: 8,
        seed: hashSeed(selected.id, 915),
      }),
    };
  }, [decided, searchBaseline, selected, delayed]);

  const focus = advice ? advice.result.recommended ?? advice.result.bestInBudget : null;
  const decisionPlan = useMemo<Plan | null>(() => {
    if (!focus) return null;
    return { loadScale: focus.loadScale, coolingDelta: focus.coolingDelta, maintenance: focus.maintenance };
  }, [focus]);
  const decisionSim = useMemo(() => {
    if (!decisionPlan) return null;
    return comparePlans({
      initial: selected.state as TwinState,
      unit: unitStatic(selected),
      startHour: selected.hourIndex + 1,
      horizon: HORIZON,
      seed: hashSeed(selected.id, 704),
      draws: 10,
      plan: decisionPlan,
    });
  }, [decisionPlan, selected]);

  const chart = compared.baselinePath.map((point, index) => ({
    hour: point.hour,
    baseline: point.winding,
    action: mode === "baseline" ? undefined : compared.intervenedPath[index]?.winding,
  }));
  const predictive = scoreFailure(selected.state as TwinState, selected.ageYears);
  const gap = advice && focus ? focus.meanRisk - advice.target : 0;

  function apply(next: Mode) {
    setMode(next);
    setRevealed(true);
    setTrace((value) => value + 1);
    setWhy(false);
  }

  return (
    <div className="mx-auto max-w-5xl">
      <p className="kicker">{selected.id === SHIFT.unitId ? `${selected.id} · Peak-demand demo` : `${selected.id} · ${selected.name}`}</p>
      <h1 className="mt-1 text-2xl md:text-3xl">Choose an intervention for an overheating transformer.</h1>

      <section className="panel mt-4 p-4" aria-labelledby="inspect-heading">
        <h2 id="inspect-heading" className="text-lg">Inspect</h2>
        <p className="mt-2 text-sm leading-6">
          Latest reading at {formatTimestamp(latest.timestamp)}: winding {selected.state.winding_temp_c.toFixed(1)}°C, load {selected.state.load_pct.toFixed(1)}%, cooling {selected.state.cooling_efficiency.toFixed(2)}. {delayed ? `Maintenance cannot arrive for ${SHIFT.delayHours} hours, so the search below does not use it.` : "Maintenance is available for this asset."}
        </p>
        <dl className="mt-3 grid gap-2 sm:grid-cols-3">
          <Reading label="Simulated baseline" value={formatPercent(compared.baselineRisk)} note={`${HORIZON}-hour structural risk if nothing changes`} />
          <Reading label="Predictive score" value={formatPercent(predictive)} note="Separate model, 24-hour failure window" />
          <Reading label="Last-hour structural" value={formatPercent(selected.state.failure_probability)} note="Risk equation at the latest hour" />
        </dl>
        <p className="mt-3 text-sm text-muted">The {HORIZON}-hour number is the modelled chance of at least one structural failure over that horizon. It is not the predictive score. This panel is the latest committed hour, not the incident cursor below.</p>
      </section>

      <IncidentPanel />
      <VoltageContrast initial={selected.state as TwinState} unit={unitStatic(selected)} startHour={selected.hourIndex + 1} unitId={selected.id} />

      <section className="mt-4" aria-labelledby="compare-heading">
        <h2 id="compare-heading" className="text-lg">Compare</h2>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Intervention presets">
          <button type="button" className="choice" aria-pressed={mode === "load"} onClick={() => apply("load")}>Reduce load</button>
          <button type="button" className="choice" aria-pressed={mode === "cooling"} onClick={() => apply("cooling")}>Improve cooling</button>
          <button type="button" className="choice" aria-pressed={mode === "baseline"} onClick={() => apply("baseline")}>Reset plan</button>
        </div>
        <p className="mt-2 text-sm text-muted">Inputs now: load scale {(plan.loadScale ?? 1).toFixed(2)}, cooling delta {(plan.coolingDelta ?? 0).toFixed(2)}, maintenance off.</p>
      </section>

      {revealed && (
        <section className={`panel rise-in mt-4 p-4 ${mode === "baseline" ? "" : "trace-once"}`} key={trace} aria-live="polite">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Reading label={`${HORIZON}h baseline`} value={formatPercent(compared.baselineRisk)} />
            <Reading label={mode === "baseline" ? "No intervention" : "Intervention"} value={formatPercent(compared.intervenedRisk)} />
            <Reading label="Risk change" value={formatPoints(compared.intervenedRisk - compared.baselineRisk)} />
            <Reading label="Winding change" value={`${compared.deltas.winding.toFixed(1)}°C`} note="Shared-noise path" />
          </div>
          <p className="mt-2 text-sm text-muted">Both lines use the same {HORIZON}-hour horizon and the same shocks. Baseline is dashed. The intervention trace is amber. Band {formatPercent(compared.p10)}–{formatPercent(compared.p90)}.</p>
          <div className="mt-3 h-56 md:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#39473e" />
                <XAxis dataKey="hour" {...chartAxis} unit="h" />
                <YAxis {...chartAxis} unit="°" width={48} />
                <Tooltip contentStyle={chartTooltip} />
                <Legend />
                <Line dataKey="baseline" name="Baseline °C" stroke="#adbbb1" dot={false} strokeDasharray="4 4" isAnimationActive={false} />
                {mode !== "baseline" && <Line dataKey="action" name="Intervention °C" stroke="#ffc14d" dot={false} strokeWidth={2} isAnimationActive={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-sm">
            <Link className="underline" href={simulatorQuery(selected.id, { loadScale: plan.loadScale ?? 1, coolingDelta: plan.coolingDelta ?? 0, maintenance: false }, HORIZON)}>
              Compare in simulator
            </Link>
          </p>
        </section>
      )}

      <section className="mt-4" aria-labelledby="decide-heading">
        <h2 id="decide-heading" className="text-lg">Decide on the latest hour</h2>
        <button type="button" className="choice mt-2" onClick={() => { setDecided(true); setWhy(false); }}>
          Find a plan within budget
        </button>
        <p className="mt-2 text-sm text-muted">
          Search horizon {HORIZON} hours. Budget {formatCredits(SHIFT.budget)}. Load cut at most {Math.round(SHIFT.maxLoadReduction * 100)}%. Cooling allowed. {delayed ? "Maintenance excluded." : "Maintenance allowed."} Target is 80% of this asset’s own {HORIZON}-hour baseline, and never below 2%.
        </p>
        {advice && focus && (
          <div className="panel rise-in mt-3 p-4">
            <p className="kicker">{advice.result.feasible ? "Recommended plan" : "Target missed"}</p>
            <h3 className="mt-1 text-xl">{advice.result.feasible ? planTitle(focus) : `Best in budget · ${planTitle(focus)}`}</h3>
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Reading label="Cost" value={formatCredits(focus.cost)} note="Planning credits" />
              <Reading label={`${HORIZON}h outcome`} value={formatPercent(focus.meanRisk)} />
              <Reading label="Change" value={formatPoints(focus.meanRisk - advice.result.baseline.meanRisk)} />
              <Reading label={advice.result.feasible ? "Within target" : "Remaining gap"} value={advice.result.feasible ? formatPercent(advice.target) : formatPoints(gap)} />
            </dl>
            <p className="mt-3 text-sm leading-6 text-muted">{advice.result.reason}</p>
            {decisionSim && (
              <p className="mt-2 text-sm">On the shared path, winding temperature changes by {decisionSim.deltas.winding.toFixed(1)}°C.</p>
            )}
            <p className="mt-3 text-sm">
              <Link className="underline" href={simulatorQuery(selected.id, focus, HORIZON)}>Compare this plan in the simulator</Link>
              <span className="text-muted"> · same {HORIZON}-hour inputs. </span>
              <Link className="underline" href={optimizerQuery(selected.id, { target: SHIFT.targetRisk, budget: SHIFT.budget, maxLoad: SHIFT.maxLoadReduction, cooling: true, maintenance: !delayed })}>Open the 24-hour optimizer</Link>
              <span className="text-muted"> · a separate horizon, so its risk figure will differ.</span>
            </p>
          </div>
        )}
      </section>

      <section className="mt-4 pb-6" aria-labelledby="explain-heading">
        <h2 id="explain-heading" className="text-lg">Explain</h2>
        <button type="button" className="choice mt-2" aria-pressed={why} onClick={() => setWhy((value) => !value)} disabled={!revealed && !advice}>
          Why this result?
        </button>
        {why && (
          <div className="panel rise-in mt-3 p-4 text-sm leading-6">
            <p>
              {decided && advice && focus && decisionSim
                ? `Budget search: mean ${HORIZON}-hour risk ${formatPoints(focus.meanRisk - advice.result.baseline.meanRisk)}, band ${formatPercent(focus.p10)}–${formatPercent(focus.p90)}. That search uses 8 shared paths and seed 915. On the seed-704 path, winding temperature changes by ${decisionSim.deltas.winding.toFixed(1)}°C.`
                : chain(mode, compared.deltas.winding, compared.intervenedRisk - compared.baselineRisk)}
            </p>
            <p className="mt-2 text-muted">
              {decided
                ? `Evidence for the costed plan: structural search, seed 915, 8 paths, ${HORIZON}-hour horizon. The temperature sentence is a separate 10-path roll with seed 704.`
                : `Evidence for this comparison: structural simulation, seed 704, 10 shared-noise paths, ${HORIZON}-hour horizon. Uncertainty ${formatPercent(compared.p10)}–${formatPercent(compared.p90)}.`}
              {" "}This is not the predictive score and not the fleet causal estimate.
            </p>
            <p className="mt-2">
              <Link className="underline" href={`/causal?unit=${selected.id}`}>Open the causal lab</Link>
              <span className="text-muted"> to inspect voltage fluctuation, a signal that can move with failure and still has no modelled intervention effect.</span>
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function chain(mode: Mode, winding: number, riskDelta: number) {
  if (mode === "load") {
    return `Lower load scale (0.85) → winding temperature ${winding.toFixed(1)}°C on the shared path → ${HORIZON}-hour structural risk ${formatPoints(riskDelta)}.`;
  }
  if (mode === "cooling") {
    return `Cooling delta +0.10 at hour 1 → winding temperature ${winding.toFixed(1)}°C on the shared path → ${HORIZON}-hour structural risk ${formatPoints(riskDelta)}.`;
  }
  return "Reset plan leaves the structural inputs unchanged, so the intervention trace matches the baseline and the risk change is zero.";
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
    <div>
      <div className="kicker">{label}</div>
      <div className="mono text-xl">{value}</div>
      {note && <div className="mt-1 text-xs text-muted">{note}</div>}
    </div>
  );
}
