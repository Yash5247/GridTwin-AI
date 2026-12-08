"""Score frozen plans on disturbances that were not used to choose them.

This does not rewrite artifacts/evaluation.json. The published benchmark
chooses and scores policies on the same draws. This study freezes the plan
first, then scores it on a disjoint draw set.
"""

from __future__ import annotations

import json

import numpy as np
import pandas as pd

from ai.common import ART, DATA, dump_json, load_spec
from ai.evaluate import _risks, _state_from_row, optimize_unit, plan_cost
from ai.generate import add_fail_window, split_name
from ai.infer import _with_lags

HORIZON = 24
BUDGET = 8000.0
PLANNING_DRAWS = 8
EVALUATION_DRAWS = 40
HEURISTIC = {"cooling_delta": 0.10}
MAX_LOAD_REDUCTION = 0.30


def planning_seed(index: int) -> int:
    return 8100 + 17 * index


def evaluation_seed(index: int) -> int:
    return 24000 + 17 * index


def _bank(seed: int, draws: int) -> list[list[dict[str, float]]]:
    from ai.evaluate import _bank as evaluate_bank

    return evaluate_bank(seed, draws, HORIZON)


def load_units(frame: pd.DataFrame, spec: dict) -> list[dict]:
    units = []
    for index, unit in enumerate(spec["units"]):
        row = frame[frame["transformer_id"] == unit["id"]].sort_values("hour_index").iloc[-1]
        units.append(
            {
                "index": index,
                "id": unit["id"],
                "name": unit["name"],
                "state": _state_from_row(row),
                "static": {"age": float(unit["age"]), "load_bias": float(unit["load_bias"])},
                "hour": int(row["hour_index"]),
            }
        )
    return units


def choose_plans(units: list[dict], costs: dict) -> list[dict]:
    chosen = []
    for unit in units:
        bank = _bank(planning_seed(unit["index"]), PLANNING_DRAWS)
        preview = float(_risks(unit["state"], unit["static"], unit["hour"] + 1, {}, bank).mean())
        target = max(0.02, preview * 0.80)
        optimized = optimize_unit(
            unit["state"],
            unit["static"],
            unit["hour"] + 1,
            bank,
            costs,
            target,
            BUDGET,
            max_load_reduction=MAX_LOAD_REDUCTION,
            allow_cooling=True,
            allow_maintenance=True,
        )
        picked = optimized["recommended"] or optimized["bestInBudget"]
        frozen = {
            "load_scale": float(picked["load_scale"]),
            "cooling_delta": float(picked["cooling_delta"]),
            "maintenance": bool(picked["maintenance"]),
        }
        chosen.append(
            {
                "id": unit["id"],
                "name": unit["name"],
                "target": target,
                "planningBaseline": float(optimized["baselineMean"]),
                "planningFeasible": bool(optimized["feasible"]),
                "plan": frozen,
                "planningCost": plan_cost(frozen, costs, HORIZON),
            }
        )
    return chosen


def score_frozen(units: list[dict], plans: list[dict], costs: dict) -> list[dict]:
    """Score the plans already chosen. This function must not call the optimizer."""

    scored = []
    for unit, plan in zip(units, plans):
        bank = _bank(evaluation_seed(unit["index"]), EVALUATION_DRAWS)
        start = unit["hour"] + 1
        baseline = _risks(unit["state"], unit["static"], start, {}, bank)
        heuristic = _risks(unit["state"], unit["static"], start, HEURISTIC, bank)
        optimized = _risks(unit["state"], unit["static"], start, plan["plan"], bank)
        paired = heuristic - optimized
        scored.append(
            {
                **plan,
                "evaluationDraws": EVALUATION_DRAWS,
                "noActionRisk": float(baseline.mean()),
                "heuristicRisk": float(heuristic.mean()),
                "optimizerRisk": float(optimized.mean()),
                "noActionReduction": 0.0,
                "heuristicReduction": float((baseline - heuristic).mean()),
                "optimizerReduction": float((baseline - optimized).mean()),
                "pairedOptimizerAdvantage": float(paired.mean()),
                "pairedVariance": float(paired.var(ddof=1)),
                "noActionMeetsTarget": bool(baseline.mean() <= plan["target"] + 1e-9),
                "heuristicMeetsTarget": bool(heuristic.mean() <= plan["target"] + 1e-9),
                "optimizerMeetsTarget": bool(optimized.mean() <= plan["target"] + 1e-9),
                "optimizerWorseThanHeuristic": bool(optimized.mean() > heuristic.mean() + 1e-12),
                "heuristicCost": plan_cost(HEURISTIC, costs, HORIZON),
            }
        )
    return scored


