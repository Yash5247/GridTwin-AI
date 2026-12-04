"""Lagged partial-correlation discovery and a linear NOTEARS comparison.

Thresholds are read from the frozen spec. Ground-truth F1 is not used to choose them
or to choose the displayed method.
"""

from __future__ import annotations

import math
from itertools import combinations
from typing import Any

import numpy as np
import pandas as pd
from scipy.linalg import expm
from scipy.optimize import minimize

VARIABLES = [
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
]


def _safe_corr(left: np.ndarray, right: np.ndarray) -> float:
    if float(np.std(left)) < 1e-8 or float(np.std(right)) < 1e-8:
        return 0.0
    value = np.corrcoef(left, right)[0, 1]
    if value is None or not np.isfinite(value):
        return 0.0
    return float(value)


def _fisher_p(correlation: float, n: int, conditioning: int) -> float:
    clipped = max(min(correlation, 0.999999), -0.999999)
    z = 0.5 * math.log((1 + clipped) / (1 - clipped))
    se = 1.0 / math.sqrt(max(n - conditioning - 3, 1))
    return math.erfc(abs(z / se) / math.sqrt(2))


def _residual(y: np.ndarray, z: np.ndarray | None) -> np.ndarray:
    if z is None or z.size == 0:
        return y - y.mean()
    design = np.column_stack([np.ones(len(y)), z])
    coef, *_ = np.linalg.lstsq(design, y, rcond=None)
    return y - design @ coef


def _partial(y: np.ndarray, x: np.ndarray, z: np.ndarray | None) -> tuple[float, float]:
    ry = _residual(y, z)
    rx = _residual(x, z)
    if float(ry.std()) < 1e-8 or float(rx.std()) < 1e-8:
        return 0.0, 1.0
    correlation = float(np.corrcoef(ry, rx)[0, 1])
    q = 0 if z is None or z.size == 0 else int(z.shape[1])
    return correlation, _fisher_p(correlation, len(y), q)


def _aligned(frame: pd.DataFrame, lags: list[int]) -> pd.DataFrame:
    pieces = []
    for _, group in frame.groupby("transformer_id", sort=False):
        group = group.sort_values("hour_index")
        block = pd.DataFrame(index=group.index)
        for variable in VARIABLES:
            series = group[variable].astype(float)
            series = series - series.mean()
            for lag in lags:
                block[f"{variable}__L{lag}"] = series.shift(lag)
        block["transformer_id"] = group["transformer_id"].to_numpy()
        pieces.append(block)
    out = pd.concat(pieces, ignore_index=True).dropna()
    return out


