"""Passively measure Move Studio's local OSC output. No HID or camera access."""

import argparse
import gzip
import itertools
import json
import math
import socket
from collections import defaultdict
from pathlib import Path
from statistics import median
from time import perf_counter_ns

from pythonosc.osc_bundle import OscBundle, ParseError

# Do not retain opaque fields, absolute timestamps, device identifiers or images.
FIELDS = {
    "frame",
    "hz",
    "trigger_raw",
    "battery",
    "calibrated",
    "accel",
    "gyro",
    "accel_raw",
    "gyro_raw",
    "mag",
    "quat",
    "idle",
    "tracked",
    "pose_valid",
    "pose_frame",
    "pose",
    "optical_quality",
    "gyro_bias_dps",
    "position",
    "uv",
    "diameter",
    "optical_age_ms",
    "still",
    "bias_ready",
    "centers",
}
BUTTONS = {
    "button/" + k
    for k in [
        "square",
        "circle",
        "triangle",
        "cross",
        "move",
        "start",
        "select",
        "ps",
        "t",
    ]
}


def decode(packet):
    if not packet.startswith(b"#bundle\0"):
        return None
    try:
        values = {}
        slot = None
        for message in OscBundle(packet):
            path = message.address.split("/", 3)
            if len(path) != 4 or path[1] != "move" or path[2] not in ("0", "1"):
                return None
            if slot is not None and slot != int(path[2]):
                return None
            slot = int(path[2])
            key = path[3]
            if key in FIELDS or key in BUTTONS:
                args = message.params
                if not args or not all(
                    type(v) in (float, int) and math.isfinite(v) for v in args
                ):
                    return None
                values[key] = args[0] if len(args) == 1 else args
        if type(values.get("frame")) is int and type(values.get("trigger_raw")) is int:
            return slot, values
    except (ParseError, ValueError, IndexError, AttributeError, TypeError):
        return None


def summary(rows):
    times = [r["us"] for r in rows]
    intervals = sorted((y - x) / 1000 for x, y in itertools.pairwise(times))
    delta = [y["frame"] - x["frame"] for x, y in itertools.pairwise(rows)]
    triggers = [r["trigger_raw"] for r in rows]
    span = (times[-1] - times[0]) / 1e6
    return {
        "samples": len(rows),
        "span_s": round(span, 3),
        "hz": round(len(intervals) / span, 2) if span else None,
        "median_ms": median(intervals) if intervals else None,
        "p95_ms": intervals[math.ceil(0.95 * len(intervals)) - 1]
        if intervals
        else None,
        "max_ms": max(intervals, default=None),
        "osc_frame_gaps": sum(max(0, d - 1) for d in delta),
        "resets_or_duplicates": sum(d <= 0 for d in delta),
        "trigger": [min(triggers), max(triggers)],
        "buttons": sorted(k[7:] for k in BUTTONS if any(r.get(k) for r in rows)),
        "chord_frames": sum(
            sum(bool(r.get(k)) for k in BUTTONS if k != "button/t") >= 2 for r in rows
        ),
        "tracked": sum(bool(r.get("tracked")) for r in rows),
        "still": sum(bool(r.get("still")) for r in rows),
        "idle": sum(bool(r.get("idle")) for r in rows),
        "quaternions": sum(
            isinstance(r.get("quat"), list) and len(r["quat"]) == 4 for r in rows
        ),
    }


def capture(out, seconds, port):
    if Path(__file__).resolve().parents[2] in (out.resolve(), *out.resolve().parents):
        raise SystemExit("Keep captures outside the repository.")
    by_slot = defaultdict(list)
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        sock.bind(("127.0.0.1", port))
        out.mkdir(parents=True, exist_ok=False)
        sock.settimeout(0.25)
        print("Listening to loopback OSC", flush=True)
        start = perf_counter_ns()
        end = start + int(seconds * 1e9)
        while perf_counter_ns() < end:
            try:
                packet = sock.recv(65535)
            except TimeoutError:
                continue
            now = perf_counter_ns()
            if now > end:
                break
            result = decode(packet)
            if result:
                slot, values = result
                by_slot[slot].append({"us": (now - start) // 1000, **values})
    if not by_slot:
        raise SystemExit(
            "No Move OSC frames. Check the bridge and Bluetooth connection."
        )
    stats = {}
    for slot, rows in by_slot.items():
        stats[str(slot)] = summary(rows)
        with gzip.open(out / f"slot-{slot}.jsonl.gz", "wt", encoding="utf8") as f:
            for row in rows:
                f.write(json.dumps(row, separators=(",", ":")) + "\n")
    (out / "osc.json").write_text(json.dumps(stats, indent=2) + "\n", encoding="utf8")
    print(json.dumps(stats))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "output", type=Path, help="New directory outside the source tree"
    )
    parser.add_argument("--seconds", type=float, default=62)
    parser.add_argument("--port", type=int, default=9000)
    args = parser.parse_args()
    if not 0 < args.seconds <= 600:
        parser.error("Choose a duration greater than 0 and at most 600 seconds.")
    capture(args.output, args.seconds, args.port)
