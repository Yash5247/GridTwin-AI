# Demo script

About one minute for a first-time judge. No video file is in the repository. Start with `npm run dev` or `npx next start`, browser at 1440×900, then repeat the same clicks at 390 px wide if you are checking the layout. Spoken figures must be read off the screen. The 6-hour demo and the 24-hour pages do not share a horizon, so do not quote one number as the other.

## What the two kinds of number mean

A predictive score estimates whether a failure occurs during a future window. It does not name a lever. An intervention test edits load or cooling inside the structural assignment, keeps the same shocks as the baseline, and reports how the modelled risk and winding temperature move. The causal lab is a third view: it shows associations estimated on the synthetic fleet, including a signal that can correlate with failure and still have no modelled effect.

## Click sequence

1. Open `/`. Read the heading “Choose an intervention for an overheating transformer.” In the panel, read “TX-07 · Peak-demand demo”, the latest winding temperature, the IST timestamp, and the six-hour maintenance delay. Point at the predictive score and say it is a separate 24-hour model.
2. Click **Start guided demo**. The address becomes `/demo?unit=TX-07`.
3. Under Inspect, read the 6-hour simulated baseline and the sentence that it is not the predictive score.
4. Click **Reduce load**. The result panel appears. Read the inputs (load scale 0.85, cooling delta 0.00, maintenance off), the risk change in percentage points, and the winding change in °C. The chart horizon is 6 hours. The baseline is dashed. The intervention is amber.
5. Click **Improve cooling**. Read the new inputs (load scale 1.00, cooling delta 0.10) and the new risk and temperature figures.
6. Click **Reset plan**. The risk change returns to 0.0 pp and the inputs return to an unchanged plan.
7. Click **Reduce load** again, then **Find a plan within budget**. Read the cost in planning credits, the 6-hour outcome, and whether the target was met. If the screen says the target was missed, read the best in-budget plan and the remaining gap. Maintenance stays off because the crew is six hours away.
8. Click **Why this result?** Read the short chain and the evidence line: structural simulation, seed 704, 10 shared paths, 6-hour horizon.
9. Click **Open the causal lab**. Select Voltage fluctuation. Say this is the worked example of a correlated signal with no modelled intervention effect.

Optional, if time remains: on the budget result, click **Compare this plan in the simulator**. The address carries the same six-hour load, cooling, and maintenance inputs. Then click **Open the 24-hour optimizer**, or open `/optimize?unit=TX-07&target=0.08&budget=8000&maxload=0.3&cooling=1&maint=0` directly. That page is a 24-hour search. Read the infeasible state and the best in-budget plan. Do not describe those 24-hour figures as the six-hour demo.

## Do not claim

- A public dataset named AI4. The repository does not record its title, source URL, licence, or any use in training or evaluation.
- An internship, an employer dataset, or a company validation. No approved wording for those claims is in the repository.
- That planning credits are a tariff. The specification file labels the same schedule as USD. The product treats it as a planning schedule.
