import seriesFile from "@/artifacts/tx07-series.json";
import { comparePlans } from "@/lib/causal/simulate";
import { optimize, type Candidate } from "@/lib/causal/optimize";
import { hashSeed } from "@/lib/causal/prng";
import type { TwinState, UnitStatic } from "@/lib/causal/step";
import { diffEdges, screenWindow, type ScreenEdge, type ScreenResult } from "@/lib/causal/window-screen";

export const INCIDENT = {
  initialHours: 168,
  stepHours: 24,
  windowHours: 168,
  horizon: 6,
  budget: 8000,
  draws: 8,
  seedSalt: 915,
  maxLoadReduction: 0.3,
  allowCooling: true,
  allowMaintenance: false,
} as const;

export type HourRecord = {
  timestamp: string;
  hourIndex: number;
  grid_stress: number;
  ambient_temp_c: number;
  load_pct: number;
  voltage_fluctuation_pct: number;
  cooling_efficiency: number;
  oil_moisture_ppm: number;
  winding_temp_c: number;
  oil_temp_c: number;
  insulation_health: number;
  overload_event: number;
  maintenance_event: number;
  failure_probability: number;
  failure_event: number;
  cooling_degradation: number;
};

type SeriesFile = {
  id: string;
  name: string;
  ageYears: number;
  loadBias: number;
  rows: HourRecord[];
};

const file = seriesFile as SeriesFile;

export const tx07Series = file.rows;
export const tx07Static: UnitStatic = { age: file.ageYears, loadBias: file.loadBias };

export function toState(record: HourRecord): TwinState {
  return {
    grid_stress: record.grid_stress,
    ambient_temp_c: record.ambient_temp_c,
    load_pct: record.load_pct,
    voltage_fluctuation_pct: record.voltage_fluctuation_pct,
    cooling_efficiency: record.cooling_efficiency,
    oil_moisture_ppm: record.oil_moisture_ppm,
    winding_temp_c: record.winding_temp_c,
    oil_temp_c: record.oil_temp_c,
    insulation_health: record.insulation_health,
    overload_event: record.overload_event,
    maintenance_event: record.maintenance_event,
    failure_probability: record.failure_probability,
    failure_event: record.failure_event,
    cooling_degradation: record.cooling_degradation,
  };
}

export function nextVisible(visible: number, total = tx07Series.length) {
  if (visible >= total) return total;
  return Math.min(total, visible + INCIDENT.stepHours);
}

export function heldTarget(series: HourRecord[] = tx07Series) {
  const prefix = series.slice(0, INCIDENT.initialHours);
  const latest = prefix[prefix.length - 1];
  const baseline = comparePlans({
    initial: toState(latest),
    unit: tx07Static,
    startHour: latest.hourIndex + 1,
    horizon: INCIDENT.horizon,
    seed: hashSeed(file.id, INCIDENT.seedSalt),
    draws: INCIDENT.draws,
    plan: {},
  }).baselineRisk;
  return Math.max(0.02, baseline * 0.8);
}

export type IncidentView = {
  visibleHours: number;
  atEnd: boolean;
  rangeStart: string;
  rangeEnd: string;
  latest: HourRecord;
  windowStart: string;
  windowEnd: string;
  screen: ScreenResult;
  linkChanges: ReturnType<typeof diffEdges> | null;
  target: number;
  advice: ReturnType<typeof optimize>;
  plan: Candidate;
};

export function buildIncident(series: HourRecord[], visibleHours: number, target: number, previousEdges: ScreenEdge[] | null = null): IncidentView {
  const visible = series.slice(0, visibleHours);
  if (visible.length < INCIDENT.initialHours) {
    throw new Error("The incident starts with 168 visible hours.");
  }
  const window = visible.slice(-INCIDENT.windowHours);
  const latest = visible[visible.length - 1];
  const screen = screenWindow(window);
  const advice = optimize(toState(latest), tx07Static, latest.hourIndex + 1, {
    targetRisk: target,
    budget: INCIDENT.budget,
    horizon: INCIDENT.horizon,
    maxLoadReduction: INCIDENT.maxLoadReduction,
    allowCooling: INCIDENT.allowCooling,
    allowMaintenance: INCIDENT.allowMaintenance,
    conservative: false,
    draws: INCIDENT.draws,
    seed: hashSeed(file.id, INCIDENT.seedSalt),
  });
  const plan = advice.recommended ?? advice.bestInBudget;
  return {
    visibleHours,
    atEnd: visibleHours >= series.length,
    rangeStart: visible[0].timestamp,
    rangeEnd: latest.timestamp,
    latest,
    windowStart: window[0].timestamp,
    windowEnd: window[window.length - 1].timestamp,
    screen,
    linkChanges: previousEdges ? diffEdges(previousEdges, screen.edges) : null,
    target,
    advice,
    plan,
  };
}

export function actionKey(plan: Pick<Candidate, "loadScale" | "coolingDelta" | "maintenance">) {
  return `${plan.loadScale.toFixed(2)}|${plan.coolingDelta.toFixed(2)}|${plan.maintenance ? 1 : 0}`;
}

export function actionStatus(previous: Candidate | null, current: Candidate, feasible: boolean) {
  if (!feasible) return "infeasible" as const;
  if (!previous) return "initial" as const;
  return actionKey(previous) === actionKey(current) ? "unchanged" as const : "changed" as const;
}
