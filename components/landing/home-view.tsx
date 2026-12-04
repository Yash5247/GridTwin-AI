"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { DEMO_UNIT_ID, evaluation, fleet } from "@/lib/fleet";
import { comparePlans } from "@/lib/causal/simulate";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { formatPercent } from "@/lib/format";
import { Slider } from "@/components/ui/slider";
import { unitStatic } from "@/lib/fleet";

const pillars = [
  ["Correlation versus causation", "Voltage fluctuation can move with failures without being a lever. Maintenance can look harmful because it is assigned to units that are already sick."],
  ["Structural digital twin", "Interventions edit the assignment for load, cooling, or maintenance. Temperature, moisture, insulation, and risk then update in causal order."],
  ["Unit counterfactuals", "A what-if uses the same exogenous shocks as the baseline. That is different from a population average treatment effect."],
  ["Minimum feasible action", "The optimizer searches load, cooling, and maintenance under a risk target, a budget, and operating limits. It reports infeasibility instead of inventing a plan."],
  ["Uncertainty on the page", "Bands, bootstrap intervals, assumptions, and coverage are shown beside the recommendation. A wide interval can withhold a causal claim."],
];

export function HomeView() {
  const unit = fleet.transformers.find((item) => item.id === DEMO_UNIT_ID) ?? fleet.transformers[0];
  const [reduction, setReduction] = useState(15);
  const result = useMemo(
    () =>
      comparePlans({
        initial: unit.state as TwinState,
        unit: unitStatic(unit),
        startHour: unit.hourIndex + 1,
        horizon: 24,
        plan: { loadScale: 1 - reduction / 100 },
        seed: hashSeed(unit.id, 704),
        draws: 10,
      }),
    [reduction, unit],
  );
  const summary = evaluation.summary;

  return (
    <div>
      <header className="flex items-center justify-between px-5 py-5 md:px-10">
        <Link href="/" className="text-sm tracking-[0.22em] text-cyan">GRIDTWIN</Link>
        <div className="flex items-center gap-4 text-sm text-muted">
          <span className="hidden sm:inline">SNH-AI-01</span>
          <Link href="/command" className="rounded-md border border-white/15 px-4 py-2 text-white">Enter command</Link>
        </div>
      </header>

      <section className="grid items-center gap-10 px-5 pb-16 pt-6 md:grid-cols-[1.15fr_0.85fr] md:px-10">
        <div>
          <p className="kicker">Transformer operations · Synthetic fleet</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.02] tracking-tight lg:text-6xl">
            Test a transformer intervention before you act.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
            GridTwin is a causal digital twin for power transformers. It estimates which signals merely move together, which ones drive failure, and which intervention meets a risk target at the lowest cost.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={`/simulate?unit=${unit.id}`} className="inline-flex items-center gap-2 rounded-md bg-amber px-5 py-3 text-sm font-medium text-ink">
              Run the Northbank demo <ArrowRight size={16} />
            </Link>
            <Link href="/causal" className="rounded-md border border-white/15 px-5 py-3 text-sm">Open the causal lab</Link>
          </div>
          <dl className="mt-10 grid max-w-xl grid-cols-3 gap-3 border-t border-line pt-4">
            <Stat label="Best PR-AUC" value={summary.bestPrAuc.toFixed(2)} />
            <Stat label="Discovery F1" value={summary.discoveryF1.toFixed(2)} />
            <Stat label="Band coverage" value={formatPercent(summary.uncertaintyCoverage, 0)} />
          </dl>
        </div>
        <div className="panel p-5 ">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="kicker">24-hour intervention preview</p>
              <h2 className="mt-2 text-2xl">{unit.name} · {unit.kv} kV</h2>
              <p className="text-sm text-muted">{unit.substation} · age {unit.ageYears.toFixed(1)} years</p>
            </div>
            <span className="rounded-md border border-white/10 px-3 py-1 text-xs text-muted">Synthetic scenario</span>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-md bg-white/5 p-4">
              <div className="kicker">Baseline 24h risk</div>
              <div className="mono mt-2 text-3xl">{formatPercent(result.baselineRisk)}</div>
            </div>
            <div className="rounded-md bg-cyan/10 p-4">
              <div className="kicker">After load cut</div>
              <div className="mono mt-2 text-3xl text-cyan">{formatPercent(result.intervenedRisk)}</div>
            </div>
          </div>
          <label className="mt-6 block text-sm text-muted">
            Sustained load reduction · {reduction}%
            <div className="mt-3">
              <Slider label="Load reduction" min={0} max={30} step={1} value={reduction} onValueChange={setReduction} />
            </div>
          </label>
          <p className="mt-4 text-sm leading-6 text-muted">
            Winding temperature on the shared-noise path changes by {result.deltas.winding.toFixed(1)}°C. The band on the intervened horizon risk is {formatPercent(result.p10)}–{formatPercent(result.p90)}. Voltage is not part of this calculation.
          </p>
        </div>
      </section>

      <section className="border-y border-white/10 px-5 py-14 md:px-10">
        <p className="kicker">Why a prediction is not a decision</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["A classifier", "Can rank a transformer as likely to fail. It does not say which knob to turn."],
            ["A correlation", "Can point at voltage fluctuation because it rises with grid stress, which also raises load."],
            ["A structural intervention", "Changes load, cooling, or maintenance inside the assignment and follows the consequences."],
          ].map(([title, copy]) => (
            <article key={title} className="panel p-5">
              <h3 className="text-lg">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="px-5 py-14 md:px-10">
        <p className="kicker">Working capabilities</p>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {pillars.map(([title, copy]) => (
            <article key={title} className="panel p-5">
              <h3 className="text-lg">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="px-5 pb-10 text-sm leading-6 text-muted md:px-10">
        Research prototype. The fleet, sensors, costs, and causal model are synthetic and are not a validated representation of an electrical grid. Metrics on this page come from the committed evaluation artifact, seed {evaluation.seed}.
      </footer>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="kicker">{label}</dt>
      <dd className="mono mt-2 text-2xl">{value}</dd>
    </div>
  );
}
