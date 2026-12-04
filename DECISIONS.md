# Decisions

## D1 — Browser twin, offline Python

A persistent FastAPI service would not fit a reliable free-tier deployment. Python generates data and the study. TypeScript runs the interactive twin. `tests/step.test.ts` checks explicit-noise parity against `artifacts/parity.json`.

## D2 — Logistic regression is the deployed predictor

It won on test PR-AUC in the executed study and its coefficients ship as JSON. Random forest and XGBoost remain in the evaluation lab. Accuracy is not the selection metric.

## D3 — Discovery method is chosen by stability

`ai/scm_spec.json` freezes the partial-correlation thresholds. Ground-truth precision, recall, F1, and structural Hamming distance are reported after selection. Lagged PC and linear NOTEARS are both retained in the artifact.

## D4 — The twin does not pretend discovery produced it

The simulator integrates the structural equations. The causal lab can show the discovered graph, the structural graph, or their overlay. Missed and extra edges stay visible.

## D5 — Optimizer is an exhaustive grid

The decision space is three controls at a coarse step size. An exhaustive grid is auditable. SciPy differential evolution is an offline cross-check on Northbank. Plans outside the budget are not described as the best in-budget plan.

## D6 — First calibration was revised before the published run

An early generator made hourly failure probabilities too small, and maintenance was frequent enough to erase cooling differences before the test window. Equation coefficients in `ai/scm_spec.json` were revised so distressed and healthy units separate and so interventions move the structural risk. The artifacts in the repository come from the pipeline after that revision. Thresholds for discovery were not retuned against the ground-truth score.

## D7 — Benchmark target is relative

An absolute 0.08 horizon-risk target is not reachable in 24 hours for a badly damaged unit, because insulation does not recover that fast. The study target is 80% of each unit’s own baseline. The product still lets a judge type an absolute target, and a designed impossible case remains in the artifact.

## D8 — No external language model

Explanations interpolate computed quantities. They do not add edges or effects.
