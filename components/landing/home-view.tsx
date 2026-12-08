"use client";

import Link from "next/link";
import { DEMO_UNIT_ID, evaluation, fleet } from "@/lib/fleet";
import { formatCredits, formatPercent, formatTimestamp } from "@/lib/format";
import { scoreFailure } from "@/lib/prediction/score";
import type { TwinState } from "@/lib/causal/step";
import { SHIFT } from "@/lib/shift";

export function HomeView() {
  const unit = fleet.transformers.find((item) => item.id === DEMO_UNIT_ID) ?? fleet.transformers[0];
  const latest = unit.history[unit.history.length - 1];
  const predictive = scoreFailure(unit.state as TwinState, unit.ageYears);
  const summary = evaluation.summary;

  return (
    <div>
      <header className="flex items-center justify-between gap-3 px-4 py-4 md:px-8">
        <Link href="/" className="text-sm tracking-[0.22em] text-cyan">GRIDTWIN</Link>
        <Link href={`/command?unit=${unit.id}`} className="rounded-md border border-line px-3 py-2 text-sm">Command</Link>
      </header>

      <section className="grid items-start gap-6 px-4 pb-8 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:px-8">
        <div>
          <p className="kicker">Synthetic fleet · structural twin</p>
          <h1 className="mt-3 max-w-xl text-4xl font-semibold leading-tight md:text-5xl">
            Choose an intervention for an overheating transformer.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-muted">
            A predictive score says a failure window is likely. It does not say which lever to move. The guided demo runs the structural model for six hours on {unit.id}.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link className="rounded-md bg-amber px-4 py-2 text-sm font-medium text-ink" href={`/demo?unit=${unit.id}`}>
              Start TX-07 investigation
            </Link>
            <a className="rounded-md border border-line px-4 py-2 text-sm" href="#data-methods">
              Explore data and methods
            </a>
          </div>
        </div>

        <div className="panel p-4">
          <p className="kicker">{unit.id} · Peak-demand demo</p>
          <h2 className="mt-1 text-xl">{unit.name} · {unit.kv} kV · {unit.substation}</h2>
          <p className="mt-2 text-sm leading-6">
            Latest winding temperature is {unit.state.winding_temp_c.toFixed(1)}°C at {formatTimestamp(latest.timestamp)}. Cooling efficiency is {unit.state.cooling_efficiency.toFixed(2)}. Maintenance cannot be used for {SHIFT.delayHours} hours.
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-2">
            <Figure label="Last-hour structural risk" value={formatPercent(unit.state.failure_probability)} note="Risk equation at this hour" />
            <Figure label="Predictive score" value={formatPercent(predictive)} note="Modelled chance of a failure in 24 hours" />
          </dl>
        </div>
      </section>

      <section id="data-methods" className="border-t border-line px-4 py-8 md:px-8">
        <p className="kicker">Data and methods</p>
        <h2 className="mt-2 text-2xl">What was measured, and on which data</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <article className="panel p-4 text-sm leading-6">
            <h3 className="text-base text-white">Source</h3>
            <p className="mt-2 text-muted">The pipeline does not load an external operational dataset. The demo fleet is generated in this repository from the structural assignment in the specification, seed {evaluation.seed}. Stored timestamps are UTC. The screen shows Indian Standard Time.</p>
          </article>
          <article className="panel p-4 text-sm leading-6">
            <h3 className="text-base text-white">Generation</h3>
            <p className="mt-2 text-muted">{summary.datasetRows.toLocaleString("en-IN")} hourly rows: {evaluation.dataset.transformers} transformers × {evaluation.dataset.hoursPerTransformer.toLocaleString("en-IN")} hours from 1 Jan 2024, 00:00 UTC. The same synthetic records are split by time for the study.</p>
          </article>
          <article className="panel p-4 text-sm leading-6">
            <h3 className="text-base text-white">Predictive score</h3>
            <p className="mt-2 text-muted">Test PR-AUC {summary.bestPrAuc.toFixed(2)} for {summary.bestModel.replaceAll("_", " ")}, on {evaluation.prediction.rows.test.toLocaleString("en-IN")} synthetic test rows. This ranks a 24-hour failure window. It is not an effect of an intervention.</p>
          </article>
          <article className="panel p-4 text-sm leading-6">
            <h3 className="text-base text-white">Causal evidence</h3>
            <p className="mt-2 text-muted">Lagged partial correlation was selected by cross-transformer stability. Its skeleton F1 against the generating graph is {summary.discoveryF1.toFixed(2)}, measured after selection. Fleet effect verdicts are on the held-out window, not a diagnosis of one asset.</p>
          </article>
          <article className="panel p-4 text-sm leading-6">
            <h3 className="text-base text-white">Simulated intervention</h3>
            <p className="mt-2 text-muted">The guided demo and the simulator edit the structural assignment and roll it forward. A 6-hour figure is a 6-hour run. A 24-hour figure is labelled as 24 hours. Costs are planning credits, up to {formatCredits(SHIFT.budget)} in the demo budget. The specification file tags the same schedule as USD. It is not a tariff.</p>
          </article>
          <article className="panel p-4 text-sm leading-6">
            <h3 className="text-base text-white">Limits</h3>
            <p className="mt-2 text-muted">Discovery recall is {summary.discoveryRecall.toFixed(2)}. Uncertainty coverage in the study is {formatPercent(summary.uncertaintyCoverage, 0)}. Ten assets, a hand-specified model, and no certified transformer physics. The study’s nominal coverage target was 80%.</p>
          </article>
        </div>
        <p className="mt-4 text-sm text-muted">
          <Link className="underline" href="/methodology">Full method note</Link>
          <span> · </span>
          <Link className="underline" href="/lab">Evaluation tables</Link>
          <span> · seed {evaluation.seed}</span>
        </p>
      </section>
    </div>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="border border-line px-3 py-2">
      <dt className="kicker">{label}</dt>
      <dd className="mono mt-1 text-2xl">{value}</dd>
      <dd className="mt-1 text-xs text-muted">{note}</dd>
    </div>
  );
}
