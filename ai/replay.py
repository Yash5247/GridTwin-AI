"""Refit the TX-07 discovery graph as successive weeks of observations arrive."""

import pandas as pd

from ai.common import ART, DATA, dump_json, load_spec
from ai.discover import lagged_pc


def write_replay(frame, spec):
    unit = frame.loc[frame["transformer_id"] == "TX-07"].sort_values("hour_index")
    windows = []
    for stop in range(168, len(unit) + 1, 168):
        week = unit.iloc[stop - 168:stop]
        edges = lagged_pc(week, spec)
        windows.append({
            "lastHour": int(week.iloc[-1]["hour_index"]),
            "edges": [{k: e[k] for k in ("source", "target", "lag", "directed")} for e in edges],
        })
    dump_json(ART / "discovery-replay.json", windows)


if __name__ == "__main__":
    write_replay(pd.read_csv(DATA / "transformer_operations.csv"), load_spec())
