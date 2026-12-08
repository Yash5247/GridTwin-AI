# Hackathon requirements

Weights from the [official judging rules](https://snh.hiringspectov.com/rules/).

| Priority | Weight |
| --- | --- |
| Technical implementation | 25% |
| Innovation and originality | 20% |
| Problem solving and impact | 20% |
| User experience | 15% |
| Scalability and feasibility | 10% |
| Presentation and demo | 10% |

The [CausalTwin brief](https://snh.hiringspectov.com/tracks/ai/) asks for a causal representation that updates as observations arrive.

## Traceability

| # | Requirement | Implementation | Files | Check |
| --- | --- | --- | --- | --- |
| 1 | Multivariate time-series ingestion | 16,800 hourly rows, CSV schema, browser validator | `ai/generate.py`, `lib/validation/csv.ts`, `data/transformer_operations.csv` | Pipeline row count; upload a sample |
| 2 | Maintenance and operational events | Maintenance, overload, failure, cooling degradation | `data/maintenance_events.csv`, command events list | Open Command, select Northbank |
| 3 | Causal discovery | Lagged PC and NOTEARS | `ai/discover.py`, Causal lab | Evaluation → Discovery |
| 4 | Correlation versus causal effect | Unadjusted, adjusted, oracle columns and verdicts | `ai/infer.py`, `ai/evaluate.py`, Causal lab | Voltage row and maintenance row |
| 5 | What-if intervention | Load, cooling, maintenance, voltage clamp | `app/(product)/simulate/page.tsx` | Move sliders; risk changes |
| 6 | Downstream consequences | Temperature, moisture, insulation, risk deltas | `lib/causal/simulate.ts` | Simulator delta list |
| 7 | Minimum-cost intervention | Grid search, budget, infeasibility | `lib/causal/optimize.ts`, Optimizer page | Set an impossible target |
| 8 | Interactive causal graph | Pan, zoom, select, three modes | `app/(product)/causal/page.tsx` | Drag and click a node |
| 9 | Uncertainty | Percentile bands, bootstrap intervals, coverage | Simulator, Causal lab, Evaluation | Read the band and the CI |
| 10 | Explainable recommendation | Text from computed outputs | `lib/causal/explain.ts` | Simulator and Optimizer paragraphs |
| 11 | Functional demonstration dataset | Built-in fleet plus downloadable sample | `artifacts/fleet.json`, `public/demo/` | Use the app with no upload |
| 12 | Quantitative evaluation | Prediction, discovery, intervention error, policy comparison, latency, coverage | `artifacts/evaluation.json`, Evaluation page | Confirm figures match the artifact |
| 13 | Suspicious signal versus actionable load | Shared-shock voltage clamp and 15% load reduction on the guided demo | `lib/causal/contrast.ts`, `/demo` | Click Test voltage vs load |
| 14 | Incident replay without lookahead | 168-hour window, 24-hour advance, structural plan at the visible hour | `lib/causal/incident.ts`, `lib/causal/window-screen.ts` | Advance, then reset |
| 15 | Out-of-sample policy test | Frozen plans scored on disjoint draws | `ai/policy_holdout.py`, `artifacts/policy-holdout.json`, Evaluation page | `python -m ai.policy_holdout` |
| 13 | Update discovered relationships over time | Offline replay of ten weekly TX-07 fits. Uploaded CSVs only enter the prediction workflow. | `ai/replay.py`, Causal lab | Select Discovered and compare weeks |

## Innovation mapping

| Pillar | Where it is real |
| --- | --- |
| A. Correlation versus causation | Voltage has a positive unadjusted association and a zero structural effect. Maintenance’s unadjusted sign disagrees with the structural sign. |
| B. Causal digital twin | `step` updates variables in assignment order, including lags. |
| C. Counterfactuals | One shared shock path versus the mean of several paths. Both are labeled. |
| D. Minimum intervention | Cheapest feasible grid point, or an explicit infeasible result. |
| E. Uncertainty | Intervals, assumptions, and the sentence that evidence can be insufficient. |
