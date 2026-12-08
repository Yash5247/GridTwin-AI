import { hashSeed, noiseBank } from "@/lib/causal/prng";
import { horizonOf, rollout, type Plan } from "@/lib/causal/simulate";
import type { TwinState, UnitStatic } from "@/lib/causal/step";

export const VOLTAGE_SETPOINT = 8;
export const LOAD_SCALE = 0.85;
export const CONTRAST_HORIZON = 6;
export const CONTRAST_DRAWS = 10;
export const CONTRAST_SEED_SALT = 704;
const MEASURABLE = 1e-8;

export type ContrastRow = {
  id: "none" | "voltage" | "load";
  label: string;
  plan: Plan;
  finalVoltage: number;
  finalWinding: number;
  horizonRisk: number;
  riskChange: number;
};

export function contrastPlans() {
  return {
    none: {} as Plan,
    voltage: { voltageSetpoint: VOLTAGE_SETPOINT } as Plan,
    load: { loadScale: LOAD_SCALE } as Plan,
  };
}

export function assertDistinctPlans(plans: Plan[]) {
  const keys = plans.map((plan) => JSON.stringify(plan));
  if (new Set(keys).size !== keys.length) {
    throw new Error("The three comparison rows must not use the same inputs.");
  }
}

export function riskChangeText(delta: number) {
  if (Math.abs(delta) < MEASURABLE) {
    return `No measurable change (${delta.toExponential(2)} on the unrounded probability)`;
  }
  const points = delta * 100;
  const abs = Math.abs(points).toFixed(1);
  return `${points > 0 ? "+" : "−"}${abs} pp`;
}

export function compareVoltageAndLoad(args: {
  initial: TwinState;
  unit: UnitStatic;
  startHour: number;
  unitId: string;
}) {
  const plans = contrastPlans();
  const ordered = [plans.none, plans.voltage, plans.load];
  assertDistinctPlans(ordered);
  const seed = hashSeed(args.unitId, CONTRAST_SEED_SALT);
  const bank = noiseBank(seed, CONTRAST_DRAWS, CONTRAST_HORIZON);
  const summaries = ordered.map((plan) => {
    const risks: number[] = [];
    const voltages: number[] = [];
    const windings: number[] = [];
    for (const noises of bank) {
      const path = rollout(args.initial, args.unit, noises, args.startHour, plan);
      risks.push(horizonOf(path));
      const end = path[path.length - 1];
      voltages.push(end.voltage_fluctuation_pct);
      windings.push(end.winding_temp_c);
    }
    return {
      plan,
      finalVoltage: mean(voltages),
      finalWinding: mean(windings),
      horizonRisk: mean(risks),
    };
  });
  const baseline = summaries[0].horizonRisk;
  const rows: ContrastRow[] = [
    { id: "none", label: "No action", ...summaries[0], riskChange: 0 },
    { id: "voltage", label: `Clamp voltage to ${VOLTAGE_SETPOINT}`, ...summaries[1], riskChange: summaries[1].horizonRisk - baseline },
    { id: "load", label: "Sustain a 15% load reduction", ...summaries[2], riskChange: summaries[2].horizonRisk - baseline },
  ];
  return {
    horizon: CONTRAST_HORIZON,
    draws: CONTRAST_DRAWS,
    seed,
    rows,
    voltageMoved: Math.abs(rows[1].finalVoltage - rows[0].finalVoltage) >= 0.05,
    voltageRiskUnchanged: Math.abs(rows[1].riskChange) < MEASURABLE,
    loadRiskChanged: Math.abs(rows[2].riskChange) >= MEASURABLE,
  };
}

function mean(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
