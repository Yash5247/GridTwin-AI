import { scmSpec, type TwinState, type UnitStatic } from "@/lib/causal/step";
import { noiseBank } from "@/lib/causal/prng";
import { horizonOf, rollout, type Plan } from "@/lib/causal/simulate";

export type OptimizerConstraints = {
  targetRisk: number;
  budget: number;
  horizon: number;
  maxLoadReduction: number;
  allowCooling: boolean;
  allowMaintenance: boolean;
  conservative: boolean;
  draws: number;
  seed: number;
};

export type Candidate = {
  loadScale: number;
  coolingDelta: number;
  maintenance: boolean;
  cost: number;
  meanRisk: number;
  p10: number;
  p90: number;
  riskReduction: number;
  interventions: number;
};

export type OptimizerResult = {
  baseline: { meanRisk: number; p10: number; p90: number };
  feasible: boolean;
  recommended: Candidate | null;
  alternatives: Candidate[];
  bestInBudget: Candidate;
  closest: Candidate;
  candidates: Candidate[];
  reason: string;
};

export function planCost(plan: Plan, horizon = 24) {
  const costs = scmSpec.costs;
  const days = horizon / 24;
  const loadScale = plan.loadScale ?? 1;
  const cooling = plan.coolingDelta ?? 0;
  const loadCost = Math.max(0, 1 - loadScale) * 100 * costs.loadUsdPerPctPerDay * days;
  const coolingCost = cooling <= 0 ? 0 : costs.coolingBaseUsd + costs.coolingUsdPerPoint * cooling * 100;
  const maintenanceCost = plan.maintenance ? costs.maintenanceUsd : 0;
  return loadCost + coolingCost + maintenanceCost;
}

function quantile(values: number[], q: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const low = Math.floor(pos);
  const high = Math.ceil(pos);
  if (low === high) return sorted[low];
  return sorted[low] * (high - pos) + sorted[high] * (pos - low);
}

function grid(maxLoadReduction: number, allowCooling: boolean, allowMaintenance: boolean): Plan[] {
  const steps = Math.round(maxLoadReduction * 20);
  const plans: Plan[] = [];
  const coolings = allowCooling ? [0, 0.05, 0.1, 0.15, 0.2] : [0];
  const maintenances = allowMaintenance ? [false, true] : [false];
  for (let index = 0; index <= steps; index += 1) {
    const reduction = index / 20;
    for (const coolingDelta of coolings) {
      for (const maintenance of maintenances) {
        plans.push({ loadScale: Math.round((1 - reduction) * 100) / 100, coolingDelta, maintenance });
      }
    }
  }
  return plans;
}

function summarize(risks: number[]) {
  const meanRisk = risks.reduce((sum, value) => sum + value, 0) / risks.length;
  return { meanRisk, p10: quantile(risks, 0.1), p90: quantile(risks, 0.9) };
}

export function optimize(initial: TwinState, unit: UnitStatic, startHour: number, constraints: OptimizerConstraints): OptimizerResult {
  const bank = noiseBank(constraints.seed, constraints.draws, constraints.horizon);
  const baselineRisks = bank.map((noises) => horizonOf(rollout(initial, unit, noises, startHour, {})));
  const baseline = summarize(baselineRisks);
  const candidates: Candidate[] = grid(constraints.maxLoadReduction, constraints.allowCooling, constraints.allowMaintenance).map((plan) => {
    const idle = (plan.loadScale ?? 1) === 1 && !(plan.coolingDelta ?? 0) && !plan.maintenance;
    const risks = idle ? baselineRisks : bank.map((noises) => horizonOf(rollout(initial, unit, noises, startHour, plan)));
    const stats = summarize(risks);
    const interventions = ((plan.loadScale ?? 1) < 0.999 ? 1 : 0) + ((plan.coolingDelta ?? 0) > 0 ? 1 : 0) + (plan.maintenance ? 1 : 0);
    return {
      loadScale: plan.loadScale ?? 1,
      coolingDelta: plan.coolingDelta ?? 0,
      maintenance: Boolean(plan.maintenance),
      cost: planCost(plan, constraints.horizon),
      meanRisk: stats.meanRisk,
      p10: stats.p10,
      p90: stats.p90,
      riskReduction: baseline.meanRisk - stats.meanRisk,
      interventions,
    };
  });

  const metric = (candidate: Candidate) => (constraints.conservative ? candidate.p90 : candidate.meanRisk);
  const inBudget = candidates.filter((candidate) => candidate.cost <= constraints.budget + 1e-6);
  const feasible = inBudget
    .filter((candidate) => metric(candidate) <= constraints.targetRisk + 1e-9)
    .sort((a, b) => a.cost - b.cost || b.riskReduction - a.riskReduction || a.interventions - b.interventions);
  const bestInBudget = [...inBudget].sort((a, b) => metric(a) - metric(b) || a.cost - b.cost)[0];
  const recommended = feasible[0] ?? null;
  const guard = constraints.conservative ? "90th percentile" : "mean";
  let reason: string;
  if (recommended && recommended.interventions === 0) {
    reason = "The current operating point already meets the risk target. The minimum-cost action is to leave the controls unchanged.";
  } else if (recommended) {
    reason = `This is the lowest-cost grid point whose ${guard} 24-hour structural risk is at or below the target and whose cost is inside the budget.`;
  } else {
    reason = `No grid point satisfies both constraints. The lowest ${guard} risk inside the budget is ${(bestInBudget.meanRisk * 100).toFixed(1)}%, at ${Math.round(bestInBudget.cost)} USD.`;
  }

  return {
    baseline,
    feasible: recommended != null,
    recommended,
    alternatives: feasible.slice(1, 5),
    bestInBudget,
    closest: bestInBudget,
    candidates,
    reason,
  };
}
