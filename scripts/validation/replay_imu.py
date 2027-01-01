"""Feed a native .imu.csv to the existing Python tracker, with no HID or network access."""

import argparse
import csv
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from src.tracking.orientation import Tracker

HEADER = [
    "device",
    "ns",
    "seq",
    "buttons",
    "trigger",
    "ax0",
    "ay0",
    "az0",
    "gx0",
    "gy0",
    "gz0",
    "ax1",
    "ay1",
    "az1",
    "gx1",
    "gy1",
    "gz1",
]


def replay(path, output):
    if ROOT in output.resolve().parents:
        raise ValueError("Keep recordings outside the repository")
    trackers = {}
    last = {}
    rows = []
    with path.open(newline="", encoding="ascii") as stream:
        reader = csv.reader(stream)
        if next(reader, []) != HEADER:
            raise ValueError("Expected native .imu.csv with both IMU halves")
        for row in reader:
            if len(row) != len(HEADER):
                raise ValueError(f"Incomplete frame at line {reader.line_num}")
            device, ns, seq, buttons, trigger = map(int, row[:5])
            samples = list(map(float, row[5:]))
            if (
                device < 0
                or ns <= last.get(device, -1)
                or not 0 <= seq < 16
                or not 0 <= trigger <= 255
                or not 0 <= buttons < 2**32
                or not all(math.isfinite(v) for v in samples)
            ):
                raise ValueError(f"Invalid sample at line {reader.line_num}")
            if device not in trackers:
                trackers[device] = Tracker()
            last[device] = ns
            halves = [(samples[i : i + 3], samples[i + 3 : i + 6]) for i in (0, 6)]
            q = trackers[device].update(ns / 1e9, seq, halves, buttons)
            if not q or not 0.98 <= math.hypot(*q) <= 1.02:
                raise ValueError(f"Invalid orientation at line {reader.line_num}")
            rows.append((device, ns, seq, *q))
    if not rows:
        raise ValueError("No complete frames to replay")
    with output.open("x", newline="", encoding="ascii") as stream:
        writer = csv.writer(stream)
        writer.writerow(["device", "ns", "seq", "w", "x", "y", "z"])
        writer.writerows(rows)
    print(
        f"Python reference replay: {len(rows)} reports across {len(trackers)} devices"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("recording", type=Path)
    parser.add_argument("output", type=Path, help="New CSV outside the source tree")
    args = parser.parse_args()
    replay(args.recording, args.output)
