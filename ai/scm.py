"""Structural assignment for the synthetic transformer twin.

The same equations are reimplemented in lib/causal/step.ts.
Parity tests compare explicit-noise rollouts from both runtimes.
"""

from __future__ import annotations

import math
from typing import Any, Mapping

from ai.common import load_spec

SPEC = load_spec()
EQ = SPEC["equations"]

STATE_KEYS = (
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
)


def clip(value: float, low: float, high: float) -> float:
    return low if value < low else high if value > high else value


def sigmoid(value: float) -> float:
    if value >= 0:
        ez = math.exp(-value)
        return 1.0 / (1.0 + ez)
    ez = math.exp(value)
    return ez / (1.0 + ez)


def initial_state(unit: Mapping[str, Any]) -> dict[str, float]:
    return {
        "grid_stress": float(unit["grid"]),
        "ambient_temp_c": 18.0,
        "load_pct": 60.0 + float(unit["load_bias"]),
        "voltage_fluctuation_pct": 1.2,
        "cooling_efficiency": float(unit["cooling"]),
        "oil_moisture_ppm": float(unit["moisture"]),
        "winding_temp_c": float(unit["winding"]),
        "oil_temp_c": float(unit["oil"]),
        "insulation_health": float(unit["insulation"]),
        "overload_event": 0.0,
        "maintenance_event": 0.0,
        "failure_probability": 0.0,
        "failure_event": 0.0,
        "cooling_degradation": 0.0,
    }