def lagged_pc(frame: pd.DataFrame, spec: dict[str, Any]) -> list[dict[str, Any]]:
    cfg = spec["discovery"]
    lags = [int(value) for value in cfg["lags"]]
    min_r = float(cfg["minAbsPartialR"])
    alpha = float(cfg["alpha"])
    max_cond = int(cfg["maxConditioning"])
    sinks = set(cfg["sinks"])
    aligned = _aligned(frame, lags)
    edges: list[dict[str, Any]] = []
    seen_undirected: set[tuple[str, str]] = set()

    for target in VARIABLES:
        y = aligned[f"{target}__L0"].to_numpy(dtype=float)
        candidates: list[tuple[str, int, float]] = []
        for source in VARIABLES:
            for lag in lags:
                if lag == 0 and source == target:
                    continue
                if lag == 0 and source > target:
                    # Contemporaneous tests are symmetric; visit each pair once.
                    continue
                x = aligned[f"{source}__L{lag}"].to_numpy(dtype=float)
                correlation = _safe_corr(y, x)
                if abs(correlation) >= min_r:
                    candidates.append((source, lag, correlation))
        candidates.sort(key=lambda item: abs(item[2]), reverse=True)

        for source, lag, _ in candidates:
            x = aligned[f"{source}__L{lag}"].to_numpy(dtype=float)
            others = [(s, l) for s, l, _ in candidates if not (s == source and l == lag)]
            best_r = _safe_corr(y, x)
            best_p = _fisher_p(best_r, len(y), 0)
            separated = abs(best_r) < min_r or best_p >= alpha
            cond_sizes = list(range(1, min(max_cond, len(others)) + 1))
            for size in cond_sizes:
                if separated:
                    break
                subsets = list(combinations(others[: max(size + 2, size)], size))[:12]
                for subset in subsets:
                    z = np.column_stack([aligned[f"{s}__L{l}"].to_numpy(dtype=float) for s, l in subset])
                    correlation, p_value = _partial(y, x, z)
                    if abs(correlation) < abs(best_r):
                        best_r, best_p = correlation, p_value
                    if abs(correlation) < min_r or p_value >= alpha:
                        separated = True
                        best_r, best_p = correlation, p_value
                        break
            if separated:
                continue
            directed = lag > 0 or target in sinks or source in sinks
            if lag == 0 and target not in sinks and source not in sinks:
                a, b = sorted([source, target])
                key = (a, b)
                if key in seen_undirected:
                    continue
                seen_undirected.add(key)
                edges.append(
                    {
                        "source": a,
                        "target": b,
                        "lag": 0,
                        "directed": False,
                        "partialR": best_r,
                        "p": best_p,
                        "method": "lagged-pc",
                    }
                )
            else:
                src, dst = (source, target)
                if source in sinks and target not in sinks and lag == 0:
                    src, dst = target, source
                edges.append(
                    {
                        "source": src,
                        "target": dst,
                        "lag": int(lag),
                        "directed": True,
                        "partialR": best_r,
                        "p": best_p,
                        "method": "lagged-pc",
                    }
                )
    return edges


def _notears(x: np.ndarray, lambda1: float = 0.2, max_iter: int = 12, threshold: float = 0.2) -> np.ndarray:
    n, d = x.shape
    x = (x - x.mean(axis=0)) / (x.std(axis=0) + 1e-8)

    def loss_and_grad(w: np.ndarray) -> tuple[float, np.ndarray]:
        return 0.5 / n * np.sum((x - x @ w) ** 2), -x.T @ (x - x @ w) / n

    rho = 1.0
    alpha = 0.0
    w_est = np.zeros(d * d)
    h_prev = np.inf
    for _ in range(max_iter):
        def objective(vec: np.ndarray) -> tuple[float, np.ndarray]:
            w = vec.reshape(d, d)
            loss, g_loss = loss_and_grad(w)
            h_grad_matrix = expm(w * w).T * w * 2
            h_val = np.trace(expm(w * w)) - d
            obj = loss + 0.5 * rho * h_val * h_val + alpha * h_val + lambda1 * np.abs(w).sum()
            grad = g_loss + (rho * h_val + alpha) * h_grad_matrix + lambda1 * np.sign(w)
            np.fill_diagonal(grad, 0.0)
            return float(obj), grad.reshape(-1)

        solved = minimize(objective, w_est, method="L-BFGS-B", jac=True, options={"maxiter": 40})
        w_est = solved.x
        w = w_est.reshape(d, d)
        h_new = float(np.trace(expm(w * w)) - d)
        if h_new > 0.25 * h_prev:
            rho = min(rho * 10, 1e8)
        alpha += rho * h_new
        h_prev = h_new
        if abs(h_new) < 1e-6:
            break
    w = w_est.reshape(d, d)
    np.fill_diagonal(w, 0.0)
    w[np.abs(w) < threshold] = 0.0
    return w


def notears_edges(frame: pd.DataFrame) -> list[dict[str, Any]]:
    parts = []
    for _, group in frame.groupby("transformer_id", sort=False):
        block = group[VARIABLES].astype(float)
        parts.append(block - block.mean())
    pooled = pd.concat(parts, ignore_index=True)
    rng = np.random.default_rng(7)
    take = min(1800, len(pooled))
    chosen = rng.choice(len(pooled), size=take, replace=False)
    weight = _notears(pooled.iloc[chosen].to_numpy(dtype=float))
    edges = []
    for i, source in enumerate(VARIABLES):
        for j, target in enumerate(VARIABLES):
            if i == j or weight[i, j] == 0:
                continue
            edges.append(
                {
                    "source": source,
                    "target": target,
                    "lag": 0,
                    "directed": True,
                    "partialR": float(weight[i, j]),
                    "p": None,
                    "method": "notears-linear",
                }
            )
    return edges


