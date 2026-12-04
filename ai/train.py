"""Predictive baselines. Accuracy is not the selection metric; PR-AUC is."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from sklearn.calibration import calibration_curve
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from ai.generate import add_fail_window, split_name

FEATURES = [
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
    "overload_event",
    "cooling_degradation",
]


def _metrics(y_true: np.ndarray, proba: np.ndarray, pred: np.ndarray) -> dict[str, Any]:
    tn, fp, fn, tp = confusion_matrix(y_true, pred, labels=[0, 1]).ravel()
    return {
        "precision": float(precision_score(y_true, pred, zero_division=0)),
        "recall": float(recall_score(y_true, pred, zero_division=0)),
        "f1": float(f1_score(y_true, pred, zero_division=0)),
        "rocAuc": float(roc_auc_score(y_true, proba)),
        "prAuc": float(average_precision_score(y_true, proba)),
        "brier": float(brier_score_loss(y_true, proba)),
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "positiveRate": float(y_true.mean()),
        "accuracy": float((pred == y_true).mean()),
    }


def _best_threshold(y_true: np.ndarray, proba: np.ndarray) -> float:
    best_t = 0.5
    best_f1 = -1.0
    for threshold in np.linspace(0.05, 0.95, 37):
        pred = (proba >= threshold).astype(int)
        score = f1_score(y_true, pred, zero_division=0)
        if score > best_f1:
            best_f1 = float(score)
            best_t = float(threshold)
    return best_t


def prepare(df: pd.DataFrame, hours: int) -> pd.DataFrame:
    labeled = add_fail_window(df)
    labeled = labeled.dropna(subset=["fail_24h"]).copy()
    labeled["split"] = labeled["hour_index"].map(lambda hour: split_name(int(hour), hours))
    return labeled[labeled["split"] != "drop"].copy()


def train_models(df: pd.DataFrame, hours: int) -> dict[str, Any]:
    labeled = prepare(df, hours)
    train = labeled[labeled["split"] == "train"]
    valid = labeled[labeled["split"] == "validation"]
    test = labeled[labeled["split"] == "test"]
    x_train = train[FEATURES]
    y_train = train["fail_24h"].to_numpy(dtype=int)
    x_valid = valid[FEATURES]
    y_valid = valid["fail_24h"].to_numpy(dtype=int)
    x_test = test[FEATURES]
    y_test = test["fail_24h"].to_numpy(dtype=int)

    models: dict[str, Any] = {}
    logistic = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(max_iter=600, class_weight="balanced")),
        ]
    )
    logistic.fit(x_train, y_train)
    models["logistic_regression"] = logistic

    forest = RandomForestClassifier(
        n_estimators=240,
        max_depth=8,
        min_samples_leaf=20,
        class_weight="balanced_subsample",
        random_state=42,
        n_jobs=-1,
    )
    forest.fit(x_train, y_train)
    models["random_forest"] = forest

    xgb_note = None
    try:
        from xgboost import XGBClassifier

        pos = max(int(y_train.sum()), 1)
        neg = max(int(len(y_train) - y_train.sum()), 1)
        xgb = XGBClassifier(
            n_estimators=220,
            max_depth=4,
            learning_rate=0.08,
            subsample=0.9,
            colsample_bytree=0.9,
            reg_lambda=1.0,
            objective="binary:logistic",
            eval_metric="aucpr",
            random_state=42,
            n_jobs=1,
            scale_pos_weight=neg / pos,
        )
        xgb.fit(x_train, y_train)
        models["xgboost"] = xgb
    except Exception as exc:  # pragma: no cover - environment dependent
        xgb_note = f"XGBoost was not used because training failed: {exc}"

    reports = []
    thresholds = {}
    test_probas = {}
    for name, model in models.items():
        valid_proba = model.predict_proba(x_valid)[:, 1]
        threshold = _best_threshold(y_valid, valid_proba)
        thresholds[name] = threshold
        test_proba = model.predict_proba(x_test)[:, 1]
        test_probas[name] = test_proba
        pred = (test_proba >= threshold).astype(int)
        report = _metrics(y_test, test_proba, pred)
        report["name"] = name
        report["threshold"] = threshold
        report["validationF1"] = float(f1_score(y_valid, (valid_proba >= threshold).astype(int), zero_division=0))
        reports.append(report)

    best = max(reports, key=lambda item: item["prAuc"])
    deployed_name = "logistic_regression"
    scaler: StandardScaler = logistic.named_steps["scaler"]
    clf: LogisticRegression = logistic.named_steps["clf"]
    deployed = {
        "name": deployed_name,
        "reason": "Standardized logistic regression is the deployed scorer because its coefficients are inspectable in the browser. The lab still reports every trained model. Selection for the research comparison uses PR-AUC, not accuracy.",
        "features": FEATURES,
        "mean": scaler.mean_.tolist(),
        "std": scaler.scale_.tolist(),
        "coef": clf.coef_[0].tolist(),
        "intercept": float(clf.intercept_[0]),
        "threshold": thresholds[deployed_name],
    }

    sample = x_test.iloc[:5]
    parity_rows = []
    for _, row in sample.iterrows():
        vector = [float(row[feature]) for feature in FEATURES]
        proba = float(logistic.predict_proba(pd.DataFrame([row[FEATURES].to_dict()]))[0, 1])
        parity_rows.append({"x": vector, "p": proba})

    rng = np.random.default_rng(42)
    take = min(900, len(x_test))
    chosen = rng.choice(len(x_test), size=take, replace=False)
    perm = permutation_importance(
        logistic,
        x_test.iloc[chosen],
        y_test[chosen],
        n_repeats=4,
        random_state=42,
        scoring="average_precision",
        n_jobs=1,
    )
    importance = [
        {
            "feature": feature,
            "importance": float(perm.importances_mean[index]),
            "std": float(perm.importances_std[index]),
            "note": "Permutation importance on the test set. This is associative, not a causal effect.",
        }
        for index, feature in enumerate(FEATURES)
    ]
    importance.sort(key=lambda item: abs(item["importance"]), reverse=True)

    deployed_proba = test_probas[deployed_name]
    fraction_positive, mean_predicted = calibration_curve(y_test, deployed_proba, n_bins=8, strategy="quantile")
    calibration = [
        {"predicted": float(pred), "empirical": float(emp)}
        for pred, emp in zip(mean_predicted, fraction_positive)
    ]

    return {
        "features": FEATURES,
        "rows": {
            "train": int(len(train)),
            "validation": int(len(valid)),
            "test": int(len(test)),
            "trainPositiveRate": float(y_train.mean()),
            "testPositiveRate": float(y_test.mean()),
        },
        "models": reports,
        "bestByPrAuc": best["name"],
        "deployedModel": deployed_name,
        "deployed": deployed,
        "importance": importance,
        "calibration": calibration,
        "scoreParity": parity_rows,
        "xgboostNote": xgb_note,
        "classImbalance": "class_weight balanced, balanced_subsample, or scale_pos_weight. Thresholds maximize validation F1 and are frozen before test scoring.",
    }
