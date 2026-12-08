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
