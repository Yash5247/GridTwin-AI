"""Benchmarks against prediction-only and correlation-heuristic baselines."""

from __future__ import annotations

import time
from typing import Any, Callable

import numpy as np
import pandas as pd
from scipy.optimize import differential_evolution

from ai.generate import add_fail_window, split_name
from ai.scm import draw_noise, horizon_failure_probability, rollout

HORIZON = 24
DRAWS = 8


def _state_from_row(row: pd.Series) -> dict[str, float]:
    keys = [
        "grid_stress",
        "ambient_temp_c",
        "load_pct",
        "voltage_fluctuation_pct",
        "cooling_efficiency",
        "oil_moisture_ppm",
        "winding_temp_c",
        "oil_temp_c",
        "insulation_health",
        "overload_event",
        "maintenance_event",
        "failure_probability",
        "failure_event",
        "cooling_degradation",
    ]
    return {key: float(row[key]) for key in keys}


def intervention_at(plan: dict[str, Any]) -> Callable[[int], dict[str, Any] | None]:
    def build(index: int) -> dict[str, Any] | None:
        payload: dict[str, Any] = {}
        if plan.get("load_scale") is not None:
            payload["load_scale"] = plan["load_scale"]
        if plan.get("cooling_delta") and index == 0:
            payload["cooling_delta"] = plan["cooling_delta"]
        if plan.get("maintenance") and index == 0:
            payload["maintenance_forced"] = True
        if plan.get("suppress_maintenance"):
            payload["maintenance_forced"] = False
        if plan.get("voltage_setpoint") is not None:
            payload["voltage_setpoint"] = plan["voltage_setpoint"]
        return payload or None

    return build


def plan_cost(plan: dict[str, Any], costs: dict[str, float], horizon: int = HORIZON) -> float:
    days = horizon / 24.0
    load_scale = float(plan.get("load_scale") or 1.0)
    cooling = float(plan.get("cooling_delta") or 0.0)
    load_cost = max(0.0, 1.0 - load_scale) * 100.0 * costs["loadUsdPerPctPerDay"] * days
    cooling_cost = 0.0 if cooling <= 0 else costs["coolingBaseUsd"] + costs["coolingUsdPerPoint"] * cooling * 100.0
    maint_cost = costs["maintenanceUsd"] if plan.get("maintenance") else 0.0
    return float(load_cost + cooling_cost + maint_cost)


def _bank(seed: int, draws: int, horizon: int) -> list[list[dict[str, float]]]:
    rng = np.random.default_rng(seed)
    return [[draw_noise(rng) for _ in range(horizon)] for _ in range(draws)]


def _risks(state, static, start_hour, plan, bank) -> np.ndarray:
    schedule = intervention_at(plan)
    values = []
    for noises in bank:
        states = rollout(state, static, noises, start_hour, schedule)
        values.append(horizon_failure_probability([item["failure_probability"] for item in states]))
    return np.asarray(values, dtype=float)


def _grid(max_load_reduction: float, allow_cooling: bool, allow_maintenance: bool) -> list[dict[str, Any]]:
    reductions = [index / 20 for index in range(0, int(round(max_load_reduction * 20)) + 1)]
    coolings = [0.0, 0.05, 0.10, 0.15, 0.20] if allow_cooling else [0.0]
    maintenances = [False, True] if allow_maintenance else [False]
    plans = []
    for reduction in reductions:
        for cooling in coolings:
            for maintenance in maintenances:
                plans.append(
                    {
                        "load_scale": round(1.0 - reduction, 2),
                        "cooling_delta": cooling,
                        "maintenance": maintenance,
                    }
                )
    return plans


