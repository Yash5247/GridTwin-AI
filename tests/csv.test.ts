import { describe, expect, it } from "vitest";
import { validateCsv } from "@/lib/validation/csv";

const header =
  "transformer_id,timestamp,load_pct,ambient_temp_c,winding_temp_c,oil_temp_c,cooling_efficiency,oil_moisture_ppm,insulation_health,voltage_fluctuation_pct,equipment_age_years,grid_stress,maintenance_event,cooling_degradation,overload_event,failure_event,failure_probability";

describe("csv validation", () => {
  it("accepts a complete row and scores it", () => {
    const csv = `${header}\nTX-01,2024-01-01T00:00:00Z,70,22,64,50,0.9,11,90,1.2,10,0.1,0,0,0,0,0.01\n`;
    const report = validateCsv(csv);
    expect(report.valid).toBe(true);
    expect(report.rows).toBe(1);
    expect(report.scoredRows).toBe(1);
    expect(report.meanPredictedRisk).not.toBeNull();
  });

  it("reports a missing column and a bad timestamp", () => {
    const csv = "transformer_id,timestamp,load_pct\nTX-01,not-a-date,70\n";
    const report = validateCsv(csv);
    expect(report.valid).toBe(false);
    expect(report.missingColumns).toContain("winding_temp_c");
    expect(report.badTimestamps).toBe(1);
  });

  it("counts an out-of-range sensor and a duplicate key", () => {
    const row = "TX-01,2024-01-01T00:00:00Z,400,22,64,50,0.9,11,90,1.2,10,0.1,0,0,0,0,0.01";
    const report = validateCsv(`${header}\n${row}\n${row}\n`);
    expect(report.outOfRange.load_pct).toBe(2);
    expect(report.duplicateKeys).toBe(1);
  });
});
