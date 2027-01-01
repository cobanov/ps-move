"""Check saved OSC fields offline. Pipe stdout into the Rust compare_osc example.
Only selected sensor channels survive capture_osc.py. Never fill missing readings.
"""
import argparse
import gzip
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from src.bridge.osc_bridge import Bridge  # noqa: E402


class Reference:
    def send(self, bundle):
        self.packet = bundle.dgram


def records(path):
    reference = Reference()
    bridge = Bridge.__new__(Bridge)
    bridge.client = reference
    bridge.sent = 0
    bridge.live = set()
    slot = int(path.name.split('-')[1].split('.')[0])
    if slot not in (0, 1):
        raise ValueError("Unexpected controller slot")
    with gzip.open(path, "rt", encoding="utf8") as src:
        for line in src:
            row = json.loads(line)
            if "pose_frame" in row or "pose" in row:
                if (not row["pose_valid"] or row.get("pose_frame") != row["frame"]
                        or row.get("pose") != row["position"] + row["quat"]):
                    raise ValueError("Recorded pose does not match its controller frame")
            calibrated = bool(row["calibrated"])
            suffix = "" if calibrated else "_raw"
            sample = dict(
                timestamp=row["us"] / 1e6, frame=row["frame"],
                idle=bool(row["idle"]), trigger=row["trigger_raw"], battery=row["battery"],
                mag=row.get("mag"), quat=row.get("quat"),
                accel=row["accel"+suffix], gyro=row["gyro"+suffix],
                buttons={k[7:]: v for k, v in row.items() if k.startswith("button/")},
            )
            if "still" in row:
                sample["tracking"] = dict(still=bool(row["still"]), ready=bool(row["bias_ready"]),
                                          centers=row["centers"], biasDps=row.get("gyro_bias_dps"))
            if row["tracked"]:
                sample["optical"] = dict(
                    timestamp=sample["timestamp"] - row["optical_age_ms"] / 1000,
                    position=row["position"], uv=row["uv"],
                    diameter=row["diameter"], quality=row.get("optical_quality"),
                )
            bridge.frame(slot, sample, calibrated, row["hz"])
            yield [slot, sample, calibrated, row["hz"], reference.packet.hex()]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    folder = parser.parse_args().directory
    for path in sorted(folder.rglob("slot-*.jsonl.gz")):
        for record in records(path):
            print(json.dumps(record, separators=(",", ":"), allow_nan=False))