def optimize_unit(state, static, start_hour, bank, costs, target: float, budget: float, max_load_reduction=0.30, allow_cooling=True, allow_maintenance=True) -> dict[str, Any]:
    baseline = _risks(state, static, start_hour, {}, bank)
    scored = []
    for plan in _grid(max_load_reduction, allow_cooling, allow_maintenance):
        risks = baseline if plan["load_scale"] == 1 and plan["cooling_delta"] == 0 and not plan["maintenance"] else _risks(state, static, start_hour, plan, bank)
        cost = plan_cost(plan, costs)
        scored.append(
            {
                **plan,
                "cost": cost,
                "meanRisk": float(risks.mean()),
                "p10": float(np.percentile(risks, 10)),
                "p90": float(np.percentile(risks, 90)),
                "riskReduction": float(baseline.mean() - risks.mean()),
            }
        )
    in_budget = [item for item in scored if item["cost"] <= budget + 1e-6]
    feasible = [item for item in in_budget if item["meanRisk"] <= target + 1e-9]
    feasible.sort(key=lambda item: (item["cost"], -item["riskReduction"]))
    best_in_budget = min(in_budget, key=lambda item: (item["meanRisk"], item["cost"]))
    return {
        "baselineMean": float(baseline.mean()),
        "target": float(target),
        "feasible": bool(feasible),
        "recommended": feasible[0] if feasible else None,
        "bestInBudget": best_in_budget,
        "closest": best_in_budget,
        "alternatives": feasible[1:4],
    }


def _verdict(effect: dict[str, Any]) -> str:
    raw_association = effect["unadjustedRiskDifference"]
    association = 0.0 if raw_association is None else float(raw_association)
    adjusted = effect["adjusted"]["estimate"]
    low = effect["adjusted"]["ciLow"]
    high = effect["adjusted"]["ciHigh"]
    oracle = float(effect["oracle"]["estimate"])
    covers_zero = low is not None and high is not None and low <= 0 <= high
    if abs(association) >= 0.02 and abs(oracle) < 0.01 and (covers_zero or adjusted is None or abs(float(adjusted)) < 0.015):
        return "correlated-not-causal"
    if association * oracle < 0 and abs(association) >= 0.01 and abs(oracle) >= 0.01:
        return "confounded-association"
    if adjusted is None or covers_zero:
        return "insufficient-evidence"
    if abs(oracle) >= 0.01 and float(adjusted) * oracle > 0:
        return "supported-causal-lever"
    return "mixed-evidence"


def _heuristic(test: pd.DataFrame, voltage_low: float, voltage_high: float) -> dict[str, Any]:
    columns = {
        "load_pct": "load",
        "cooling_efficiency": "cooling",
        "maintenance_event": "maintenance",
        "voltage_fluctuation_pct": "voltage",
    }
    def _corr(column: str) -> float:
        left = test[column].to_numpy(dtype=float)
        right = test["fail_24h"].to_numpy(dtype=float)
        if float(np.std(left)) < 1e-8 or float(np.std(right)) < 1e-8:
            return 0.0
        value = np.corrcoef(left, right)[0, 1]
        return float(value) if np.isfinite(value) else 0.0

    correlations = {name: _corr(column) for column, name in columns.items()}
    options = []
    if correlations["load"] > 0:
        options.append(("reduce load 15%", abs(correlations["load"]), {"load_scale": 0.85}, "load"))
    else:
        options.append(("raise load 10%", abs(correlations["load"]), {"load_scale": 1.10}, "load"))
    if correlations["cooling"] < 0:
        options.append(("improve cooling by 0.10", abs(correlations["cooling"]), {"cooling_delta": 0.10}, "cooling"))
    else:
        options.append(("do not restore cooling", abs(correlations["cooling"]), {}, "cooling"))
    if correlations["maintenance"] < 0:
        options.append(("perform maintenance", abs(correlations["maintenance"]), {"maintenance": True}, "maintenance"))
    else:
        options.append(("suppress maintenance", abs(correlations["maintenance"]), {"suppress_maintenance": True}, "maintenance"))
    if correlations["voltage"] > 0:
        options.append(("clamp voltage fluctuation", abs(correlations["voltage"]), {"voltage_setpoint": voltage_low}, "voltage"))
    else:
        options.append(("raise voltage fluctuation", abs(correlations["voltage"]), {"voltage_setpoint": voltage_high}, "voltage"))
    choice = max(options, key=lambda item: item[1])
    return {
        "correlations": correlations,
        "choice": choice[0],
        "plan": choice[2],
        "lever": choice[3],
        "rationale": "Choose the actionable variable with the largest absolute correlation with 24-hour failure, and push it against the sign of that correlation. No confounder adjustment.",
    }


