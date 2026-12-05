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
- Guided demo at `/demo`: 6-hour inspect, load and cooling presets, budget search, and a computed explanation. Landing states data provenance that the repository can support

## Unverified, and therefore not shown as facts

- A public dataset referred to as AI4: no title, source URL, licence, or pipeline use is recorded in this repository
- Internship or company participation: no approved wording or evidence is in the repository
- Property tests for the assignment and the optimizer

## Verified

- `python -m unittest ai.tests.test_scm` passed
- `npm test` passed, including Python/TypeScript parity
- `npm run build` completed and prerendered every route
- Local requests to `/`, `/command`, `/causal`, `/simulate`, `/optimize`, `/lab`, and `/methodology` returned the expected copy

## Not done

- In-browser interaction pass (the browser tool was unavailable in this session)
- GitHub remote and Vercel deployment, which need the participant’s authenticated accounts
- Recorded demonstration video
