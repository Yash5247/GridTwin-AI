# Demo script

About 90 seconds for a first-time judge. No video file is in the repository. Use this branch, not the hosted competition demo: the hosted site does not include these controls. Start with `npm start` after `npm run build`, browser at 1440×900. Spoken figures must be read off the screen. A 6-hour figure and a 24-hour figure are different calculations.

## What the numbers mean

A predictive score estimates whether a failure occurs during a future window. It does not name a lever. An intervention test edits voltage or load inside the structural assignment, keeps the same shocks, and reports the final-hour reading and the 6-hour risk. The incident screen reports partial correlations in the visible record. Those correlations do not choose the plan. The plan comes from the structural optimizer.

## Click sequence

1. Open `/`. Read the question about an overheating transformer. Click **Start TX-07 investigation**. The address becomes `/demo?unit=TX-07`.
2. Under Inspect, read the latest winding temperature, the IST timestamp, and the sentence that the 6-hour baseline is not the predictive score. Say this panel is the latest committed hour.
3. Click **Inspect the incident**. Read the visible range, 168 of 1,680 hours, the latest load, winding, and voltage, and the affordable response. Maintenance is excluded because the six-hour crew delay applies to the action.
4. Click **Test voltage vs load**. Read the three rows. The voltage clamp changes final-hour voltage. Its 6-hour risk has no measurable change versus no action. The 15% load reduction changes winding temperature and 6-hour risk. Then read the historical association underneath: it is a 24-hour fleet comparison, not this six-hour test.
5. Click **Advance 24 hours**. Read the new time range, whether any candidate links appeared or disappeared, and whether the action changed, remained appropriate, or is infeasible. A step with no changed links is a valid result.
6. Click **Reset incident**. The record returns to the first 168 hours.
7. On the latest hour, click **Find a plan within budget**. Read the planning-credit cost and, if the target is missed, the best in-budget plan and the remaining gap.

Optional, if asked how an impossible request is shown: open `/optimize?unit=TX-07&target=0.08&budget=8000&maxload=0.3&cooling=1&maint=0` and read the infeasible 24-hour result. Or click **Infeasible case** on that page. Do not quote those 24-hour figures as the six-hour demo.

Optional evidence: open `/lab` and read **Out-of-sample policy test**. Those figures are 24-hour scores of frozen plans on fresh draws. They are not the six-hour incident.

## Do not claim

- A public dataset named AI4. The repository does not record its title, source URL, licence, or any use in training or evaluation.
- An internship, an employer dataset, or a company validation.
- That planning credits are a tariff. The specification file labels the same schedule as USD. The product treats it as a planning schedule.
- That a partial correlation in the incident chose the optimizer plan.
- That the hosted competition URL already contains the incident or the fresh-draw test.
