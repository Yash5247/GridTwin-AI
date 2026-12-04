import { describe, expect, it } from "vitest";
import { optimize, planCost } from "@/lib/causal/optimize";
import type { TwinState, UnitStatic } from "@/lib/causal/step";

const unit: UnitStatic = { age: 31.5, loadBias: 12 };
const state: TwinState = {
  grid_stress: 0.8,
  ambient_temp_c: 27,
  load_pct: 100,
  voltage_fluctuation_pct: 3,
  cooling_efficiency: 0.58,
  oil_moisture_ppm: 26,
  winding_temp_c: 104,
  oil_temp_c: 82,
  insulation_health: 48,
  overload_event: 1,
  maintenance_event: 0,
  failure_probability: 0.05,
  failure_event: 0,
  cooling_degradation: 0,
};

const base = {
  horizon: 12,
  maxLoadReduction: 0.3,
  allowCooling: true,
  allowMaintenance: true,
  conservative: false,
  draws: 4,
  seed: 11,
};

describe("intervention optimizer", () => {
  it("returns the zero-cost plan when the target is already met", () => {
    const result = optimize(state, unit, 20, { ...base, targetRisk: 0.99, budget: 0 });
    expect(result.feasible).toBe(true);
    expect(result.recommended?.cost).toBe(0);
    expect(result.recommended?.interventions).toBe(0);
  });

  it("rejects an impossible budget and risk target", () => {
    const result = optimize(state, unit, 20, {
      ...base,
      targetRisk: 0.001,
      budget: 100,
      maxLoadReduction: 0,
      allowCooling: false,
      allowMaintenance: false,
    });
    expect(result.feasible).toBe(false);
    expect(result.recommended).toBeNull();
    expect(result.reason.toLowerCase()).toContain("no grid point");
  });

  it("never recommends a plan above the budget", () => {
    const result = optimize(state, unit, 20, { ...base, targetRisk: 0.5, budget: 900 });
    if (result.recommended) {
      expect(result.recommended.cost).toBeLessThanOrEqual(900);
      expect(result.recommended.meanRisk).toBeLessThanOrEqual(0.5 + 1e-8);
    }
    for (const candidate of result.candidates) {
      expect(candidate.cost).toBeCloseTo(
        planCost(
          { loadScale: candidate.loadScale, coolingDelta: candidate.coolingDelta, maintenance: candidate.maintenance },
          12,
        ),
        6,
      );
    }
  });
});
