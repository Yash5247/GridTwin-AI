"use client";

import { useMemo, useState } from "react";
import { CONTRAST_SEED_SALT, compareVoltageAndLoad, riskChangeText } from "@/lib/causal/contrast";
import type { TwinState, UnitStatic } from "@/lib/causal/step";
import { evaluation } from "@/lib/fleet";
import holdout from "@/artifacts/policy-holdout.json";
import { formatPercent } from "@/lib/format";

export function VoltageContrast({
  initial,
  unit,
  startHour,
  unitId,
}: {
  initial: TwinState;
  unit: UnitStatic;
  startHour: number;
  unitId: string;
}) {
  const [open, setOpen] = useState(false);
  const result = useMemo(
    () => (open ? compareVoltageAndLoad({ initial, unit, startHour, unitId }) : null),
    [open, initial, unit, startHour, unitId],
  );
  const effect = evaluation.effects.find((item) => item.id === "high_voltage");
  const note = holdout.voltageAssociation;

  return (
    <section className="mt-4" aria-labelledby="voltage-test-heading">
      <h2 id="voltage-test-heading" className="text-lg">Test the suspicious signal</h2>
      <button type="button" className="choice mt-2" aria-pressed={open} onClick={() => setOpen(true)}>
        Test voltage vs load
      </button>
      <p className="mt-2 text-sm text-muted">
        Three actions, {unitId}, identical shocks, final hour of a 6-hour structural run. The clamp is a valid setpoint of 8, inside the model range of −2 to 12.
      </p>
      {result && (
        <div className="panel rise-in mt-3 p-4" aria-live="polite">
          <div className="grid gap-3 md:grid-cols-3">
            {result.rows.map((row) => (
              <article key={row.id} className="border border-line p-3">
                <h3 className="text-sm">{row.label}</h3>
                <dl className="mt-2 space-y-1 text-sm">
                  <div className="flex justify-between gap-3"><dt>Final-hour voltage</dt><dd className="mono">{row.finalVoltage.toFixed(2)}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Final-hour winding</dt><dd className="mono">{row.finalWinding.toFixed(1)}°C</dd></div>
                  <div className="flex justify-between gap-3"><dt>6-hour failure risk</dt><dd className="mono">{formatPercent(row.horizonRisk)}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Risk vs no action</dt><dd className="mono text-right">{row.id === "none" ? "reference" : Math.abs(row.riskChange) < 1e-8 ? "No measurable change" : riskChangeText(row.riskChange)}</dd></div>
                </dl>
              </article>
            ))}
          </div>
          <p className="mt-3 text-sm leading-6">
            {result.voltageMoved
              ? "The voltage clamp changed the final-hour voltage reading."
              : "The voltage clamp did not move the final-hour reading by a meaningful amount."}
            {" "}
            {result.voltageRiskUnchanged
              ? "The unrounded 6-hour risk is not measurably different from no action, so this is not stated as exact equality."
              : `The unrounded risk change for the clamp is ${result.rows[1].riskChange.toExponential(2)}.`}
            {" "}
            The load reduction uses load scale 0.85 on every hour and changes winding temperature and 6-hour risk. Salt {CONTRAST_SEED_SALT}, {result.draws} shared paths.
          </p>
          {effect && (
            <p className="mt-3 text-sm leading-6 text-muted">
              Historical association, separate from this test. {note.population} Exposure: {note.exposure} ({note.trainingMedianVoltage.toFixed(2)}). Outcome: {note.outcome}. Test rows {note.testRows.toLocaleString("en-IN")} ({note.exposedRows.toLocaleString("en-IN")} exposed). Unadjusted difference in that 24-hour failure indicator: {((effect.unadjustedRiskDifference ?? 0) * 100).toFixed(2)} percentage points. Adjusted estimate {((effect.adjusted.estimate ?? 0) * 100).toFixed(2)} percentage points. Structural oracle {effect.oracle.estimate.toFixed(1)}. Verdict: {effect.verdict}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
