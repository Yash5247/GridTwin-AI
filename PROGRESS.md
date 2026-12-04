# Progress

## Done

- Structural assignment shared by Python and TypeScript
- 10 transformers × 1,680 hours, scenario files, data dictionary
- Logistic, random forest, and XGBoost comparison with a chronological split
- Lagged PC and NOTEARS, stability selection, skeleton scores
- G-computation, cluster bootstrap, oracle contrasts, verdicts
- Shared-noise simulator and budgeted grid optimizer
- Next.js routes for the landing page and six product views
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

## Operations UI

- Reworked the landing page around the interactive Northbank scenario. Updated product navigation, fleet selection, and telemetry styling. Winding temperature and load now use separate labeled axes.
