# Architecture

Vercel’s free tier cannot host a long-running Python worker. Training, discovery, and the offline benchmark therefore run once on a developer machine. The deployed Next.js app loads the resulting JSON and evaluates the structural assignment, the logistic scorer, and the optimizer in TypeScript.

```text
ai/scm_spec.json          frozen equations, costs, fleet, discovery thresholds
ai/scm.py                 structural assignment
ai/run_pipeline.py        generate, train, discover, infer, evaluate
artifacts/*.json          fleet, model, evaluation, parity
lib/causal/step.ts        the same assignment
lib/causal/simulate.ts    shared-noise rollouts
lib/causal/optimize.ts    exhaustive grid inside budget and risk constraints
app/                      command, causal lab, simulator, optimizer, evaluation, method
```

## Modules

1. Ingestion — Python writes the canonical CSV. The browser validates uploads with `lib/validation/csv.ts` and scores complete rows with the exported logistic model. Missing rows are dropped from the complete-case score and compared with a median-imputed score.
2. Prediction — logistic regression, random forest, and XGBoost. Test metrics use a chronological split. The deployed model is logistic regression.
3. Discovery — lagged partial correlation and linear NOTEARS. Selection uses cross-transformer skeleton stability, not ground-truth F1.
4. Inference — logistic g-computation, cluster bootstrap intervals, leave-one-confounder refits, and structural oracle contrasts with shared noise.
5. Simulation — mechanism edits, not dashboard rescaling. Load is sustained. Cooling and maintenance are one-shot and then persist through the dynamics.
6. Optimization — discrete grid. Infeasible requests are reported with the best plan that respects the budget.
7. Explanation — template text filled with the numbers just computed.
8. Incident screen — `lib/causal/window-screen.ts` refits a single-asset lagged partial correlation on the latest 168 visible TX-07 hours. It does not select the optimizer plan. The offline weekly replay in `artifacts/discovery-replay.json` stays available for comparison.
9. Policy holdout — `python -m ai.policy_holdout` freezes a plan on planning draws and scores it on disjoint evaluation draws. The result is `artifacts/policy-holdout.json`, separate from `artifacts/evaluation.json`.

## Identification assumptions

- The live twin propagates the known structural assignment because the fleet is synthetic and the assignment is the ground truth.
- Observational estimates use the backdoor sets documented on each effect. They are not the same estimand as every oracle contrast.
- Voltage fluctuation has no structural children in the failure path. Clamping it is the correlation trap.
- Maintenance is assigned from lagged health, so the unadjusted association is confounded by indication.

## Deployment

`next build` produces a static-capable App Router site. Artifacts are imported at build time. No environment secrets are required. See `.env.example`.
