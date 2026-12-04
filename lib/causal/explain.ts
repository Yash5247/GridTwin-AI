import type { Candidate } from "@/lib/causal/optimize";
import type { SimulationComparison } from "@/lib/causal/simulate";
import { formatPercent, formatUsd } from "@/lib/format";

export function explainSimulation(input: { name: string; planLabel: string; result: SimulationComparison; spurious: boolean }) {
  const { result } = input;
  const direction = result.riskReduction >= 0 ? "lower" : "higher";
  const spuriousNote = input.spurious
    ? " This lever is strongly associated with failure in the observational record, but the structural model gives it no path into temperature, insulation, or failure. The simulated change is sampling noise around zero."
    : " The change is produced by editing the structural assignment and letting downstream variables update. It is not a rescaling of the dashboard.";
  return `${input.planLabel} on ${input.name} moves the mean 24-hour structural failure probability from ${formatPercent(result.baselineRisk)} to ${formatPercent(result.intervenedRisk)} (${direction} by ${formatPercent(Math.abs(result.riskReduction))}). The 10th–90th percentile band on the intervened horizon risk is ${formatPercent(result.p10)} to ${formatPercent(result.p90)}. Winding temperature changes by ${result.deltas.winding.toFixed(1)}°C on the shared-noise path, insulation by ${result.deltas.insulation.toFixed(2)} points, and oil moisture by ${result.deltas.moisture.toFixed(2)} ppm.${spuriousNote}`;
}

export function explainRecommendation(name: string, result: { recommended: Candidate | null; reason: string; baseline: { meanRisk: number } }) {
  if (!result.recommended) {
    return `${name}: ${result.reason} The recommendation is withheld because the constraints are jointly infeasible.`;
  }
  const plan = result.recommended;
  const actions = [
    plan.loadScale < 0.999 ? `reduce load to ${Math.round(plan.loadScale * 100)}% of the natural operating point` : null,
    plan.coolingDelta > 0 ? `restore cooling by ${plan.coolingDelta.toFixed(2)}` : null,
    plan.maintenance ? "perform maintenance at the first hour" : null,
  ].filter(Boolean);
  const actionText = actions.length ? actions.join(", ") : "make no change";
  return `${result.reason} For ${name}, ${actionText}. Estimated cost ${formatUsd(plan.cost)}. Mean horizon risk moves from ${formatPercent(result.baseline.meanRisk)} to ${formatPercent(plan.meanRisk)} (band ${formatPercent(plan.p10)}–${formatPercent(plan.p90)}).`;
}
