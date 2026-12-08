import { describe, expect, it } from "vitest";
import { fleet, unitStatic } from "@/lib/fleet";
import { assertDistinctPlans, compareVoltageAndLoad, contrastPlans } from "@/lib/causal/contrast";
import type { TwinState } from "@/lib/causal/step";
import type { Plan } from "@/lib/causal/simulate";

describe("voltage versus load", () => {
  const unit = fleet.transformers.find((item) => item.id === "TX-07")!;

  it("moves voltage without a measurable risk change, and load uses a different input", () => {
    const result = compareVoltageAndLoad({
      initial: unit.state as TwinState,
      unit: unitStatic(unit),
      startHour: unit.hourIndex + 1,
      unitId: unit.id,
    });
    const [none, voltage, load] = result.rows;
    expect(none.plan).toEqual({});
    expect(voltage.plan).toEqual({ voltageSetpoint: 8 });
    expect(load.plan).toEqual({ loadScale: 0.85 });
    expect(result.voltageMoved).toBe(true);
    expect(result.voltageRiskUnchanged).toBe(true);
    expect(Math.abs(voltage.finalWinding - none.finalWinding)).toBeLessThan(1e-8);
    expect(result.loadRiskChanged).toBe(true);
    expect(Math.abs(load.finalWinding - none.finalWinding)).toBeGreaterThan(0.1);
  });

  it("rejects a comparison that accidentally reuses one plan", () => {
    const same: Plan = {};
    expect(() => assertDistinctPlans([same, same, contrastPlans().load])).toThrow(/same inputs/);
  });
});