def _coverage(units: list[dict[str, Any]]) -> dict[str, float]:
    covered = 0
    total = 0
    for index, unit in enumerate(units):
        band_bank = _bank(300 + index, 40, HORIZON)
        hold_bank = _bank(900 + index, 40, HORIZON)
        band = _risks(unit["state"], unit["static"], unit["hour"] + 1, {}, band_bank)
        hold = _risks(unit["state"], unit["static"], unit["hour"] + 1, {}, hold_bank)
        low, high = np.percentile(band, 10), np.percentile(band, 90)
        covered += int(np.sum((hold >= low) & (hold <= high)))
        total += len(hold)
    return {"nominal": 0.80, "empirical": covered / total, "heldOutDraws": total, "interval": "p10-p90 of horizon failure probability"}


def _counterfactual_error(units: list[dict[str, Any]]) -> dict[str, float]:
    errors = []
    for index, unit in enumerate(units):
        one = _bank(90 + index, 1, HORIZON)
        many = _bank(1200 + index, 30, HORIZON)
        plan = {"load_scale": 0.85}
        single = float(_risks(unit["state"], unit["static"], unit["hour"] + 1, {}, one)[0] - _risks(unit["state"], unit["static"], unit["hour"] + 1, plan, one)[0])
        monte = float(_risks(unit["state"], unit["static"], unit["hour"] + 1, {}, many).mean() - _risks(unit["state"], unit["static"], unit["hour"] + 1, plan, many).mean())
        errors.append(abs(single - monte))
    return {
        "meanAbsoluteDeviation": float(np.mean(errors)),
        "description": "Absolute deviation of one shared-noise unit counterfactual from a 30-draw interventional mean, for a sustained 15% load reduction over 24 hours.",
    }


def _latency(unit: dict[str, Any]) -> float:
    bank = _bank(5, 1, HORIZON)
    start = time.perf_counter()
    for _ in range(80):
        _risks(unit["state"], unit["static"], unit["hour"] + 1, {"load_scale": 0.9}, bank)
    return float((time.perf_counter() - start) * 1000.0 / 80.0)


def _de_crosscheck(unit: dict[str, Any], costs: dict[str, float], target: float | None, budget: float) -> dict[str, Any]:
    bank = _bank(77, 6, HORIZON)
    baseline = float(_risks(unit["state"], unit["static"], unit["hour"] + 1, {}, bank).mean())
    if target is None:
        target = max(0.02, baseline * 0.80)

    def objective(x: np.ndarray) -> float:
        plan = {"load_scale": float(x[0]), "cooling_delta": float(x[1]), "maintenance": bool(x[2] >= 0.5)}
        risk = float(_risks(unit["state"], unit["static"], unit["hour"] + 1, plan, bank).mean())
        cost = plan_cost(plan, costs)
        penalty = 0.0
        if cost > budget:
            penalty += 10000 + (cost - budget)
        if risk > target:
            penalty += 10000 + (risk - target) * 1000
        return cost + penalty

    result = differential_evolution(
        objective,
        bounds=[(0.70, 1.0), (0.0, 0.20), (0.0, 1.0)],
        seed=42,
        maxiter=8,
        popsize=6,
        mutation=0.5,
        recombination=0.7,
        workers=1,
        polish=False,
    )
    plan = {"load_scale": float(result.x[0]), "cooling_delta": float(result.x[1]), "maintenance": bool(result.x[2] >= 0.5)}
    return {
        "transformerId": unit["id"],
        "baseline": baseline,
        "target": target,
        "budget": budget,
        "plan": plan,
        "cost": plan_cost(plan, costs),
        "objective": float(result.fun),
        "note": "SciPy differential evolution is an offline cross-check. The deployed optimizer is an exhaustive grid plus local refinement because the decision space is small and the result is auditable.",
    }


def _parity(spec: dict[str, Any]) -> dict[str, Any]:
    unit = spec["units"][6]
    rng = np.random.default_rng(12345)
    noises = [draw_noise(rng) for _ in range(6)]
    state0 = {
        "grid_stress": 0.4,
        "ambient_temp_c": 22.0,
        "load_pct": 88.0,
        "voltage_fluctuation_pct": 2.2,
        "cooling_efficiency": 0.66,
        "oil_moisture_ppm": 21.0,
        "winding_temp_c": 92.0,
        "oil_temp_c": 70.0,
        "insulation_health": 60.0,
        "overload_event": 0.0,
        "maintenance_event": 0.0,
        "failure_probability": 0.02,
        "failure_event": 0.0,
        "cooling_degradation": 0.0,
    }
    static = {"age": float(unit["age"]), "load_bias": float(unit["load_bias"])}
    plans = {
        "baseline": {},
        "load": {"load_scale": 0.8},
        "voltage": {"voltage_setpoint": 0.2},
        "maintenance": {"maintenance": True},
    }
    cases = {}
    for name, plan in plans.items():
        cases[name] = rollout(state0, static, noises, 10, intervention_at(plan))
    return {"startHour": 10, "static": static, "initial": state0, "noises": noises, "cases": cases}


