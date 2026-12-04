"""Backdoor g-computation with cluster bootstrap intervals and a leave-one-confounder check."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ai.generate import add_fail_window, split_name
from ai.scm import draw_noise, horizon_failure_probability, rollout


def _with_lags(df: pd.DataFrame) -> pd.DataFrame:
    parts = []
    for _, group in df.groupby("transformer_id", sort=False):
        group = group.sort_values("hour_index").copy()
        group["insulation_lag"] = group["insulation_health"].shift(1)
        group["moisture_lag"] = group["oil_moisture_ppm"].shift(1)
        group["winding_lag"] = group["winding_temp_c"].shift(1)
        group["cooling_lag"] = group["cooling_efficiency"].shift(1)
        group["overload_lag"] = group["overload_event"].shift(1)
        parts.append(group)
    return pd.concat(parts, ignore_index=True)


def _gcomp(df: pd.DataFrame, treatment: str, confounders: list[str], outcome: str) -> float | None:
    columns = confounders + [treatment]
    if df[treatment].nunique() < 2 or df[outcome].nunique() < 2:
        return None
    model = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(max_iter=400)),
        ]
    )
    model.fit(df[columns], df[outcome].astype(int))
    treated = df[columns].copy()
    treated[treatment] = 1
    control = df[columns].copy()
    control[treatment] = 0
    return float(model.predict_proba(treated)[:, 1].mean() - model.predict_proba(control)[:, 1].mean())


def _bootstrap(df: pd.DataFrame, treatment: str, confounders: list[str], n_boot: int = 50) -> dict[str, Any]:
    point = _gcomp(df, treatment, confounders, "fail_24h")
    rng = np.random.default_rng(11)
    units = df["transformer_id"].unique()
    draws = []
    for _ in range(n_boot):
        chosen = rng.choice(units, size=len(units), replace=True)
        sample = pd.concat([df[df["transformer_id"] == unit] for unit in chosen], ignore_index=True)
        estimate = _gcomp(sample, treatment, confounders, "fail_24h")
        if estimate is not None and not math.isnan(estimate):
            draws.append(estimate)
    if len(draws) < 15 or point is None:
        return {"estimate": point, "ciLow": None, "ciHigh": None, "bootstraps": len(draws)}
    return {
        "estimate": point,
        "ciLow": float(np.percentile(draws, 2.5)),
        "ciHigh": float(np.percentile(draws, 97.5)),
        "bootstraps": len(draws),
    }


def _oracle(spec: dict[str, Any], contrast: str, train_voltage_low: float, train_voltage_high: float) -> dict[str, float]:
    from ai.generate import simulate_unit

    hours = int(spec["hours"])
    test_start = int(hours * 0.80)
    timestamps = list(range(test_start, hours - 24, 70))[:4]
    diffs = []
    rng = np.random.default_rng(19)
    histories = []
    for unit_index, unit in enumerate(spec["units"]):
        seed = int(spec["seed"]) + unit_index * 10007
        histories.append((unit, simulate_unit(unit, hours, seed)))
    for unit, history in histories:
        static = {"age": float(unit["age"]), "load_bias": float(unit["load_bias"])}
        for stamp in timestamps:
            noises = [draw_noise(rng) for _ in range(10)]
            if contrast == "maintenance":
                left = lambda i: {"maintenance_forced": True} if i == 0 else None
                right = lambda i: {"maintenance_forced": False} if i == 0 else None
            elif contrast == "voltage":
                left = lambda i: {"voltage_setpoint": train_voltage_high}
                right = lambda i: {"voltage_setpoint": train_voltage_low}
            elif contrast == "load":
                left = lambda i: {"load_setpoint": 98.0}
                right = lambda i: {"load_setpoint": 68.0}
            else:
                left = lambda i: {"cooling_delta": 0.0} if i == 0 else None
                right = lambda i: {"cooling_delta": 0.12} if i == 0 else None
            base = history[stamp]
            state = {key: float(base[key]) for key in (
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
            )}
            a = rollout(state, static, noises, stamp + 1, left)
            b = rollout(state, static, noises, stamp + 1, right)
            diffs.append(
                horizon_failure_probability([row["failure_probability"] for row in a])
                - horizon_failure_probability([row["failure_probability"] for row in b])
            )
    arr = np.asarray(diffs, dtype=float)
    return {
        "estimate": float(arr.mean()),
        "mcSe": float(arr.std(ddof=1) / math.sqrt(len(arr))),
        "draws": int(len(arr)),
    }


def infer(df: pd.DataFrame, spec: dict[str, Any]) -> dict[str, Any]:
    hours = int(spec["hours"])
    labeled = _with_lags(add_fail_window(df))
    labeled = labeled.dropna(subset=["fail_24h", "insulation_lag", "moisture_lag", "winding_lag", "cooling_lag", "overload_lag"])
    labeled["split"] = labeled["hour_index"].map(lambda hour: split_name(int(hour), hours))
    train = labeled[labeled["split"] == "train"]
    test = labeled[labeled["split"] == "test"].copy()
    voltage_low = float(train["voltage_fluctuation_pct"].quantile(0.25))
    voltage_high = float(train["voltage_fluctuation_pct"].quantile(0.75))
    median_voltage = float(train["voltage_fluctuation_pct"].median())
    test["high_voltage"] = (test["voltage_fluctuation_pct"] >= median_voltage).astype(int)
    test["high_load"] = (test["load_pct"] >= 85).astype(int)
    test["low_cooling"] = (test["cooling_efficiency"] <= 0.75).astype(int)

    designs = [
        {
            "id": "maintenance",
            "label": "Maintenance this hour",
            "column": "maintenance_event",
            "confounders": ["insulation_lag", "moisture_lag", "winding_lag", "equipment_age_years"],
            "assumption": "Maintenance is assigned from the previous hour's insulation, moisture, and age. Those pre-treatment variables block confounding by indication. Current insulation is a mediator and is not conditioned on.",
            "oracle": "maintenance",
        },
        {
            "id": "high_voltage",
            "label": "High voltage fluctuation",
            "column": "high_voltage",
            "confounders": ["grid_stress", "load_pct"],
            "assumption": "Grid stress and load are the backdoor parents of voltage fluctuation. Voltage has no structural path to failure, so the adjusted effect should be near zero if those parents are observed.",
            "oracle": "voltage",
        },
        {
            "id": "high_load",
            "label": "Load at or above 85%",
            "column": "high_load",
            "confounders": ["grid_stress", "equipment_age_years", "ambient_temp_c"],
            "assumption": "Age affects both load and failure. Grid stress and ambient conditions are pre-treatment drivers of the operating point. Mediators such as winding temperature are not conditioned on.",
            "oracle": "load",
        },
        {
            "id": "low_cooling",
            "label": "Cooling efficiency at or below 0.75",
            "column": "low_cooling",
            "confounders": ["cooling_lag", "overload_lag", "equipment_age_years"],
            "assumption": "Previous cooling and previous overload determine current cooling. Conditioning on them estimates the remaining association; it is not a one-shot repair effect.",
            "oracle": "cooling",
        },
    ]

    effects = []
    for design in designs:
        treated = test.loc[test[design["column"]] == 1, "fail_24h"]
        control = test.loc[test[design["column"]] == 0, "fail_24h"]
        unadjusted = None if treated.empty or control.empty else float(treated.mean() - control.mean())
        adjusted = _bootstrap(test, design["column"], design["confounders"])
        dropped = []
        for confounder in design["confounders"]:
            remaining = [item for item in design["confounders"] if item != confounder]
            estimate = _gcomp(test, design["column"], remaining, "fail_24h")
            dropped.append({"dropped": confounder, "estimate": estimate})
        oracle = _oracle(spec, design["oracle"], voltage_low, voltage_high)
        effects.append(
            {
                "id": design["id"],
                "label": design["label"],
                "assumption": design["assumption"],
                "confounders": design["confounders"],
                "unadjustedRiskDifference": unadjusted,
                "adjusted": adjusted,
                "sensitivity": dropped,
                "oracle": oracle,
                "oracleEstimand": design["oracle"],
                "absoluteError": None
                if adjusted["estimate"] is None
                else abs(float(adjusted["estimate"]) - float(oracle["estimate"])),
            }
        )
    return {
        "split": "test",
        "voltageThresholds": {"low": voltage_low, "median": median_voltage, "high": voltage_high},
        "effects": effects,
        "method": "Logistic g-computation with a pre-specified backdoor set, transformer-cluster bootstrap percentile intervals, and leave-one-confounder refits. Oracle effects come from intervening on the structural assignment with shared noise.",
    }
