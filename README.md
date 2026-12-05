# GridTwin AI

From predicting failures to preventing them.

GridTwin is a research prototype of a causal digital twin for power transformers. It separates a predictive risk score from a structural intervention model, shows where correlation is not a lever, and searches for the cheapest action inside a risk target and a budget.

The fleet is synthetic. It is not a model of a real grid.

## Quick start

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The committed artifacts are enough to run the app. Python is only required to regenerate the study.

## Regenerate the study

```bash
pip install -r requirements.txt
python -m ai.run_pipeline
python -m unittest ai.tests.test_scm
npm test
```

`python -m ai.run_pipeline` rewrites `data/`, `artifacts/`, and the public sample CSV. The browser app then needs a rebuild to pick up new JSON imports.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local Next.js app |
| `npm test` | Structural, parity, optimizer, and CSV tests |
| `npm run build` | Production build |
| `python -m ai.run_pipeline` | Data, models, discovery, inference, benchmarks |

## Deploy

The site is a Next.js App Router project with no required environment variables. Connect the repository to Vercel and use the default build command `npm run build`. Do not add a Python runtime; the interactive model is the TypeScript twin plus the committed artifacts.

See `.env.example`. There are no API keys.

## Routes

| Path | What a judge can do |
| --- | --- |
| `/` | Start the guided demo or read data and methods |
| `/demo` | Inspect TX-07, compare load and cooling, then search a 6-hour budget |
| `/command` | Compare structural and predictive risk across the fleet |
| `/causal` | Inspect the structural graph, the discovered graph, and the overlay |
| `/simulate` | Intervene and read downstream changes |
| `/optimize` | Set a target and a budget, including an impossible request |
| `/lab` | Read the executed metrics and upload a CSV |
| `/methodology` | Read assumptions and limits |

## Layout

`ai/` is the offline study. `lib/causal/` is the deployed twin. `artifacts/` is the contract between them. `data/DATA_DICTIONARY.md` defines the columns.

## Limits

Discovery does not recover every structural edge. Observational intervals can be wide because there are only ten transformers. A 24-hour action cannot restore a badly damaged unit to a near-zero risk. Those limits are shown in the product rather than tuned away.
