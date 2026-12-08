# Progress

## Done

- Structural assignment shared by Python and TypeScript
- 10 transformers × 1,680 hours, scenario files, data dictionary
- Logistic, random forest, and XGBoost comparison with a chronological split
- Lagged PC and NOTEARS, stability selection, skeleton scores
- G-computation, cluster bootstrap, oracle contrasts, verdicts
- Shared-noise simulator and budgeted grid optimizer
- Next.js routes for the landing page and six product views
- Command search, status and region filters, sensor board, series chart, and an in-budget plan that opens in the simulator
- Simulator presets, query-linked plans, metric switch, cost, and scenario download
- Optimizer scenario presets, cost split, and simulate links
- Operations panel for the Northbank shift: maintenance unavailable for six hours, load versus cooling on a labeled 24-hour horizon, and the in-budget plan when a target is infeasible
- Guided demo at `/demo`: 6-hour inspect, load and cooling presets, budget search, and a computed explanation. The budget result opens that same 6-hour plan in the simulator and links the separate 24-hour optimizer. Landing states data provenance that the repository can support
- Judge-facing README with the one-minute path, labelled metrics, and the claims this repository cannot support

## Unverified, and therefore not shown as facts

- A public dataset referred to as AI4: no title, source URL, licence, or pipeline use is recorded in this repository
- Internship or company participation: no approved wording or evidence is in the repository
- Property tests for the assignment and the optimizer

## Verified

- `python -m unittest ai.tests.test_scm` passed
- `npm test` passed, 10 tests, including Python/TypeScript parity
- `npm run build` completed and prerendered every route, including `/demo`
- The guided flow, both presets, the budget result, the 6-hour simulator handoff, and the 24-hour optimizer link were checked in the browser against the model output

## Not done

- Submission receipt and public sharing of the final deck and video

## Portfolio branch

- Added a TX-07 weekly discovery replay in the Causal lab, generated with lagged partial correlation on disjoint 168-hour windows.
- Linked the hosted competition demo and its measured policy comparison from the README.

## Investigation branch

- Guided demo compares a voltage clamp with a 15% load reduction under shared 6-hour shocks. The clamp moves voltage. The unrounded risk change stays below 1e-8. Load changes temperature and risk.
- Incident mode walks the committed TX-07 record from 168 hours, advances 24 hours, and refits a single-asset lagged partial correlation on the latest 168 visible hours. The structural optimizer is rerun at that hour with a held horizon, budget, target, lever set, and shock seed. Records after the cursor do not change the graph or the plan.
- `python -m ai.policy_holdout` writes `artifacts/policy-holdout.json`. On 40 fresh draws, frozen optimizer mean reduction was 3.530 percentage points, cooling heuristic 1.031, paired advantage 2.499 (Monte Carlo SE 0.065) on the ten fixed assets. Optimizer worse on 0 assets. This does not replace `artifacts/evaluation.json`.

## Verified on this branch

- `npm test`: 17 passed
- `python -m unittest ai.tests.test_scm ai.tests.test_policy_holdout`: 7 passed
- `npm run lint`: no warnings
- `npm run build`: 12 routes
- Two policy-holdout runs matched, and scoring did not call the optimizer
- Browser check of the production app: voltage clamp moved final-hour voltage from 1.90 to 8.00 with no measurable 6-hour risk change; load reduction reached 18.0% and −3.9 pp; advancing the incident moved the cutoff from 168 to 192 hours and changed the action; reset restored load 90% at 115 cr; the latest-hour budget search stayed infeasible at 7,673 cr with a +0.8 pp gap; the 24-hour optimizer deep link and the tighter infeasible case stayed inside their budgets; the evaluation page showed 3.530 pp, 1.031 pp, and a paired 2.499 pp. No page-level error overlay. Mobile width 390 px did not overflow the document.