def summarize(rows: list[dict]) -> dict:
    def mean_pp(key: str) -> float:
        return float(np.mean([row[key] for row in rows]) * 100.0)

    variances = np.asarray([row["pairedVariance"] for row in rows], dtype=float)
    monte_carlo_se = float(np.sqrt(np.sum(variances / EVALUATION_DRAWS)) / len(rows))
    return {
        "noAction": {
            "meanRiskReductionPp": mean_pp("noActionReduction"),
            "meanCostCredits": 0.0,
            "unitsMeetingTarget": int(sum(row["noActionMeetsTarget"] for row in rows)),
        },
        "heuristic": {
            "meanRiskReductionPp": mean_pp("heuristicReduction"),
            "meanCostCredits": float(np.mean([row["heuristicCost"] for row in rows])),
            "unitsMeetingTarget": int(sum(row["heuristicMeetsTarget"] for row in rows)),
        },
        "optimizer": {
            "meanRiskReductionPp": mean_pp("optimizerReduction"),
            "meanCostCredits": float(np.mean([row["planningCost"] for row in rows])),
            "unitsMeetingTarget": int(sum(row["optimizerMeetsTarget"] for row in rows)),
        },
        "pairedOptimizerMinusHeuristicPp": mean_pp("pairedOptimizerAdvantage"),
        "pairedDifferenceMcSePp": monte_carlo_se * 100.0,
        "optimizerWorseCount": int(sum(row["optimizerWorseThanHeuristic"] for row in rows)),
    }


def voltage_note(frame: pd.DataFrame, spec: dict) -> dict:
    hours = int(spec["hours"])
    labeled = _with_lags(add_fail_window(frame))
    labeled = labeled.dropna(subset=["fail_24h", "insulation_lag", "moisture_lag", "winding_lag", "cooling_lag", "overload_lag"])
    labeled["split"] = labeled["hour_index"].map(lambda hour: split_name(int(hour), hours))
    train = labeled[labeled["split"] == "train"]
    test = labeled[labeled["split"] == "test"].copy()
    median_voltage = float(train["voltage_fluctuation_pct"].median())
    exposed = test["voltage_fluctuation_pct"] >= median_voltage
    treated = test.loc[exposed, "fail_24h"]
    control = test.loc[~exposed, "fail_24h"]
    evaluation = json.loads((ART / "evaluation.json").read_text(encoding="utf-8"))
    effect = next(item for item in evaluation["effects"] if item["id"] == "high_voltage")
    computed = float(treated.mean() - control.mean())
    published = float(effect["unadjustedRiskDifference"])
    if abs(computed - published) > 1e-12:
        raise RuntimeError(f"Voltage association {computed} does not match the evaluation artifact {published}")
    return {
        "effectId": "high_voltage",
        "population": "Chronological test split of the synthetic fleet, after rows without a complete 24-hour outcome or the lagged covariates used by the study are dropped.",
        "testRows": int(len(test)),
        "exposedRows": int(exposed.sum()),
        "unexposedRows": int((~exposed).sum()),
        "exposure": "voltage_fluctuation_pct at or above the training-split median",
        "trainingMedianVoltage": median_voltage,
        "outcome": "fail_24h: at least one structural failure event in the next 24 hours, excluding the current hour",
        "unadjustedRiskDifference": published,
        "adjustedEstimate": effect["adjusted"]["estimate"],
        "adjustedCiLow": effect["adjusted"]["ciLow"],
        "adjustedCiHigh": effect["adjusted"]["ciHigh"],
        "oracleEstimate": effect["oracle"]["estimate"],
        "verdict": effect["verdict"],
        "assumption": effect["assumption"],
    }


def run_study(frame: pd.DataFrame | None = None, spec: dict | None = None) -> dict:
    spec = spec or load_spec()
    frame = frame if frame is not None else pd.read_csv(DATA / "transformer_operations.csv")
    costs = spec["costs"]
    units = load_units(frame, spec)
    plans = choose_plans(units, costs)
    rows = score_frozen(units, plans, costs)
    return {
        "label": "Out-of-sample policy test on the ten fixed synthetic end states",
        "doesNotReplace": "artifacts/evaluation.json",
        "configuration": {
            "horizonHours": HORIZON,
            "budgetCredits": BUDGET,
            "targetRule": "80 percent of that unit's planning-draw baseline horizon risk, with a floor of 0.02. The target is frozen before the evaluation draws are used.",
            "planningDraws": PLANNING_DRAWS,
            "evaluationDraws": EVALUATION_DRAWS,
            "planningSeedRule": "8100 + 17 * unitIndex",
            "evaluationSeedRule": "24000 + 17 * unitIndex",
            "heuristic": "improve cooling by 0.10",
            "maxLoadReduction": MAX_LOAD_REDUCTION,
            "allowCooling": True,
            "allowMaintenance": True,
            "selection": "Lowest-cost grid point whose planning mean risk meets the frozen target inside the budget. If none does, the lowest planning mean risk inside the budget is frozen instead.",
            "pairedDifference": "For each evaluation draw, cooling-heuristic risk minus frozen-optimizer risk. The reported mean averages units and draws. Positive means the optimizer plan has the lower risk.",
            "monteCarloSe": "Square root of the sum of per-unit draw variances divided by the evaluation draw count, then divided by the number of assets. The ten assets are fixed. This is not an interval for a larger fleet.",
        },
        "summary": summarize(rows),
        "units": rows,
        "voltageAssociation": voltage_note(frame, spec),
    }


def main() -> None:
    payload = run_study()
    dump_json(ART / "policy-holdout.json", payload)
    summary = payload["summary"]
    print(
        "optimizer {optimizer[meanRiskReductionPp]:.3f} pp, heuristic {heuristic[meanRiskReductionPp]:.3f} pp, "
        "paired {pairedOptimizerMinusHeuristicPp:.3f} pp (MC SE {pairedDifferenceMcSePp:.3f}), "
        "optimizer worse on {optimizerWorseCount} assets".format(**summary),
        flush=True,
    )


if __name__ == "__main__":
    main()