def _skeleton(edges: list[dict[str, Any]]) -> set[tuple[str, str]]:
    pairs = set()
    for edge in edges:
        if edge["source"] == edge["target"]:
            continue
        pairs.add(tuple(sorted((edge["source"], edge["target"]))))
    return pairs


def _stability(frame: pd.DataFrame, spec: dict[str, Any]) -> dict[str, float]:
    ids = list(frame["transformer_id"].unique())
    pc_sets = []
    nt_sets = []
    for transformer_id in ids:
        group = frame[frame["transformer_id"] == transformer_id]
        pc_sets.append(_skeleton(lagged_pc(group, spec)))
        try:
            block = group[VARIABLES].astype(float)
            block = block - block.mean()
            weight = _notears(block.sample(min(700, len(block)), random_state=3).to_numpy(dtype=float), max_iter=6)
            pairs = set()
            for i, source in enumerate(VARIABLES):
                for j, target in enumerate(VARIABLES):
                    if i != j and weight[i, j] != 0:
                        pairs.add(tuple(sorted((source, target))))
            nt_sets.append(pairs)
        except Exception:
            nt_sets.append(set())

    def mean_jaccard(sets: list[set[tuple[str, str]]]) -> float:
        scores = []
        for a, b in combinations(sets, 2):
            union = a | b
            scores.append(1.0 if not union else len(a & b) / len(union))
        return float(np.mean(scores)) if scores else 0.0

    return {"lagged-pc": mean_jaccard(pc_sets), "notears-linear": mean_jaccard(nt_sets)}


def ground_truth_pairs(spec: dict[str, Any]) -> set[tuple[str, str]]:
    allowed = set(VARIABLES)
    pairs = set()
    for source, target, _lag in spec["structuralEdges"]:
        if source == target:
            continue
        if source in allowed and target in allowed:
            pairs.add(tuple(sorted((source, target))))
    return pairs


def score_skeleton(predicted: set[tuple[str, str]], truth: set[tuple[str, str]]) -> dict[str, float]:
    tp = len(predicted & truth)
    fp = len(predicted - truth)
    fn = len(truth - predicted)
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    shd = fp + fn
    return {
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "structuralHammingDistance": shd,
        "truePositives": tp,
        "falsePositives": fp,
        "falseNegatives": fn,
    }


def discover(frame: pd.DataFrame, spec: dict[str, Any]) -> dict[str, Any]:
    pc = lagged_pc(frame, spec)
    try:
        nt = notears_edges(frame)
        nt_error = None
    except Exception as exc:  # pragma: no cover
        nt = []
        nt_error = str(exc)
    stability = _stability(frame, spec)
    selected = max(stability, key=stability.get)
    truth = ground_truth_pairs(spec)
    pc_score = score_skeleton(_skeleton(pc), truth)
    nt_score = score_skeleton(_skeleton(nt), truth)
    return {
        "variables": VARIABLES,
        "excludedFromDiscovery": ["equipment_age_years"],
        "exclusionReason": "Age is constant within a transformer. It is taken from the asset registry and is not identifiable from within-unit SCADA variation after demeaning.",
        "selectionRule": spec["discovery"]["selectionRule"],
        "stability": stability,
        "selectedMethod": selected,
        "methods": {
            "lagged-pc": {"edges": pc, "skeleton": pc_score},
            "notears-linear": {"edges": nt, "skeleton": nt_score, "error": nt_error},
        },
        "assumptions": [
            "Within-transformer series are demeaned before discovery.",
            "Lagged edges are oriented by time. Contemporaneous edges stay unoriented unless a declared sink forces the direction into failure probability.",
            "Conditioning sets are limited to three predictors. This is an approximation of PC, not a complete search of every subset.",
            "Thresholds were frozen in scm_spec.json before the ground-truth score was computed.",
        ],
    }