def step(
    prev: Mapping[str, float],
    noise: Mapping[str, float],
    hour_index: int,
    intervention: Mapping[str, Any] | None,
    static: Mapping[str, Any],
    equations: Mapping[str, float] | None = None,
) -> dict[str, float]:
    """One structural assignment, in causal order."""

    p = equations or EQ
    iv = intervention or {}
    age = float(static["age"])
    diurnal = math.sin(2.0 * math.pi * (hour_index % 24) / 24.0 - 0.6)
    season = math.sin(2.0 * math.pi * (hour_index % (24 * 90)) / (24.0 * 90))

    grid = clip(p["grid_ar"] * float(prev["grid_stress"]) + p["grid_shock"] * float(noise["grid"]), -6.0, 6.0)

    ambient = clip(
        p["ambient_base"]
        + p["ambient_diurnal"] * diurnal
        + p["ambient_season"] * season
        + p["ambient_ar"] * (float(prev["ambient_temp_c"]) - p["ambient_base"])
        + p["ambient_shock"] * float(noise["ambient"]),
        -8.0,
        48.0,
    )

    maint_logit = (
        p["maint_intercept"]
        + p["maint_insulation"] * (80.0 - float(prev["insulation_health"]))
        + p["maint_moisture"] * (float(prev["oil_moisture_ppm"]) - 12.0)
        + p["maint_age"] * (age - 10.0)
    )
    forced = iv.get("maintenance_forced", None)
    if forced is None:
        maintenance = 1.0 if float(noise["maint_u"]) < sigmoid(maint_logit) else 0.0
    else:
        maintenance = 1.0 if bool(forced) else 0.0

    load = (
        p["load_base"]
        + float(static["load_bias"])
        + p["load_diurnal"] * diurnal
        + p["load_grid"] * grid
        + p["load_age"] * age
        + p["load_shock"] * float(noise["load"])
    )
    load = clip(load, 15.0, 120.0)
    if iv.get("load_setpoint") is not None:
        load = clip(float(iv["load_setpoint"]), 15.0, 120.0)
    elif iv.get("load_scale") is not None:
        load = clip(load * float(iv["load_scale"]), 15.0, 120.0)

    voltage = (
        p["voltage_base"]
        + p["voltage_load"] * (load - 60.0)
        + p["voltage_grid"] * grid
        + p["voltage_shock"] * float(noise["voltage"])
    )
    if iv.get("voltage_setpoint") is not None:
        voltage = float(iv["voltage_setpoint"])
    voltage = clip(voltage, -2.0, 12.0)

    overload = 1.0 if load >= p["overload_threshold"] else 0.0

    cooling = (
        float(prev["cooling_efficiency"]) * p["cooling_persist"]
        - p["cooling_overload_damage"] * float(prev["overload_event"])
    )
    if maintenance == 1.0:
        cooling += p["cooling_maint"]
    cooling += float(iv.get("cooling_delta") or 0.0)
    cooling = clip(cooling, 0.40, 1.0)

    moisture = (
        float(prev["oil_moisture_ppm"])
        + p["moisture_cooling"] * (1.15 - cooling)
        + p["moisture_ambient"] * max(ambient - 24.0, 0.0)
        + p["moisture_age"] * age
        - (p["moisture_maint"] if maintenance == 1.0 else 0.0)
        + p["moisture_shock"] * float(noise["moisture"])
    )
    moisture = clip(moisture, 3.0, 50.0)

    thermal_target = (
        p["winding_offset"]
        + p["winding_load"] * load * (1.22 - p["winding_cooling"] * cooling)
        + p["winding_ambient"] * (ambient - 20.0)
    )
    winding = clip(
        p["winding_ar"] * float(prev["winding_temp_c"])
        + (1.0 - p["winding_ar"]) * thermal_target
        + p["winding_shock"] * float(noise["winding"]),
        5.0,
        160.0,
    )

    oil_target = 0.72 * winding + 0.15 * ambient + 10.0 * (1.0 - cooling)
    oil = clip(
        p["oil_ar"] * float(prev["oil_temp_c"]) + (1.0 - p["oil_ar"]) * oil_target + p["oil_shock"] * float(noise["oil"]),
        5.0,
        140.0,
    )

    insulation = float(prev["insulation_health"]) - (
        p["insul_winding"] * max(winding - p["insul_winding_threshold"], 0.0)
        + p["insul_moisture"] * max(moisture - p["insul_moisture_threshold"], 0.0)
        + p["insul_overload"] * overload
        + p["insul_oil"] * max(oil - p["insul_oil_threshold"], 0.0)
        + p["insul_age"] * age
    )
    if maintenance == 1.0:
        insulation += p["insul_maint"]
    insulation = clip(insulation, 1.0, 100.0)

    logit = (
        p["risk_intercept"]
        + p["risk_insulation"] * (100.0 - insulation) / 10.0
        + p["risk_winding"] * max(winding - p["risk_winding_threshold"], 0.0)
        + p["risk_moisture"] * max(moisture - p["risk_moisture_threshold"], 0.0)
        + p["risk_age"] * max(age - p["risk_age_threshold"], 0.0)
        + p["risk_oil"] * max(oil - p["risk_oil_threshold"], 0.0)
        + p["risk_overload"] * overload
    )
    risk = sigmoid(logit)
    failure = 1.0 if float(noise["failure_u"]) < risk else 0.0
    cooling_degradation = 1.0 if (float(prev["cooling_efficiency"]) - cooling) > 0.008 and maintenance == 0.0 else 0.0

    return {
        "grid_stress": grid,
        "ambient_temp_c": ambient,
        "load_pct": load,
        "voltage_fluctuation_pct": voltage,
        "cooling_efficiency": cooling,
        "oil_moisture_ppm": moisture,
        "winding_temp_c": winding,
        "oil_temp_c": oil,
        "insulation_health": insulation,
        "overload_event": overload,
        "maintenance_event": maintenance,
        "failure_probability": risk,
        "failure_event": failure,
        "cooling_degradation": cooling_degradation,
    }


def horizon_failure_probability(risks: list[float]) -> float:
    survive = 1.0
    for risk in risks:
        survive *= 1.0 - float(risk)
    return 1.0 - survive


def draw_noise(rng: Any) -> dict[str, float]:
    return {
        "grid": float(rng.normal()),
        "ambient": float(rng.normal()),
        "load": float(rng.normal()),
        "voltage": float(rng.normal()),
        "moisture": float(rng.normal()),
        "winding": float(rng.normal()),
        "oil": float(rng.normal()),
        "maint_u": float(rng.random()),
        "failure_u": float(rng.random()),
    }


def rollout(
    initial: Mapping[str, float],
    static: Mapping[str, Any],
    noises: list[Mapping[str, float]],
    start_hour: int,
    intervention_at,
) -> list[dict[str, float]]:
    state = dict(initial)
    states: list[dict[str, float]] = []
    for index, noise in enumerate(noises):
        state = step(state, noise, start_hour + index, intervention_at(index), static)
        states.append(state)
    return states
