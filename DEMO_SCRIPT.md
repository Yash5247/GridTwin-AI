# Demo script

Provisional length: 3 minutes. No video file is in the repository. Record the screen after `npm run dev`, with the browser at a 1440×900 window. Use the deterministic Northbank path: seed 704 in the browser. Spoken figures should be read off the screen, because the Monte Carlo band moves slightly with the draw count on each page.

## Setup

1. Start at `/`.
2. Keep the network tab closed. Everything is local.
3. If a control does not move a number, stop and fix it before recording. Do not describe a static card as a simulation.

## 0:00–0:20 — Problem

Say: predicting that a transformer may fail does not tell an operator which physical lever to pull. A correlated alarm can be the wrong knob.

Show the three cards under the headline.

## 0:20–0:40 — Product

Say: GridTwin is a structural twin. The number on the right is recomputed from the assignment when load changes. The fleet is synthetic.

Drag the landing slider and point at the winding-temperature sentence.

## 0:40–1:10 — Causal lab

Open Causal lab. Stay on Structural. Click Voltage fluctuation and read the trap note. Switch to Overlay and point at a green recovered edge and a red missed edge. Scroll to the table. Read the voltage row: the unadjusted association is positive and the structural oracle is zero. Read the maintenance row: the unadjusted sign and the structural sign disagree because maintenance is assigned to units that are already in poor condition.

## 1:10–1:45 — Simulator

Open `/simulate?unit=TX-07`. Reset. Turn on “Clamp voltage fluctuation” only. Point at the small risk reduction. Turn the clamp off, set load reduction to 15%, and point at the winding chart and the larger risk reduction. Say that both runs share shocks, so the difference is the mechanism, not a new weather draw.

## 1:45–2:15 — Optimizer

Open Optimizer on Northbank. Set the target to 8% and the budget to $8,000. Read the infeasible result and the best plan that does fit the budget. Raise the target until a plan appears. Point at the cost and the risk band. Say the search refuses a promise the 24-hour physics cannot keep.

## 2:15–2:40 — Evaluation

Open Evaluation. Show the model table, the discovery F1, and the benchmark chart. Say the prediction-only policy does not change a mechanism, and the correlation heuristic is the cooling action chosen by absolute correlation. Read the coverage and the latency from the Interventions tab. Do not add a dollar savings claim.

## 2:40–3:00 — Close

Say: the twin is a synthetic research prototype. Discovery is incomplete, intervals from ten assets are wide, and the structural model is not a certified transformer model. The useful distinction is that the system can decline a lever and decline an impossible target.

## Capture checklist

- Landing slider moves both risk numbers.
- Causal overlay is visible.
- Voltage-only simulation is near zero; load simulation is not.
- Optimizer infeasible state is readable.
- Evaluation chart matches `artifacts/evaluation.json`.
