import { DEMO_UNIT_ID } from "@/lib/fleet";

export const SHIFT = {
  unitId: DEMO_UNIT_ID,
  horizon: 24,
  budget: 8000,
  delayHours: 6,
  loadCutPct: 15,
  coolingDelta: 0.1,
  maxLoadReduction: 0.3,
  targetRisk: 0.08,
} as const;

export function maintenanceDelayed(unitId: string) {
  return unitId === SHIFT.unitId;
}
