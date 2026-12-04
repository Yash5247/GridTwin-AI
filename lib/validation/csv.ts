import { z } from "zod";
import { scoreFailure } from "@/lib/prediction/score";
import type { TwinState } from "@/lib/causal/step";

const REQUIRED = [
  "transformer_id",
  "timestamp",
  "load_pct",
  "ambient_temp_c",
  "winding_temp_c",
  "oil_temp_c",
  "cooling_efficiency",
  "oil_moisture_ppm",
  "insulation_health",
  "voltage_fluctuation_pct",
  "equipment_age_years",
  "grid_stress",
  "maintenance_event",
  "cooling_degradation",
  "overload_event",
  "failure_event",
  "failure_probability",
] as const;

const RANGES: Record<string, [number, number]> = {
  load_pct: [0, 150],
  ambient_temp_c: [-20, 60],
  winding_temp_c: [0, 200],
  oil_temp_c: [0, 180],
  cooling_efficiency: [0, 1],
  oil_moisture_ppm: [0, 80],
  insulation_health: [0, 100],
  voltage_fluctuation_pct: [-5, 20],
  equipment_age_years: [0, 80],
  grid_stress: [-8, 8],
  maintenance_event: [0, 1],
  cooling_degradation: [0, 1],
  overload_event: [0, 1],
  failure_event: [0, 1],
  failure_probability: [0, 1],
};

export type QualityReport = {
  valid: boolean;
  rows: number;
  columns: string[];
  missingColumns: string[];
  unknownColumns: string[];
  missingByColumn: Record<string, number>;
  outOfRange: Record<string, number>;
  badTimestamps: number;
  duplicateKeys: number;
  outOfOrder: number;
  scoredRows: number;
  skippedForScoring: number;
  meanPredictedRisk: number | null;
  medianImputedMeanRisk: number | null;
  imputationShift: number | null;
  errors: string[];
};

function parseLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (char === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else current += char;
  }
  cells.push(current.trim());
  return cells;
}

export function validateCsv(text: string): QualityReport {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim().length > 0);
  const errors: string[] = [];
  if (lines.length < 2) {
    return emptyReport(["The file needs a header and at least one data row."]);
  }
  const header = parseLine(lines[0]).map((cell) => cell.trim());
  const missingColumns = REQUIRED.filter((column) => !header.includes(column));
  const unknownColumns = header.filter((column) => !REQUIRED.includes(column as (typeof REQUIRED)[number]) && column !== "transformer_name" && column !== "substation" && column !== "region" && column !== "kv" && column !== "hour_index");
  if (missingColumns.length) errors.push(`Missing columns: ${missingColumns.join(", ")}`);
  const missingByColumn: Record<string, number> = {};
  const outOfRange: Record<string, number> = {};
  header.forEach((column) => {
    missingByColumn[column] = 0;
    if (RANGES[column]) outOfRange[column] = 0;
  });
  let badTimestamps = 0;
  let duplicateKeys = 0;
  let outOfOrder = 0;
  const seen = new Set<string>();
  const lastHour = new Map<string, number>();
  const records: Array<Record<string, string>> = [];

  for (const line of lines.slice(1, 5001)) {
    const cells = parseLine(line);
    const record: Record<string, string> = {};
    header.forEach((column, index) => {
      record[column] = cells[index] ?? "";
      if ((cells[index] ?? "").trim() === "") missingByColumn[column] += 1;
    });
    records.push(record);
    const stamp = Date.parse(record.timestamp ?? "");
    if (Number.isNaN(stamp)) badTimestamps += 1;
    const key = `${record.transformer_id}|${record.timestamp}`;
    if (seen.has(key)) duplicateKeys += 1;
    seen.add(key);
    const hour = stamp;
    const previous = lastHour.get(record.transformer_id);
    if (previous != null && !Number.isNaN(hour) && hour < previous) outOfOrder += 1;
    if (!Number.isNaN(hour)) lastHour.set(record.transformer_id, hour);
    for (const [column, range] of Object.entries(RANGES)) {
      const raw = record[column];
      if (!raw) continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < range[0] || value > range[1]) outOfRange[column] += 1;
    }
  }
  if (lines.length - 1 > 5000) errors.push("Only the first 5,000 data rows were validated in the browser.");
  if (badTimestamps) errors.push(`${badTimestamps} timestamps could not be parsed.`);

  const score = scoreRecords(records);
  const schema = z.object({ rows: z.number().positive() });
  if (!schema.safeParse({ rows: records.length }).success) errors.push("No data rows.");

  return {
    valid: errors.length === 0 && missingColumns.length === 0,
    rows: records.length,
    columns: header,
    missingColumns,
    unknownColumns,
    missingByColumn,
    outOfRange,
    badTimestamps,
    duplicateKeys,
    outOfOrder,
    ...score,
    errors,
  };
}

function emptyReport(errors: string[]): QualityReport {
  return {
    valid: false,
    rows: 0,
    columns: [],
    missingColumns: [],
    unknownColumns: [],
    missingByColumn: {},
    outOfRange: {},
    badTimestamps: 0,
    duplicateKeys: 0,
    outOfOrder: 0,
    scoredRows: 0,
    skippedForScoring: 0,
    meanPredictedRisk: null,
    medianImputedMeanRisk: null,
    imputationShift: null,
    errors,
  };
}

const SCORE_FIELDS = [
  "load_pct",
  "ambient_temp_c",
  "winding_temp_c",
  "oil_temp_c",
  "cooling_efficiency",
  "oil_moisture_ppm",
  "insulation_health",
  "voltage_fluctuation_pct",
  "grid_stress",
  "maintenance_event",
  "overload_event",
  "cooling_degradation",
] as const;

function scoreRecords(records: Array<Record<string, string>>) {
  if (!records.length || !("load_pct" in records[0])) {
    return { scoredRows: 0, skippedForScoring: records.length, meanPredictedRisk: null, medianImputedMeanRisk: null, imputationShift: null };
  }
  const medians: Record<string, number> = {};
  for (const field of SCORE_FIELDS) {
    const values = records.map((record) => Number(record[field])).filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
    medians[field] = values.length ? values[Math.floor(values.length / 2)] : 0;
  }
  let completeSum = 0;
  let completeCount = 0;
  let imputedSum = 0;
  let imputedCount = 0;
  let skipped = 0;
  for (const record of records.slice(0, 2000)) {
    const age = Number(record.equipment_age_years);
    if (!Number.isFinite(age)) {
      skipped += 1;
      continue;
    }
    const raw: Record<string, number> = {};
    let missing = false;
    for (const field of SCORE_FIELDS) {
      const value = Number(record[field]);
      if (!Number.isFinite(value)) missing = true;
      raw[field] = Number.isFinite(value) ? value : medians[field];
    }
    const state = raw as unknown as TwinState;
    const imputed = scoreFailure(state, age);
    imputedSum += imputed;
    imputedCount += 1;
    if (missing) skipped += 1;
    else {
      completeSum += imputed;
      completeCount += 1;
    }
  }
  const meanPredictedRisk = completeCount ? completeSum / completeCount : null;
  const medianImputedMeanRisk = imputedCount ? imputedSum / imputedCount : null;
  return {
    scoredRows: completeCount,
    skippedForScoring: skipped,
    meanPredictedRisk,
    medianImputedMeanRisk,
    imputationShift: meanPredictedRisk != null && medianImputedMeanRisk != null ? medianImputedMeanRisk - meanPredictedRisk : null,
  };
}
