# Project context

GridTwin AI is a causal digital twin for industrial transformer monitoring.

Tagline: From predicting failures to preventing them.

Hackathon track: Artificial Intelligence. Challenge ID: SNH-AI-01. Challenge name: CausalTwin.

The product must answer more than “will this transformer fail?” It must show why a failure path is plausible, which associations are not levers, what happens under an intervention, and which feasible action meets a risk target at the lowest planning cost.

## Boundaries

- Solo project, deployable on Vercel’s free tier.
- Synthetic data only. No confidential utility or employer data.
- No required paid model API. Explanations are computed from model outputs.
- The structural simulator in the browser is the product. Python is the offline study runner.
- Prediction, causal estimation, and intervention simulation stay visually and mathematically distinct.

## Demo asset

TX-07 Northbank is the scripted high-risk unit. The landing page and `/simulate?unit=TX-07` open it directly.
