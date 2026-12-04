import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { horizonFailureProbability, step, type Noise, type TwinState, type UnitStatic } from "@/lib/causal/step";

const unit: UnitStatic = { age: 31.5, loadBias: 12 };
const noise: Noise = {
  grid: 0.2,
  ambient: -0.1,
  load: 0.3,
  voltage: 0.4,
  moisture: 0.1,
  winding: -0.2,
  oil: 0.05,
  maint_u: 0.99,
  failure_u: 0.99,
};

const initial: TwinState = {
  grid_stress: 0.4,
  ambient_temp_c: 22,
  load_pct: 88,
  voltage_fluctuation_pct: 2.2,
  cooling_efficiency: 0.66,
  oil_moisture_ppm: 21,
  winding_temp_c: 92,
  oil_temp_c: 70,
  insulation_health: 60,
  overload_event: 0,
  maintenance_event: 0,
  failure_probability: 0.02,
  failure_event: 0,
  cooling_degradation: 0,
};

describe("structural assignment", () => {
  it("does not let a voltage intervention change downstream state", () => {
    let left = initial;
    let right = initial;
    for (let hour = 0; hour < 8; hour += 1) {
      left = step(left, noise, hour, null, unit);
      right = step(right, noise, hour, { voltageSetpoint: 0.1 }, unit);
      expect(left.voltage_fluctuation_pct).not.toBeCloseTo(right.voltage_fluctuation_pct);
      expect(left.winding_temp_c).toBeCloseTo(right.winding_temp_c, 10);
      expect(left.failure_probability).toBeCloseTo(right.failure_probability, 10);
      expect(left.insulation_health).toBeCloseTo(right.insulation_health, 10);
    }
  });

  it("lowers winding temperature when load is scaled down", () => {
    let natural = initial;
    let reduced = initial;
    for (let hour = 0; hour < 8; hour += 1) {
      natural = step(natural, { ...noise, grid: 0, load: 0, winding: 0 }, hour, null, unit);
      reduced = step(reduced, { ...noise, grid: 0, load: 0, winding: 0 }, hour, { loadScale: 0.7 }, unit);
    }
    expect(reduced.load_pct).toBeLessThan(natural.load_pct);
    expect(reduced.winding_temp_c).toBeLessThan(natural.winding_temp_c);
  });

  it("raises insulation when maintenance is forced", () => {
    const treated = step(initial, noise, 3, { maintenanceForced: true }, unit);
    const withheld = step(initial, noise, 3, { maintenanceForced: false }, unit);
    expect(treated.insulation_health).toBeGreaterThan(withheld.insulation_health);
    expect(treated.cooling_efficiency).toBeGreaterThan(withheld.cooling_efficiency);
    expect(treated.oil_moisture_ppm).toBeLessThan(withheld.oil_moisture_ppm);
  });

  it("matches the Python parity rollouts", () => {
    const parity = JSON.parse(readFileSync("artifacts/parity.json", "utf8"));
    const staticUnit = { age: parity.static.age, loadBias: parity.static.load_bias };
    const plans: Record<string, Parameters<typeof step>[3]> = {
      baseline: {},
      load: { loadScale: 0.8 },
      voltage: { voltageSetpoint: 0.2 },
      maintenance: null,
    };
    for (const [name, states] of Object.entries(parity.cases) as Array<[string, TwinState[]]>) {
      let state = parity.initial as TwinState;
      states.forEach((expected, index) => {
        const intervention =
          name === "maintenance" ? (index === 0 ? { maintenanceForced: true } : {}) : plans[name];
        state = step(state, parity.noises[index], parity.startHour + index, intervention, staticUnit);
        expect(state.winding_temp_c).toBeCloseTo(expected.winding_temp_c, 8);
        expect(state.failure_probability).toBeCloseTo(expected.failure_probability, 8);
        expect(state.insulation_health).toBeCloseTo(expected.insulation_health, 8);
        expect(state.voltage_fluctuation_pct).toBeCloseTo(expected.voltage_fluctuation_pct, 8);
        expect(state.load_pct).toBeCloseTo(expected.load_pct, 8);
      });
    }
    expect(horizonFailureProbability([0, 0])).toBe(0);
  });
});
