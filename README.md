# GridTwin AI

**Which sensor looks suspicious, and what happens if the operator acts on it?** TX-07 is an overheating synthetic transformer. Voltage moves with failure in the historical record. Clamping that reading is not the same thing as reducing load. The operator also has a budget, a risk target, and a crew that cannot arrive for six hours.

[Start the local investigation](http://localhost:3000/demo?unit=TX-07) · [Evaluation page](http://localhost:3000/lab) · [90-second script](DEMO_SCRIPT.md)

The hosted competition demo at [grid-twin-ai.vercel.app/demo](https://grid-twin-ai.vercel.app/demo) is the `main` branch. It includes the guided demo, simulator, optimizer, and causal lab. It does not include **Test voltage vs load**, the judge-controlled incident, or the fresh-draw policy test. Those require this branch.

![TX-07 investigation: voltage clamp beside the load reduction](docs/tx07-investigation.png)

## One measured result

On fresh 24-hour simulations of the ten fixed assets, a plan chosen on 8 planning draws and then frozen reduced mean structural risk by **3.530 percentage points**. The cooling heuristic, an increase of 0.10, reduced it by **1.031 percentage points**. The paired advantage was **2.499 percentage points**, with a Monte Carlo standard error of **0.065 percentage points**. The optimizer was worse on **0 of 10** assets, and **1 of 10** met its frozen target. Mean costs were 5,831 and 5,600 planning credits. This interval is simulation noise on these ten assets, not a claim about a larger fleet. Regenerate it with `python -m ai.policy_holdout`. It does not replace the published in-sample study, where the same style of optimizer reduced risk by 3.43 percentage points. [Fresh-draw artifact](artifacts/policy-holdout.json) · [Published study](artifacts/evaluation.json)

High voltage fluctuation had an unadjusted **7.96 percentage point** association with a 24-hour failure indicator on the chronological test split (3,120 rows, exposure at or above the training median of 1.18). The structural oracle for a voltage intervention is 0. On the latest TX-07 state, the 6-hour shared-shock test moves the voltage reading and leaves the unrounded 6-hour risk without a measurable change, below 1e-8. A 15% load reduction changes winding temperature and risk.

## Try the two-minute path

1. Click **Start TX-07 investigation**.
2. Click **Inspect the incident**, then **Test voltage vs load**.
3. Click **Advance 24 hours**, then **Reset incident**.
4. Click **Find a plan within budget** for the latest committed hour.

The causal lab still has the offline weekly replay under **Discovered**. That Python fit is separate from the browser screen.

[Demo script](DEMO_SCRIPT.md) · [Official CausalTwin brief](https://snh.hiringspectov.com/tracks/ai/)

## Run the working model

Node.js 20 or newer. Python is not required to use the app. The committed artifacts already contain the fleet, the logistic model, and the evaluation.

```bash
npm ci
npm test
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000). For a development server, use `npm run dev` instead of `npm run build` and `npm start`.

No API keys. See `.env.example`.

## Reading the results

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
python -m ai.policy_holdout
python -m unittest ai.tests.test_scm ai.tests.test_policy_holdout
npm test
npm run build
```

`python -m ai.policy_holdout` rewrites only `artifacts/policy-holdout.json`. The same configuration reproduces the substantive summary. It does not refit the published benchmark.

The pipeline rewrites `data/`, `artifacts/`, and the public sample CSV. Rebuild the site after that so the app picks up the new JSON.

## Deploy

Connect this repository to Vercel and use `npm run build`. Do not add a Python service. There is no database and no paid API. The public demo links above open the deployed competition version.

## Limits

Discovery recall is 0.36, so most structural edges are not recovered. Observational intervals are wide because there are only ten transformers. A short intervention cannot return a badly damaged unit to a near-zero risk. The product shows the missed target and the best plan still inside the budget.


The weekly graph replay is a bounded offline demonstration of graph updates. Run `python -m ai.replay` to refit the ten windows from the committed CSV. The browser reads the saved fits. Incoming CSV uploads support validation and prediction.
