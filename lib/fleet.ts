import fleetJson from "@/artifacts/fleet.json";
import evaluationJson from "@/artifacts/evaluation.json";
import { horizonOf, rollout } from "@/lib/causal/simulate";
import { hashSeed, noiseBank } from "@/lib/causal/prng";
import type { TwinState } from "@/lib/causal/step";
import { scoreFailure } from "@/lib/prediction/score";
import { statusFor } from "@/lib/format";

export const fleet = fleetJson;
export const evaluation = evaluationJson;
export const DEMO_UNIT_ID = "TX-07";

export type FleetUnit = (typeof fleet.transformers)[number];

export function unitStatic(unit: FleetUnit) {
  return { age: unit.ageYears, loadBias: unit.loadBias };
}

export function baselineRisk(unit: FleetUnit, draws = 8, horizon = 24) {
  const bank = noiseBank(hashSeed(unit.id, 704), draws, horizon);
  const risks = bank.map((noises) => horizonOf(rollout(unit.state as TwinState, unitStatic(unit), noises, unit.hourIndex + 1, {})));
  const mean = risks.reduce((sum, value) => sum + value, 0) / risks.length;
  return { mean, predictive: scoreFailure(unit.state as TwinState, unit.ageYears), status: statusFor(mean) };
}

export function fleetSummaries() {
  return fleet.transformers
    .map((unit) => ({ unit, ...baselineRisk(unit) }))
    .sort((a, b) => b.mean - a.mean);
}
