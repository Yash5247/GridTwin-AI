import { describe, expect, it } from "vitest";
import { actionKey, buildIncident, heldTarget, nextVisible, tx07Series } from "@/lib/causal/incident";
import { screenWindow } from "@/lib/causal/window-screen";
import week1 from "./fixtures/tx07-week1-edges.json";

describe("TX-07 incident", () => {
  const target = heldTarget(tx07Series);

  it("matches the offline lagged PC edges on the first 168 hours", () => {
    const screen = screenWindow(tx07Series.slice(0, 168));
    const keys = screen.edges
      .map((edge) => [edge.source, edge.target, edge.lag, edge.directed])
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
    expect(keys).toEqual(week1);
  });

  it("does not let records after the cursor change the graph, state, or plan", () => {
    const visible = 192;
    const original = buildIncident(tx07Series, visible, target);
    const mutated = tx07Series.map((row, index) =>
      index >= visible ? { ...row, load_pct: 15, winding_temp_c: 40, voltage_fluctuation_pct: -1, failure_probability: 0.9 } : row,
    );
    const after = buildIncident(mutated, visible, target);
    expect(after.latest).toEqual(original.latest);
    expect(after.screen.edges).toEqual(original.screen.edges);
    expect(actionKey(after.plan)).toBe(actionKey(original.plan));
    expect(after.advice.baseline.meanRisk).toBe(original.advice.baseline.meanRisk);
  });

  it("resets to the initial window and stops at the end of the record", () => {
    const initial = buildIncident(tx07Series, 168, target);
    const advanced = buildIncident(tx07Series, nextVisible(168), target);
    const reset = buildIncident(tx07Series, 168, target);
    expect(advanced.visibleHours).toBe(192);
    expect(actionKey(reset.plan)).toBe(actionKey(initial.plan));
    expect(reset.screen.edges).toEqual(initial.screen.edges);
    expect(nextVisible(tx07Series.length)).toBe(tx07Series.length);
    const end = buildIncident(tx07Series, tx07Series.length, target);
    expect(end.atEnd).toBe(true);
  });

  it("returns the same recommendation for the same inputs", () => {
    const left = buildIncident(tx07Series, 216, target);
    const right = buildIncident(tx07Series, 216, target);
    expect(actionKey(left.plan)).toBe(actionKey(right.plan));
    expect(left.advice.baseline.meanRisk).toBe(right.advice.baseline.meanRisk);
    expect(left.screen.edges).toEqual(right.screen.edges);
  });

  it("reports insufficient data and ignores a constant variable", () => {
    expect(screenWindow(tx07Series.slice(0, 10)).status).toBe("insufficient");
    const constant = tx07Series.slice(0, 168).map((row) => ({ ...row, grid_stress: 1.5 }));
    const screen = screenWindow(constant);
    expect(screen.constantVariables).toContain("grid_stress");
    expect(screen.edges.some((edge) => edge.source === "grid_stress" || edge.target === "grid_stress")).toBe(false);
  });
});
