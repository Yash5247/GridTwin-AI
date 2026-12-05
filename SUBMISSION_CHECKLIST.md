# Submission checklist

## Product

- [x] Landing, command, causal lab, simulator, optimizer, evaluation, methodology
- [x] Built-in fleet, no upload required
- [x] CSV upload validates schema and scores complete rows
- [x] Correlation and structural effects shown together
- [x] Interventions change the assignment and downstream variables
- [x] Optimizer can return a plan and can return infeasible
- [x] Uncertainty and limitations are visible
- [x] Production build verified locally
- [ ] Deployed URL verified

## Evidence

- [x] `artifacts/evaluation.json` produced by `python -m ai.run_pipeline`
- [x] `artifacts/parity.json` for the TypeScript twin
- [x] Data dictionary and scenario files
- [x] `npm test` green after the latest artifact rewrite
- [x] `npm run build` green

## Submission package

- [x] README with the one-minute path, setup, and Vercel notes
- [x] Demo script, not a claim that a video exists
- [x] GitHub repository URL: https://github.com/Yash5247/GridTwin-AI
- [ ] Vercel deployment URL
- [ ] Demo video file, recorded from `DEMO_SCRIPT.md`
- [ ] Confirm the official challenge wording if a PDF is released

## Do not claim

- A recorded video, unless the file exists
- Real outage prevention or dollar savings
- That discovery proved the structural graph
- That a paid LLM produced the effects