def build_evaluation(df: pd.DataFrame, spec: dict[str, Any], prediction: dict[str, Any], discovery: dict[str, Any], inference: dict[str, Any]) -> dict[str, Any]:
    hours = int(spec["hours"])
    labeled = add_fail_window(df)
    labeled = labeled.dropna(subset=["fail_24h"]).copy()
    labeled["split"] = labeled["hour_index"].map(lambda hour: split_name(int(hour), hours))
    test = labeled[labeled["split"] == "test"]
    costs = spec["costs"]
    units = []
    for unit in spec["units"]:
        row = df[df["transformer_id"] == unit["id"]].sort_values("hour_index").iloc[-1]
        units.append(
            {
                "id": unit["id"],
                "name": unit["name"],
                "state": _state_from_row(row),
                "static": {"age": float(unit["age"]), "load_bias": float(unit["load_bias"])},
                "hour": int(row["hour_index"]),
            }
        )

    heuristic = _heuristic(test, inference["voltageThresholds"]["low"], inference["voltageThresholds"]["high"])
    budget = 8000.0
    bank = _bank(42, DRAWS, HORIZON)
    per_unit = []
    violations = 0
    feasible_count = 0
    for index, unit in enumerate(units):
        # Independent noise per unit so one transformer does not share another's shocks,
        # while every candidate for that unit shares the same shocks.
        unit_bank = _bank(5000 + index * 17, DRAWS, HORIZON)
        preview = float(_risks(unit["state"], unit["static"], unit["hour"] + 1, {}, unit_bank).mean())
        target = max(0.02, preview * 0.80)
        optimized = optimize_unit(unit["state"], unit["static"], unit["hour"] + 1, unit_bank, costs, target, budget)
        heuristic_risk = float(_risks(unit["state"], unit["static"], unit["hour"] + 1, heuristic["plan"], unit_bank).mean())
        recommended = optimized["recommended"]
        if recommended is not None:
            feasible_count += 1
            if recommended["cost"] > budget + 1e-6 or recommended["meanRisk"] > target + 1e-6:
                violations += 1
        per_unit.append(
            {
                "id": unit["id"],
                "name": unit["name"],
                "baseline": optimized["baselineMean"],
                "predictionOnlyRisk": optimized["baselineMean"],
                "heuristicRisk": heuristic_risk,
                "heuristicReduction": optimized["baselineMean"] - heuristic_risk,
                "target": target,
                "optimizer": recommended,
                "bestInBudget": optimized["bestInBudget"],
                "closest": optimized["bestInBudget"],
                "optimizerFeasible": optimized["feasible"],
            }
        )

    impossible = optimize_unit(
        units[6]["state"],
        units[6]["static"],
        units[6]["hour"] + 1,
        _bank(9, DRAWS, HORIZON),
        costs,
        target=0.005,
        budget=300,
        max_load_reduction=0.05,
        allow_cooling=False,
        allow_maintenance=False,
    )
    effects = []
    for effect in inference["effects"]:
        item = dict(effect)
        item["verdict"] = _verdict(effect)
        effects.append(item)

    errors = [item["absoluteError"] for item in effects if item["absoluteError"] is not None]
    selected = discovery["selectedMethod"]
    selected_score = discovery["methods"][selected]["skeleton"]
    summary_optimizer = [item for item in per_unit if item["optimizer"] is not None]
    evaluation = {
        "disclaimer": spec["disclaimer"],
        "seed": spec["seed"],
        "dataset": {
            "rows": int(len(df)),
            "transformers": int(df["transformer_id"].nunique()),
            "hoursPerTransformer": hours,
            "failureHourRate": float(df["failure_event"].mean()),
            "maintenanceHourRate": float(df["maintenance_event"].mean()),
            "overloadHourRate": float(df["overload_event"].mean()),
        },
        "prediction": prediction,
        "discovery": {
            "selectedMethod": selected,
            "selectionRule": discovery["selectionRule"],
            "stability": discovery["stability"],
            "assumptions": discovery["assumptions"],
            "excludedFromDiscovery": discovery["excludedFromDiscovery"],
            "exclusionReason": discovery["exclusionReason"],
            "methods": {
                name: {"skeleton": payload["skeleton"], "edgeCount": len(payload["edges"]), "error": payload.get("error")}
                for name, payload in discovery["methods"].items()
            },
            "edges": discovery["methods"][selected]["edges"],
        },
        "effects": effects,
        "counterfactual": _counterfactual_error(units),
        "uncertaintyCoverage": _coverage(units),
        "simulationLatencyMs": _latency(units[6]),
        "optimization": {
            "targetRule": "80 percent of that transformer's baseline horizon risk, with a floor of 0.02",
            "budgetUsd": budget,
            "horizonHours": HORIZON,
            "draws": DRAWS,
            "units": per_unit,
            "constraintViolations": violations,
            "constraintSatisfaction": 1.0 - violations / max(feasible_count, 1),
            "feasibleUnits": feasible_count,
            "designedInfeasibleCase": {
                "transformerId": units[6]["id"],
                "target": 0.005,
                "budget": 300,
                "maxLoadReduction": 0.05,
                "allowCooling": False,
                "allowMaintenance": False,
                "feasible": impossible["feasible"],
                "closestRisk": impossible["closest"]["meanRisk"],
                "closestCost": impossible["closest"]["cost"],
                "baseline": impossible["baselineMean"],
            },
            "scipyDifferentialEvolution": _de_crosscheck(units[6], costs, None, budget),
        },
        "comparison": {
            "scenario": "Final state of each transformer, 24-hour horizon, shared shocks within a transformer. Target is 80 percent of that unit's baseline horizon risk. Budget $8,000. Reported optimizer reduction uses the best plan inside the budget when the target is infeasible.",
            "predictionOnly": {
                "meanRiskReduction": 0.0,
                "meanCost": 0.0,
                "unitsMeetingTarget": int(sum(item["baseline"] <= item["target"] for item in per_unit)),
            },
            "correlationHeuristic": {
                **{key: heuristic[key] for key in ("choice", "lever", "correlations", "rationale")},
                "meanRiskReduction": float(np.mean([item["heuristicReduction"] for item in per_unit])),
                "meanCost": plan_cost(heuristic["plan"], costs),
                "unitsMeetingTarget": int(sum(item["heuristicRisk"] <= item["target"] for item in per_unit)),
            },
            "causalOptimizer": {
                "meanRiskReduction": float(np.mean([(item["optimizer"] or item["bestInBudget"])["riskReduction"] for item in per_unit])),
                "meanCost": float(np.mean([(item["optimizer"] or item["bestInBudget"])["cost"] for item in per_unit])),
                "unitsMeetingTarget": feasible_count,
            },
        },
        "summary": {
            "datasetRows": int(len(df)),
            "bestPrAuc": max(model["prAuc"] for model in prediction["models"]),
            "bestModel": prediction["bestByPrAuc"],
            "deployedModel": prediction["deployedModel"],
            "deployedPrAuc": next(model["prAuc"] for model in prediction["models"] if model["name"] == prediction["deployedModel"]),
            "discoveryMethod": selected,
            "discoveryF1": selected_score["f1"],
            "discoveryPrecision": selected_score["precision"],
            "discoveryRecall": selected_score["recall"],
            "discoveryShd": selected_score["structuralHammingDistance"],
            "meanAbsoluteInterventionError": float(np.mean(errors)) if errors else None,
            "predictionRiskReduction": 0.0,
            "heuristicRiskReduction": float(np.mean([item["heuristicReduction"] for item in per_unit])),
            "optimizerRiskReduction": float(np.mean([(item["optimizer"] or item["closest"])["riskReduction"] for item in per_unit])),
            "uncertaintyCoverage": None,
            "simulationLatencyMs": None,
        },
    }
    evaluation["summary"]["uncertaintyCoverage"] = evaluation["uncertaintyCoverage"]["empirical"]
    evaluation["summary"]["simulationLatencyMs"] = evaluation["simulationLatencyMs"]
    evaluation["summary"]["heuristicChoice"] = heuristic["choice"]
    if violations:
        raise RuntimeError(f"Optimizer constraint violations: {violations}")
    return evaluation


def parity_artifact(spec: dict[str, Any]) -> dict[str, Any]:
    return _parity(spec)
