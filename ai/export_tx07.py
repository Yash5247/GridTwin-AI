"""Write the committed TX-07 hourly series used by the browser incident."""

from __future__ import annotations

import pandas as pd

from ai.common import ART, DATA, dump_json, load_spec

FIELDS = [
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


def export_tx07(frame: pd.DataFrame, spec: dict) -> dict:
    unit = next(item for item in spec["units"] if item["id"] == "TX-07")
    rows_frame = frame.loc[frame["transformer_id"] == "TX-07"].sort_values("hour_index")
    rows = []
    for record in rows_frame.itertuples(index=False):
        item = {
            "timestamp": str(record.timestamp),
            "hourIndex": int(record.hour_index),
        }
        for field in FIELDS:
            item[field] = float(getattr(record, field))
        rows.append(item)
    return {
        "id": "TX-07",
        "name": unit["name"],
        "ageYears": float(unit["age"]),
        "loadBias": float(unit["load_bias"]),
        "rows": rows,
    }


def main() -> None:
    payload = export_tx07(pd.read_csv(DATA / "transformer_operations.csv"), load_spec())
    dump_json(ART / "tx07-series.json", payload)
    print(f"rows={len(payload['rows'])}", flush=True)


if __name__ == "__main__":
    main()
