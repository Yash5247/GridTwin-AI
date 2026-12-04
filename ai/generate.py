"""Synthetic fleet generation from the structural causal model."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from ai.common import DATA, PUBLIC_DEMO
from ai.scm import draw_noise, initial_state, step

SENSOR_COLUMNS = [
    "load_pct",
    "ambient_temp_c",
    "winding_temp_c",
    "oil_temp_c",
    "cooling_efficiency",
    "oil_moisture_ppm",
    "insulation_health",
    "voltage_fluctuation_pct",
    "grid_stress",
    "failure_probability",
]


def static_of(unit: dict[str, Any]) -> dict[str, float]:
    return {"age": float(unit["age"]), "load_bias": float(unit["load_bias"])}


def simulate_unit(unit: dict[str, Any], hours: int, seed: int, intervention_at=None) -> list[dict[str, Any]]:
    rng = np.random.default_rng(seed)
    state = initial_state(unit)
    static = static_of(unit)
    rows: list[dict[str, Any]] = []
    for hour in range(hours):
        noise = draw_noise(rng)
        intervention = None if intervention_at is None else intervention_at(hour)
        state = step(state, noise, hour, intervention, static)
        row = {
            "transformer_id": unit["id"],
            "transformer_name": unit["name"],
            "substation": unit["substation"],
            "region": unit["region"],
            "kv": unit["kv"],
            "hour_index": hour,
            "equipment_age_years": unit["age"],
            **state,
        }
        rows.append(row)
    return rows


def _timestamps(hours: int) -> pd.DatetimeIndex:
    start = pd.Timestamp("2024-01-01T00:00:00Z")
    return pd.date_range(start, periods=hours, freq="h")


def build_frame(spec: dict[str, Any]) -> pd.DataFrame:
    hours = int(spec["hours"])
    frames = []
    stamps = _timestamps(hours)
    for index, unit in enumerate(spec["units"]):
        seed = int(spec["seed"]) + index * 10007
        rows = simulate_unit(unit, hours, seed)
        frame = pd.DataFrame(rows)
        frame["timestamp"] = stamps
        frames.append(frame)
    df = pd.concat(frames, ignore_index=True)
    df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True).dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    return df


def write_datasets(spec: dict[str, Any], df: pd.DataFrame) -> dict[str, Any]:
    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / "scenarios").mkdir(parents=True, exist_ok=True)
    PUBLIC_DEMO.mkdir(parents=True, exist_ok=True)

    columns = [
        "transformer_id",
        "transformer_name",
        "substation",
        "region",
        "kv",
        "timestamp",
        "hour_index",
        "load_pct",
        "ambient_temp_c",
        "winding_temp_c",
        "oil_temp_c",
        "cooling_efficiency",
        "oil_moisture_ppm",
        "insulation_health",
        "voltage_fluctuation_pct",
        "equipment_age_years",
        "grid_stress",
        "maintenance_event",
        "cooling_degradation",
        "overload_event",
        "failure_event",
        "failure_probability",
    ]
    ordered = df[columns].copy()
    ordered.to_csv(DATA / "transformer_operations.csv", index=False)
    ordered.head(2000).to_csv(DATA / "transformer_operations_sample.csv", index=False)
    ordered.head(400).to_csv(PUBLIC_DEMO / "transformer_operations_sample.csv", index=False)

    events = ordered[
        (ordered["maintenance_event"] > 0)
        | (ordered["overload_event"] > 0)
        | (ordered["failure_event"] > 0)
        | (ordered["cooling_degradation"] > 0)
    ][
        [
            "transformer_id",
            "timestamp",
            "hour_index",
            "maintenance_event",
            "overload_event",
            "failure_event",
            "cooling_degradation",
            "failure_probability",
        ]
    ]
    events.to_csv(DATA / "maintenance_events.csv", index=False)

    hours = int(spec["hours"])
    val_start = int(hours * 0.70)
    test_start = int(hours * 0.80)
    splits = {
        "scheme": "chronological",
        "justification": "Labels use the next 24 hours, so each split keeps its label window inside the split. This blocks target leakage from future failures.",
        "hours": hours,
        "train": {"startHour": 0, "endHourExclusive": val_start - 24},
        "validation": {"startHour": val_start, "endHourExclusive": test_start - 24},
        "test": {"startHour": test_start, "endHourExclusive": hours - 24},
        "startTimestamp": "2024-01-01T00:00:00Z",
    }
    from ai.common import dump_json

    dump_json(DATA / "splits.json", splits)

    rng = np.random.default_rng(99)
    missing = ordered.sample(1500, random_state=99).copy()
    for column in SENSOR_COLUMNS:
        mask = rng.random(len(missing)) < 0.04
        missing.loc[mask, column] = np.nan
    missing.to_csv(DATA / "scenarios" / "missing_values.csv", index=False)

    tx = spec["units"][6]
    assert tx["id"] == "TX-07"
    seed = int(spec["seed"]) + 6 * 10007
    scenarios = {
        "baseline": None,
        "load_reduction_15": lambda hour: {"load_scale": 0.85} if hour >= test_start else None,
        "cooling_plus_0_10": lambda hour: {"cooling_delta": 0.10} if hour == test_start else None,
        "maintenance_now": lambda hour: {"maintenance_forced": True} if hour == test_start else None,
        "voltage_clamp": lambda hour: {"voltage_setpoint": 1.15} if hour >= test_start else None,
    }
    scenario_rows = []
    stamps = _timestamps(hours)
    for name, schedule in scenarios.items():
        rows = simulate_unit(tx, hours, seed, schedule)
        for row in rows:
            if row["hour_index"] < test_start:
                continue
            scenario_rows.append(
                {
                    "scenario": name,
                    "transformer_id": "TX-07",
                    "timestamp": stamps[row["hour_index"]].strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "hour_index": row["hour_index"],
                    "load_pct": row["load_pct"],
                    "winding_temp_c": row["winding_temp_c"],
                    "oil_temp_c": row["oil_temp_c"],
                    "cooling_efficiency": row["cooling_efficiency"],
                    "oil_moisture_ppm": row["oil_moisture_ppm"],
                    "insulation_health": row["insulation_health"],
                    "voltage_fluctuation_pct": row["voltage_fluctuation_pct"],
                    "failure_probability": row["failure_probability"],
                    "failure_event": row["failure_event"],
                    "maintenance_event": row["maintenance_event"],
                    "overload_event": row["overload_event"],
                }
            )
    pd.DataFrame(scenario_rows).to_csv(DATA / "scenarios" / "tx07_interventions.csv", index=False)

    # Observational slice used to show confounding by indication.
    labeled = add_fail_window(ordered)
    confound = labeled.dropna(subset=["fail_24h"]).copy()
    confound["insulation_lag"] = confound.groupby("transformer_id")["insulation_health"].shift(1)
    confound = confound.dropna(subset=["insulation_lag"])
    confound[
        ["transformer_id", "timestamp", "insulation_lag", "maintenance_event", "fail_24h", "voltage_fluctuation_pct", "load_pct"]
    ].to_csv(DATA / "scenarios" / "confounding_maintenance.csv", index=False)

    return {"rows": int(len(ordered)), "events": int(len(events)), "transformers": ordered["transformer_id"].nunique()}


def add_fail_window(df: pd.DataFrame) -> pd.DataFrame:
    parts = []
    for _, group in df.groupby("transformer_id", sort=False):
        group = group.sort_values("hour_index").copy()
        fail = group["failure_event"].to_numpy(dtype=float)
        labels = np.full(len(group), np.nan)
        for index in range(len(group) - 24):
            labels[index] = 1.0 if fail[index + 1 : index + 25].sum() > 0 else 0.0
        group["fail_24h"] = labels
        parts.append(group)
    return pd.concat(parts, ignore_index=True)


def split_name(hour: int, hours: int) -> str:
    val_start = int(hours * 0.70)
    test_start = int(hours * 0.80)
    if hour + 24 < val_start:
        return "train"
    if val_start <= hour and hour + 24 < test_start:
        return "validation"
    if test_start <= hour and hour + 24 < hours:
        return "test"
    return "drop"


def fleet_payload(spec: dict[str, Any], df: pd.DataFrame) -> dict[str, Any]:
    transformers = []
    for unit in spec["units"]:
        group = df[df["transformer_id"] == unit["id"]].sort_values("hour_index")
        history = group.tail(72)
        current = group.iloc[-1]
        state_keys = [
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
        events = []
        recent = group.tail(24 * 14)
        for _, row in recent.iterrows():
            for kind, column in (
                ("maintenance", "maintenance_event"),
                ("overload", "overload_event"),
                ("failure", "failure_event"),
                ("cooling_degradation", "cooling_degradation"),
            ):
                if float(row[column]) >= 1:
                    events.append({"timestamp": row["timestamp"], "type": kind, "hourIndex": int(row["hour_index"])})
        transformers.append(
            {
                "id": unit["id"],
                "name": unit["name"],
                "substation": unit["substation"],
                "region": unit["region"],
                "kv": int(unit["kv"]),
                "ageYears": float(unit["age"]),
                "loadBias": float(unit["load_bias"]),
                "commissioned": unit["commissioned"],
                "hourIndex": int(current["hour_index"]),
                "timestamp": current["timestamp"],
                "state": {key: float(current[key]) for key in state_keys},
                "history": [
                    {
                        "timestamp": row["timestamp"],
                        "hourIndex": int(row["hour_index"]),
                        "load": float(row["load_pct"]),
                        "ambient": float(row["ambient_temp_c"]),
                        "winding": float(row["winding_temp_c"]),
                        "oil": float(row["oil_temp_c"]),
                        "cooling": float(row["cooling_efficiency"]),
                        "moisture": float(row["oil_moisture_ppm"]),
                        "insulation": float(row["insulation_health"]),
                        "voltage": float(row["voltage_fluctuation_pct"]),
                        "risk": float(row["failure_probability"]),
                        "overload": float(row["overload_event"]),
                        "maintenance": float(row["maintenance_event"]),
                    }
                    for _, row in history.iterrows()
                ],
                "recentEvents": events[-12:],
            }
        )
    return {
        "disclaimer": spec["disclaimer"],
        "seed": spec["seed"],
        "hours": spec["hours"],
        "start": "2024-01-01T00:00:00Z",
        "transformers": transformers,
    }
