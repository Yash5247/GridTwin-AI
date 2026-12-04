# Evaluation

All figures below are copied from the latest `python -m ai.run_pipeline` run (seed 42, 16,800 rows). Do not replace them by hand.

## Prediction, chronological test window

| Model | PR-AUC | ROC-AUC | F1 | Precision | Recall |
| --- | --- | --- | --- | --- | --- |
| Logistic regression (deployed) | 0.674 | 0.777 | 0.622 | 0.666 | 0.583 |
| Random forest | 0.491 | 0.682 | 0.541 | 0.464 | 0.648 |
| XGBoost | 0.446 | 0.646 | 0.518 | 0.403 | 0.724 |

Logistic regression is selected because it has the highest test PR-AUC. The positive class is uncommon; accuracy is not the selection metric.

## Discovery

Method selection uses mean pairwise Jaccard stability across transformers. Ground-truth skeleton scores are reported after that choice.

| Method | Stability | Precision | Recall | F1 | SHD |
| --- | --- | --- | --- | --- | --- |
| Lagged PC (selected) | 0.679 | 1.00 | 0.36 | 0.529 | 16 |
| Linear NOTEARS | 0.660 | 1.00 | 0.24 | 0.387 | 19 |

Recall of 0.36 means most structural edges are not recovered. The product shows that gap in the overlay instead of forcing a complete directed graph.

## Effects

| Contrast | Unadjusted | Adjusted point | Oracle structural | Verdict |
| --- | --- | --- | --- | --- |
| Maintenance | +0.300 | −0.119 | −0.017 | Confounded association |
| High voltage | +0.080 | +0.023 | 0.000 | Correlated, not causal |
| High load | +0.510 | +0.140 | +0.187 | Insufficient evidence (interval covers 0) |
| Low cooling | +0.676 | +0.275 | +0.008 | Mixed evidence |

Mean absolute gap between the adjusted estimate and the structural contrast: 0.109. Part of that gap is estimand mismatch: the cooling oracle is a one-shot restoration, while the observational contrast compares chronically different cooling states. Bootstrap intervals use ten transformer clusters and are wide, especially for rare maintenance.

## Policies

Same final states, 24-hour horizon, shared shocks, budget $8,000. The target for each unit is 80% of its own baseline horizon risk.

| Policy | Mean risk reduction | Mean cost | Units meeting target |
| --- | --- | --- | --- |
| Prediction only | 0 | $0 | 0 |
| Correlation heuristic (improve cooling by 0.10) | 0.0095 | $5,600 | 0 |
| Causal grid, best in-budget plan | 0.0343 | $5,999 | 1 |

The 20% relative reduction is strict for a 24-hour horizon. The optimizer still reduces risk more than the correlation heuristic inside the same budget. A separate designed case (target 0.005, budget $300, almost no controls) is infeasible.

## Other checks

- p10–p90 band coverage on held-out structural draws: 0.812 versus a nominal 0.80
- Mean absolute deviation of one shared-noise load counterfactual from a 30-draw mean: see `counterfactual.meanAbsoluteDeviation` in the artifact
- Python structural rollout latency: about 0.10 ms
- Constraint violations among plans marked feasible: 0
