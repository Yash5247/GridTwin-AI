import { noiseBank } from "@/lib/causal/prng";
import { horizonFailureProbability, step, type Intervention, type Noise, type TwinState, type UnitStatic } from "@/lib/causal/step";

export type Plan = {
  loadScale?: number;
  coolingDelta?: number;
  maintenance?: boolean;
  suppressMaintenance?: boolean;
  voltageSetpoint?: number;
};

export type PathPoint = {
  hour: number;
  load: number;
  winding: number;
  oil: number;
  moisture: number;
  cooling: number;
  insulation: number;
  voltage: number;
  risk: number;
  grid: number;
};

export function schedule(plan: Plan) {
  return (index: number): Intervention => {
    const payload: Intervention = {};
    if (plan.loadScale != null) payload.loadScale = plan.loadScale;
    if (plan.coolingDelta && index === 0) payload.coolingDelta = plan.coolingDelta;
    if (plan.maintenance && index === 0) payload.maintenanceForced = true;
    if (plan.suppressMaintenance) payload.maintenanceForced = false;
    if (plan.voltageSetpoint != null) payload.voltageSetpoint = plan.voltageSetpoint;
    return payload;
  };
}

export function rollout(initial: TwinState, unit: UnitStatic, noises: Noise[], startHour: number, plan: Plan) {
  const at = schedule(plan);
  let state = initial;
  const states: TwinState[] = [];
  for (let index = 0; index < noises.length; index += 1) {
    state = step(state, noises[index], startHour + index, at(index), unit);
    states.push(state);
  }
  return states;
}

export function toPoint(state: TwinState, hour: number): PathPoint {
  return {
    hour,
    load: state.load_pct,
    winding: state.winding_temp_c,
    oil: state.oil_temp_c,
    moisture: state.oil_moisture_ppm,
    cooling: state.cooling_efficiency,
    insulation: state.insulation_health,
    voltage: state.voltage_fluctuation_pct,
    risk: state.failure_probability,
    grid: state.grid_stress,
  };
}

export function horizonOf(states: TwinState[]) {
  return horizonFailureProbability(states.map((state) => state.failure_probability));
}

function quantile(values: number[], q: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const low = Math.floor(pos);
  const high = Math.ceil(pos);
  if (low === high) return sorted[low];
  return sorted[low] * (high - pos) + sorted[high] * (pos - low);
}

export type SimulationComparison = {
  baselineRisk: number;
  intervenedRisk: number;
  riskReduction: number;
  p10: number;
  p90: number;
  baselinePath: PathPoint[];
  intervenedPath: PathPoint[];
  bands: Array<{ hour: number; windingLow: number; windingHigh: number; riskLow: number; riskHigh: number }>;
  deltas: Record<string, number>;
};

export function comparePlans(args: {
  initial: TwinState;
  unit: UnitStatic;
  startHour: number;
  horizon: number;
  plan: Plan;
  seed: number;
  draws: number;
}): SimulationComparison {
  const bank = noiseBank(args.seed, args.draws, args.horizon);
  const baselineRisks: number[] = [];
  const intervenedRisks: number[] = [];
  const windingBands: number[][] = Array.from({ length: args.horizon }, () => []);
  const riskBands: number[][] = Array.from({ length: args.horizon }, () => []);
  let baselinePath: PathPoint[] = [];
  let intervenedPath: PathPoint[] = [];
  let baselineEnd: TwinState | null = null;
  let intervenedEnd: TwinState | null = null;

  bank.forEach((noises, index) => {
    const baseline = rollout(args.initial, args.unit, noises, args.startHour, {});
    const intervened = rollout(args.initial, args.unit, noises, args.startHour, args.plan);
    baselineRisks.push(horizonOf(baseline));
    intervenedRisks.push(horizonOf(intervened));
    intervened.forEach((state, hour) => {
      windingBands[hour].push(state.winding_temp_c);
      riskBands[hour].push(state.failure_probability);
    });
    if (index === 0) {
      baselinePath = baseline.map((state, hour) => toPoint(state, hour + 1));
      intervenedPath = intervened.map((state, hour) => toPoint(state, hour + 1));
      baselineEnd = baseline[baseline.length - 1];
      intervenedEnd = intervened[intervened.length - 1];
    }
  });

  const end = intervenedEnd ?? args.initial;
  const start = baselineEnd ?? args.initial;
  const deltas = {
    load: end.load_pct - start.load_pct,
    winding: end.winding_temp_c - start.winding_temp_c,
    oil: end.oil_temp_c - start.oil_temp_c,
    moisture: end.oil_moisture_ppm - start.oil_moisture_ppm,
    cooling: end.cooling_efficiency - start.cooling_efficiency,
    insulation: end.insulation_health - start.insulation_health,
    voltage: end.voltage_fluctuation_pct - start.voltage_fluctuation_pct,
    hourlyRisk: end.failure_probability - start.failure_probability,
  };
  const baselineRisk = baselineRisks.reduce((sum, value) => sum + value, 0) / baselineRisks.length;
  const intervenedRisk = intervenedRisks.reduce((sum, value) => sum + value, 0) / intervenedRisks.length;

  return {
    baselineRisk,
    intervenedRisk,
    riskReduction: baselineRisk - intervenedRisk,
    p10: quantile(intervenedRisks, 0.1),
    p90: quantile(intervenedRisks, 0.9),
    baselinePath,
    intervenedPath,
    bands: windingBands.map((winding, hour) => ({
      hour: hour + 1,
      windingLow: quantile(winding, 0.1),
      windingHigh: quantile(winding, 0.9),
      riskLow: quantile(riskBands[hour], 0.1),
      riskHigh: quantile(riskBands[hour], 0.9),
    })),
    deltas,
  };
}
