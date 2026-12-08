import unittest
from unittest import mock

import pandas as pd

from ai.common import DATA, load_spec
from ai.evaluate import optimize_unit
from ai.policy_holdout import choose_plans, load_units, run_study, score_frozen


class PolicyHoldoutTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.spec = load_spec()
        cls.frame = pd.read_csv(DATA / "transformer_operations.csv")

    def test_two_runs_match_and_scoring_does_not_reselect(self):
        first = run_study(self.frame, self.spec)
        with mock.patch("ai.policy_holdout.optimize_unit", side_effect=AssertionError("scoring reselected a plan")):
            units = load_units(self.frame, self.spec)
            plans = first["units"]
            scored = score_frozen(units, plans, self.spec["costs"])
        second = run_study(self.frame, self.spec)
        self.assertEqual(first["summary"], second["summary"])
        self.assertEqual(len(scored), 10)
        self.assertEqual(
            [item["plan"] for item in scored],
            [item["plan"] for item in first["units"]],
        )
        self.assertNotEqual(
            [item["planningSeedRule"] for item in [first["configuration"]]],
            [item["evaluationSeedRule"] for item in [first["configuration"]]],
        )

    def test_choose_uses_the_optimizer_once_per_asset(self):
        units = load_units(self.frame, self.spec)
        with mock.patch("ai.policy_holdout.optimize_unit", wraps=optimize_unit) as wrapped:
            choose_plans(units, self.spec["costs"])
        self.assertEqual(wrapped.call_count, 10)


if __name__ == "__main__":
    unittest.main()
