# AGENTS.md

Read these files before changing GridTwin AI:

1. `PROJECT_CONTEXT.md` — product objective and non-negotiable boundaries
2. `HACKATHON_REQUIREMENTS.md` — requirement traceability
3. `ARCHITECTURE.md` — runtime split and module boundaries
4. `DECISIONS.md` — choices that should not be casually reversed
5. `PROGRESS.md` — what already works

Then read `EVALUATION.md` before changing metrics, model selection, or anything shown as a benchmark.

## Rules for future changes

- Do not replace the causal twin with a chatbot, a static dashboard, or a feature-importance story.
- Do not present SHAP, permutation importance, or predictive coefficients as causal effects.
- Do not invent benchmark numbers. Metrics in the UI come from `artifacts/evaluation.json`, produced by `python -m ai.run_pipeline`.
- Keep `lib/causal/step.ts` in parity with `ai/scm.py`. If you change an equation, change both and rerun `npm test`.
- The browser is the deployment runtime. Do not add a required FastAPI service, paid API, or database.
- The dataset is synthetic. Do not describe it as utility SCADA.
- Update `PROGRESS.md` after a milestone and update the traceability matrix if a requirement moves.
- Do not delete a working page or silent-fail a control. Every visible control must change computed state.
