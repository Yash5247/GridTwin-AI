"use client";

import { useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { evaluation } from "@/lib/fleet";
import holdout from "@/artifacts/policy-holdout.json";
import { validateCsv, type QualityReport } from "@/lib/validation/csv";
import { formatPercent } from "@/lib/format";

export default function LabPage() {
  const [report, setReport] = useState<QualityReport | null>(null);
  const [name, setName] = useState("");
  const deployed = evaluation.prediction.models.find((model) => model.name === evaluation.prediction.deployedModel)!;
  const confusion = [
    { name: "True negative", value: deployed.confusion.tn },
    { name: "False positive", value: deployed.confusion.fp },
    { name: "False negative", value: deployed.confusion.fn },
    { name: "True positive", value: deployed.confusion.tp },
  ];
  const comparison = [
    { name: "Prediction only", reduction: evaluation.comparison.predictionOnly.meanRiskReduction * 100, met: evaluation.comparison.predictionOnly.unitsMeetingTarget },
    { name: "Correlation heuristic", reduction: evaluation.comparison.correlationHeuristic.meanRiskReduction * 100, met: evaluation.comparison.correlationHeuristic.unitsMeetingTarget },
    { name: "Causal optimizer", reduction: evaluation.comparison.causalOptimizer.meanRiskReduction * 100, met: evaluation.comparison.causalOptimizer.unitsMeetingTarget },
  ];

  return (
    <div>
      <p className="kicker">Data and evaluation</p>
      <h1 className="mt-2 text-3xl md:text-4xl">Numbers from the executed study.</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-muted">
        {evaluation.dataset.rows.toLocaleString()} hourly records, {evaluation.dataset.transformers} transformers, {evaluation.dataset.hoursPerTransformer} hours each. Hourly failure rate {formatPercent(evaluation.dataset.failureHourRate)}. Seed {evaluation.seed}. Nothing on this page is a placeholder metric.
      </p>
      <section className="panel mt-6 p-4 text-sm leading-6" aria-labelledby="holdout-heading">
        <p className="kicker">Fresh simulations · 24-hour horizon · ten fixed assets</p>
        <h2 id="holdout-heading" className="mt-1 text-xl">Out-of-sample policy test</h2>
        <p className="mt-2 text-muted">Plans are chosen on {holdout.configuration.planningDraws} planning draws and then frozen. The scores below use {holdout.configuration.evaluationDraws} fresh draws. This does not replace the published benchmark in the study artifact.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <HoldoutStat label="No action" reduction={holdout.summary.noAction.meanRiskReductionPp} cost={holdout.summary.noAction.meanCostCredits} met={holdout.summary.noAction.unitsMeetingTarget} />
          <HoldoutStat label="Cooling +0.10" reduction={holdout.summary.heuristic.meanRiskReductionPp} cost={holdout.summary.heuristic.meanCostCredits} met={holdout.summary.heuristic.unitsMeetingTarget} />
          <HoldoutStat label="Frozen optimizer" reduction={holdout.summary.optimizer.meanRiskReductionPp} cost={holdout.summary.optimizer.meanCostCredits} met={holdout.summary.optimizer.unitsMeetingTarget} />
        </div>
        <p className="mt-3">Paired optimizer-minus-heuristic difference {holdout.summary.pairedOptimizerMinusHeuristicPp.toFixed(3)} percentage points. Monte Carlo standard error {holdout.summary.pairedDifferenceMcSePp.toFixed(3)} percentage points. Optimizer worse on {holdout.summary.optimizerWorseCount} of 10 transformers.</p>
        <p className="mt-2 text-muted">{holdout.configuration.monteCarloSe} Mean cost is in planning credits. The published in-sample study remains 3.43 percentage points for the optimizer and 0.95 for the cooling heuristic.</p>
      </section>
      <Tabs.Root defaultValue="prediction" className="mt-6">
        <Tabs.List className="flex gap-2 overflow-x-auto text-sm">
          {["prediction", "discovery", "interventions", "benchmark", "upload"].map((tab) => (
            <Tabs.Trigger key={tab} value={tab} className="choice capitalize data-[state=active]:border-amber data-[state=active]:text-amber">
              {tab}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="prediction" className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="panel p-4">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted"><tr><th className="py-2">Model</th><th>PR-AUC</th><th>ROC-AUC</th><th>F1</th><th>Precision</th><th>Recall</th><th>Brier</th></tr></thead>
              <tbody>
                {evaluation.prediction.models.map((model) => (
                  <tr key={model.name} className="border-t border-white/10">
                    <td className="py-2">{model.name}{model.name === evaluation.prediction.deployedModel ? " · deployed" : ""}</td>
                    <td className="mono">{model.prAuc.toFixed(3)}</td>
                    <td className="mono">{model.rocAuc.toFixed(3)}</td>
                    <td className="mono">{model.f1.toFixed(3)}</td>
                    <td className="mono">{model.precision.toFixed(3)}</td>
                    <td className="mono">{model.recall.toFixed(3)}</td>
                    <td className="mono">{model.brier.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs leading-5 text-muted">Test positive rate {formatPercent(evaluation.prediction.rows.testPositiveRate)}. Thresholds maximize validation F1. Selection uses PR-AUC. {evaluation.prediction.classImbalance}</p>
          </div>
          <div className="panel h-72 p-4">
            <p className="kicker">Deployed confusion counts</p>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={confusion}><CartesianGrid stroke="rgba(168,196,230,0.08)" /><XAxis dataKey="name" stroke="#9aafc6" fontSize={11} /><YAxis stroke="#9aafc6" fontSize={11} /><Tooltip contentStyle={{ background: "#0c121c", border: "1px solid rgba(168,196,230,0.2)" }} /><Bar dataKey="value" fill="#4c8dff" /></BarChart>
            </ResponsiveContainer>
          </div>
          <div className="panel h-72 p-4 lg:col-span-2">
            <p className="kicker">Calibration of the deployed logistic model</p>
            <ResponsiveContainer width="100%" height="88%">
              <LineChart data={evaluation.prediction.calibration}>
                <CartesianGrid stroke="rgba(168,196,230,0.08)" />
                <XAxis dataKey="predicted" stroke="#9aafc6" fontSize={11} />
                <YAxis stroke="#9aafc6" fontSize={11} />
                <Tooltip contentStyle={{ background: "#0c121c", border: "1px solid rgba(168,196,230,0.2)" }} />
                <Line dataKey="empirical" stroke="#39d6ff" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Tabs.Content>
        <Tabs.Content value="discovery" className="panel mt-4 p-4 text-sm leading-6">
          <p>Selected by stability: {evaluation.discovery.selectedMethod}. Rule: {evaluation.discovery.selectionRule}</p>
          <ul className="mt-3 space-y-2">
            {Object.entries(evaluation.discovery.methods).map(([name, method]) => (
              <li key={name}>{name}: precision {method.skeleton.precision.toFixed(2)}, recall {method.skeleton.recall.toFixed(2)}, F1 {method.skeleton.f1.toFixed(2)}, SHD {method.skeleton.structuralHammingDistance}, edges {method.edgeCount}. Stability {evaluation.discovery.stability[name as "lagged-pc" | "notears-linear"].toFixed(2)}.</li>
            ))}
          </ul>
          <p className="mt-3 text-muted">{evaluation.discovery.exclusionReason}</p>
        </Tabs.Content>
        <Tabs.Content value="interventions" className="panel mt-4 p-4 text-sm leading-6">
          <p>Mean absolute error between adjusted estimates and structural oracle contrasts: {evaluation.summary.meanAbsoluteInterventionError?.toFixed(3) ?? "—"}.</p>
          <p className="mt-2">Counterfactual deviation: {evaluation.counterfactual.meanAbsoluteDeviation.toFixed(3)}. {evaluation.counterfactual.description}</p>
          <p className="mt-2">Uncertainty band coverage: {formatPercent(evaluation.uncertaintyCoverage.empirical)} empirical versus {formatPercent(evaluation.uncertaintyCoverage.nominal)} nominal for a {evaluation.uncertaintyCoverage.interval}.</p>
          <p className="mt-2">Python rollout latency: {evaluation.simulationLatencyMs.toFixed(2)} ms. Constraint satisfaction among feasible optimizer results: {formatPercent(evaluation.optimization.constraintSatisfaction, 0)}. Designed infeasible case on {evaluation.optimization.designedInfeasibleCase.transformerId} returned feasible={String(evaluation.optimization.designedInfeasibleCase.feasible)}.</p>
        </Tabs.Content>
        <Tabs.Content value="benchmark" className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="panel h-80 p-4">
            <p className="kicker">Mean horizon-risk reduction</p>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={comparison}><CartesianGrid stroke="rgba(168,196,230,0.08)" /><XAxis dataKey="name" stroke="#9aafc6" fontSize={11} /><YAxis stroke="#9aafc6" fontSize={11} /><Tooltip contentStyle={{ background: "#0c121c", border: "1px solid rgba(168,196,230,0.2)" }} /><Bar dataKey="reduction" name="Reduction (pp)" fill="#3ddc97" /></BarChart>
            </ResponsiveContainer>
          </div>
          <div className="panel p-4 text-sm leading-6">
            <p>{evaluation.comparison.scenario}</p>
            <p className="mt-3">Heuristic choice: {evaluation.comparison.correlationHeuristic.choice}. Units meeting their own target — prediction {evaluation.comparison.predictionOnly.unitsMeetingTarget}, heuristic {evaluation.comparison.correlationHeuristic.unitsMeetingTarget}, optimizer {evaluation.comparison.causalOptimizer.unitsMeetingTarget}. This tab is the published in-sample benchmark, not the fresh-draw test above.</p>
            <p className="mt-3 text-muted">The prediction-only policy identifies risk and does not change a mechanism, so its risk reduction is zero by construction. That is the comparison, not a claim that prediction is useless.</p>
          </div>
        </Tabs.Content>
        <Tabs.Content value="upload" className="panel mt-4 p-4">
          <p className="text-sm leading-6 text-muted">Upload a CSV with the demonstration schema. The browser checks columns, timestamps, ranges, duplicates, and order. Complete rows are scored with the deployed logistic model. Rows with gaps are excluded from that score, then a median-imputed score is shown beside it. This does not retrain the causal model.</p>
          <a className="mt-3 inline-block text-sm text-cyan" href="/demo/transformer_operations_sample.csv">Download the 400-row demonstration sample</a>
          <input
            className="mt-4 block text-sm"
            type="file"
            accept=".csv,text/csv"
            aria-label="Upload operations CSV"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setName(file.name);
              setReport(validateCsv(await file.text()));
            }}
          />
          {!report && <p className="mt-6 text-sm text-muted">No file loaded. The built-in fleet remains available on every other page.</p>}
          {report && (
            <div className="mt-4 text-sm leading-6">
              <p className="text-white">{name}: {report.rows} rows, {report.valid ? "schema accepted" : "schema needs attention"}.</p>
              {report.errors.map((error) => <p key={error} className="text-amber">{error}</p>)}
              <p>Scored rows {report.scoredRows}. Skipped {report.skippedForScoring}. Mean predicted risk {report.meanPredictedRisk == null ? "—" : formatPercent(report.meanPredictedRisk)}. After median imputation {report.medianImputedMeanRisk == null ? "—" : formatPercent(report.medianImputedMeanRisk)}.</p>
              {report.imputationShift != null && Math.abs(report.imputationShift) > 0.02 && <p className="text-amber">The imputed score moves by more than two points. Treat the filled-in estimate as sensitive to missingness.</p>}
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

function HoldoutStat({ label, reduction, cost, met }: { label: string; reduction: number; cost: number; met: number }) {
  return (
    <div className="border border-line p-3">
      <dt className="kicker">{label}</dt>
      <dd className="mono mt-1 text-lg">{reduction.toFixed(3)} pp</dd>
      <dd className="mt-1 text-muted">{Math.round(cost).toLocaleString("en-IN")} cr · {met} of 10 meet the frozen target</dd>
    </div>
  );
}
