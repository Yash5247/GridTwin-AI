# GridTwin AI

**Which intervention would help an overheating transformer, and how much would it cost?** GridTwin uses a synthetic fleet to compare load reduction, cooling and maintenance under the same simulated disturbances. An operator can inspect the downstream temperature and risk, set a budget, and see when even the best affordable plan misses the target.

[Try the deployed TX-07 demo](https://grid-twin-ai.vercel.app/demo) · [Read the evaluation](EVALUATION.md) · [Explore the architecture](ARCHITECTURE.md)

![TX-07 six-hour simulation after a 15% load reduction](docs/guided-demo.png)

## What the experiment found

Across ten simulated transformers, the budgeted optimizer reduced mean 24-hour failure risk by **3.43 percentage points**, compared with **0.95 points** for a cooling heuristic. Mean costs were 5,999 and 5,600 planning credits respectively, against an 8,000-credit cap. Only one optimized plan reached the target of a 20% relative reduction. The full comparison includes the no-action baseline and the conditions for each policy. [Study results](artifacts/evaluation.json)

One sensor explains why the simulator matters. High voltage fluctuation was associated with a **7.96-point** increase in risk in the observational comparison. In the generating equations, grid stress influences both voltage and load. Clamping voltage alone therefore produced **zero** change in simulated failure risk. The parity and intervention tests let a reviewer check that distinction in code. [Structural tests](tests/step.test.ts)

## Try it in one minute

1. Open the **TX-07 guided demo**. Compare **Reduce load** and **Improve cooling**. Watch the six-hour risk and winding temperature change under shared disturbances.
2. Choose **Find a plan within budget**, then **Why this result?**. Check the recommended action, cost and remaining gap. Maintenance is unavailable during this six-hour crew delay.
3. In the **Causal lab**, select voltage fluctuation to inspect its structural relationships. In this portfolio version, **Discovered → Discovery window** also lets you replay ten weekly fits for TX-07. Each uses only that week's observations. The full-fleet benchmark is reported separately.

[Guided demo](https://grid-twin-ai.vercel.app/demo) · [Demo script](DEMO_SCRIPT.md) · [Official CausalTwin brief](https://snh.hiringspectov.com/tracks/ai/)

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
python -m unittest ai.tests.test_scm
npm test
npm run build
```

The pipeline rewrites `data/`, `artifacts/`, and the public sample CSV. Rebuild the site after that so the app picks up the new JSON.

## Deploy

Connect this repository to Vercel and use `npm run build`. Do not add a Python service. There is no database and no paid API. The public demo links above open the deployed competition version.

## Limits

Discovery recall is 0.36, so most structural edges are not recovered. Observational intervals are wide because there are only ten transformers. A short intervention cannot return a badly damaged unit to a near-zero risk. The product shows the missed target and the best plan still inside the budget.


The weekly graph replay is a bounded offline demonstration of graph updates. Run `python -m ai.replay` to refit the ten windows from the committed CSV. The browser reads the saved fits. Incoming CSV uploads support validation and prediction.
