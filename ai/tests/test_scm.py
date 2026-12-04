"""Property tests for the structural assignment. These do not use ground-truth scores."""

from __future__ import annotations

import unittest

from ai.common import load_spec
from ai.scm import horizon_failure_probability, initial_state, step

SPEC = load_spec()
UNIT = SPEC["units"][6]


def _noise(**overrides):
    base = {
        "grid": 0.0,
        "ambient": 0.0,
        "load": 0.0,
        "voltage": 0.0,
        "moisture": 0.0,
        "winding": 0.0,
        "oil": 0.0,
        "maint_u": 0.99,
        "failure_u": 0.99,
    }
    base.update(overrides)
    return base


class StructuralTests(unittest.TestCase):
    def test_voltage_intervention_has_no_downstream_effect(self):
        static = {"age": UNIT["age"], "load_bias": UNIT["load_bias"]}
        state = initial_state(UNIT)
        left = state
        right = state
        for hour in range(12):
            noise = _noise(grid=0.2, load=0.3, winding=-0.1)
            left = step(left, noise, hour, None, static)
            right = step(right, noise, hour, {"voltage_setpoint": 0.1}, static)
            self.assertNotEqual(left["voltage_fluctuation_pct"], right["voltage_fluctuation_pct"])
            self.assertAlmostEqual(left["winding_temp_c"], right["winding_temp_c"])
            self.assertAlmostEqual(left["failure_probability"], right["failure_probability"])
            self.assertAlmostEqual(left["insulation_health"], right["insulation_health"])

    def test_load_reduction_lowers_winding_temperature(self):
        static = {"age": UNIT["age"], "load_bias": UNIT["load_bias"]}
        hot = initial_state(UNIT)
        natural = hot
        reduced = hot
        for hour in range(10):
            noise = _noise()
            natural = step(natural, noise, hour, None, static)
            reduced = step(reduced, noise, hour, {"load_scale": 0.7}, static)
        self.assertLess(reduced["load_pct"], natural["load_pct"])
        self.assertLess(reduced["winding_temp_c"], natural["winding_temp_c"])

    def test_forced_maintenance_raises_insulation(self):
        static = {"age": 30.0, "load_bias": 8.0}
        state = initial_state(UNIT)
        noise = _noise()
        treated = step(state, noise, 4, {"maintenance_forced": True}, static)
        withheld = step(state, noise, 4, {"maintenance_forced": False}, static)
        self.assertGreater(treated["insulation_health"], withheld["insulation_health"])
        self.assertGreater(treated["cooling_efficiency"], withheld["cooling_efficiency"])
        self.assertLess(treated["oil_moisture_ppm"], withheld["oil_moisture_ppm"])

    def test_same_seed_is_deterministic(self):
        static = {"age": 12.0, "load_bias": 0.0}
        state = initial_state(SPEC["units"][0])
        noise = _noise(grid=0.4, ambient=-0.2, load=0.7, moisture=0.2, failure_u=0.01)
        a = step(state, noise, 15, None, static)
        b = step(state, noise, 15, None, static)
        self.assertEqual(a, b)

    def test_horizon_probability_is_bounded(self):
        self.assertAlmostEqual(horizon_failure_probability([0.0, 0.0, 0.0]), 0.0)
        self.assertGreater(horizon_failure_probability([0.1, 0.1]), 0.1)
        self.assertLess(horizon_failure_probability([0.1, 0.1]), 1.0)


if __name__ == "__main__":
    unittest.main()
