# GridTwin AI

From predicting failures to preventing them.

Challenge **SNH-AI-01 · CausalTwin**. GridTwin is a working causal digital twin for an overheating transformer. A predictive score says a failure window is likely. The twin tests what happens if load or cooling is changed, then searches for a plan inside a budget.

The fleet is synthetic. It is generated in this repository. It is not utility SCADA, and it is not a model of a real grid.

Repository: [https://github.com/Yash5247/GridTwin-AI](https://github.com/Yash5247/GridTwin-AI)

## One-minute judge path

Start the app, open [http://localhost:3000](http://localhost:3000), and follow the screen:

1. Read **Choose an intervention for an overheating transformer** and the **TX-07 · Peak-demand demo** panel.
2. Click **Start guided demo**.
3. Under Inspect, read the latest winding temperature and the 6-hour simulated baseline.
4. Click **Reduce load**, then **Improve cooling**. Both presets write real model inputs. The dashed line is the baseline. The amber line is the intervention. Both use six hours.
5. Click **Reset plan**, then **Reduce load** again.
6. Click **Find a plan within budget**. Read the planning-credit cost, the 6-hour outcome, and the remaining gap if the target is missed. Maintenance stays off for TX-07 because the crew is six hours away.
7. Click **Why this result?** Read the chain from the computed outputs, then open the causal lab and select voltage fluctuation. That signal can move with failure and still has no modelled intervention effect.

The exact click sequence is in `DEMO_SCRIPT.md`.

## Run the working model

Node.js 20 or newer. Python is not required to use the app. The committed artifacts already contain the fleet, the logistic model, and the evaluation.

```bash
npm install
npm test
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000). For a development server, use `npm run dev` instead of `npm run build` and `npm start`.

No API keys. See `.env.example`.

## What each number is

Keep these apart. They are different calculations.

| Label on screen | What it is | Where it comes from |
| --- | --- | --- |
| Predictive score | Chance of a failure inside a 24-hour window | Deployed logistic model. Test PR-AUC 0.674 on 3,120 synthetic test rows |
| Last-hour structural risk | The risk equation at the latest recorded hour | Structural assignment, not the logistic model |
| 6-hour simulated baseline | Chance of at least one structural failure over six hours if nothing changes | Browser twin, seed 704, 10 shared paths |
| Intervention change | Difference after a real edit to load or cooling, in percentage points and °C | Same shocks as that baseline |
| Budget search | Cheapest grid point inside the credit budget, or the best in-budget plan when the target is missed | Browser optimizer, seed 915, 8 paths, labelled horizon |
| Causal-lab verdict | Fleet association versus the structural effect | Offline study on the synthetic records |

Displayed timestamps are Indian Standard Time. Stored timestamps stay UTC. Costs on screen are planning credits. The specification file labels the same schedule as USD. That label is not a tariff.

Published study figures, copied from `artifacts/evaluation.json`:

| Check | Result |
| --- | --- |
| Fleet | 16,800 hourly rows, 10 transformers, seed 42 |
| Deployed predictor | Logistic regression, PR-AUC 0.674, ROC-AUC 0.777 |
| Discovery | Lagged PC selected by stability 0.679. Skeleton F1 0.529, recall 0.36 |
| Policies, 24-hour study | Prediction-only reduction 0. Causal optimizer mean reduction 0.034, mean cost 5,999 credits, 0 constraint violations |
| Uncertainty coverage | 0.8125 against a nominal 0.80 |

Do not replace these by hand. Regenerate them with `python -m ai.run_pipeline`.

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Start the guided demo, or read data and methods |
| `/demo` | Inspect TX-07, compare two interventions, search a 6-hour budget, then read why |
| `/command` | Fleet status, sensors, and a 24-hour in-budget plan |
| `/causal` | Structural graph, discovered graph, and the overlay |
| `/simulate` | Edit load, cooling, maintenance, or voltage and read the downstream change |
| `/optimize` | Set a target and a budget, including a request the model cannot meet |
| `/lab` | Evaluation tables and CSV upload |
| `/methodology` | Assumptions and limits |

Deep links keep the asset id. A simulator link also carries load, cooling, maintenance, voltage, and horizon. An optimizer link carries target, budget, and which levers are allowed.

## Stack

The browser is the product. Next.js evaluates the structural assignment, the logistic scorer, and the optimizer from committed JSON. Python runs only when you regenerate the study.

```text
ai/scm_spec.json     equations, costs, fleet, discovery thresholds
ai/scm.py            structural assignment
ai/run_pipeline.py   generate, train, discover, infer, evaluate
artifacts/*.json     fleet, model, evaluation, parity
lib/causal/step.ts   the same assignment, kept in parity with Python
app/                 guided demo and the six working views
```

## Regenerate the study

```bash
pip install -r requirements.txt
python -m ai.run_pipeline
python -m unittest ai.tests.test_scm
npm test
npm run build
```

The pipeline rewrites `data/`, `artifacts/`, and the public sample CSV. Rebuild the site after that so the app picks up the new JSON.

## Deploy

Connect this repository to Vercel and use `npm run build`. Do not add a Python service. There is no database and no paid API. A deployment URL is not claimed until that deploy has been opened in a browser.

## Limits

Discovery recall is 0.36, so most structural edges are not recovered. Observational intervals are wide because there are only ten transformers. A short intervention cannot return a badly damaged unit to a near-zero risk. The product shows the missed target and the best plan still inside the budget.

## Do not claim

- A public dataset named AI4. This repository does not record its title, source URL, licence, or any use in training or evaluation.
- An internship, an employer dataset, or a company validation.
- That planning credits are a tariff, or that the twin prevented a real outage.
- That discovery proved the structural graph, or that a language model produced the effects.
