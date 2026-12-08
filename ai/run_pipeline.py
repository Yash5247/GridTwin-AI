"""Run generation, training, discovery, inference, and evaluation."""

from __future__ import annotations

import hashlib

from ai.common import ART, SPEC_PATH, dump_json, load_spec
from ai.discover import discover
from ai.evaluate import build_evaluation, parity_artifact
from ai.generate import build_frame, fleet_payload, write_datasets
from ai.infer import infer
from ai.replay import write_replay
from ai.train import train_models


def main() -> None:
    spec = load_spec()
    print("Generating synthetic fleet...", flush=True)
    frame = build_frame(spec)
    written = write_datasets(spec, frame)
    print(f"  rows={written['rows']} events={written['events']}", flush=True)
    print(
        "  failure hour rate="
        f"{frame['failure_event'].mean():.4f} maintenance="
        f"{frame['maintenance_event'].mean():.4f} mean hourly risk="
        f"{frame['failure_probability'].mean():.4f}",
        flush=True,
    )

    print("Training predictive models...", flush=True)
    prediction = train_models(frame, int(spec["hours"]))
    for model in prediction["models"]:
        print(
            f"  {model['name']}: PR-AUC={model['prAuc']:.3f} ROC-AUC={model['rocAuc']:.3f} "
            f"F1={model['f1']:.3f} P={model['precision']:.3f} R={model['recall']:.3f}",
            flush=True,
        )

    print("Discovering causal structure...", flush=True)
    write_replay(frame, spec)
    discovery = discover(frame, spec)
    print(
        f"  selected={discovery['selectedMethod']} stability={discovery['stability']}",
        flush=True,
    )
    for name, payload in discovery["methods"].items():
        skeleton = payload["skeleton"]
        print(
            f"  {name}: precision={skeleton['precision']:.3f} recall={skeleton['recall']:.3f} "
            f"F1={skeleton['f1']:.3f} SHD={skeleton['structuralHammingDistance']}",
            flush=True,
        )

    print("Estimating intervention effects...", flush=True)
    inference = infer(frame, spec)
    for effect in inference["effects"]:
        print(
            f"  {effect['id']}: unadjusted={effect['unadjustedRiskDifference']} "
            f"adjusted={effect['adjusted']['estimate']} oracle={effect['oracle']['estimate']:.4f}",
            flush=True,
        )

    print("Evaluating policies, coverage, and parity...", flush=True)
    evaluation = build_evaluation(frame, spec, prediction, discovery, inference)
    evaluation["specHash"] = hashlib.sha256(SPEC_PATH.read_bytes()).hexdigest()[:16]
    fleet = fleet_payload(spec, frame)
    fleet["specHash"] = evaluation["specHash"]

    ART.mkdir(parents=True, exist_ok=True)
    dump_json(ART / "fleet.json", fleet)
    dump_json(ART / "model.json", prediction["deployed"])
    dump_json(ART / "evaluation.json", evaluation)
    dump_json(ART / "parity.json", parity_artifact(spec))
    dump_json(
        ART / "discovery.json",
        {
            "selectedMethod": discovery["selectedMethod"],
            "edges": discovery["methods"][discovery["selectedMethod"]]["edges"],
            "methods": {
                name: {"skeleton": payload["skeleton"], "edgeCount": len(payload["edges"])}
                for name, payload in discovery["methods"].items()
            },
        },
    )
    summary = evaluation["summary"]
    print("Summary", flush=True)
    for key, value in summary.items():
        print(f"  {key}: {value}", flush=True)


if __name__ == "__main__":
    main()
