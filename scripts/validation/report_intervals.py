"""Measure a native CSV without hardware access, identifiers or inferred sensor data."""
import argparse
from collections import Counter, defaultdict
import csv
from math import ceil
from pathlib import Path
from statistics import median


def summarize(path):
    samples = defaultdict(list)
    with path.open(newline="", encoding="utf-8-sig") as reader:
        for row in csv.DictReader(reader):
            t, seq = int(row["ns"]), int(row["seq"])
            stream = samples[int(row["device"])]
            if (stream and t < stream[-1][0]) or not (0 <= seq <= 15):
                raise ValueError("Invalid sequence or nonmonotonic device time")
            stream.append((t, seq))
    if not samples:
        raise ValueError("Empty recording")
    gaps = {}
    for device, stream in sorted(samples.items()):
        if len(stream) < 2 or stream[-1][0] <= stream[0][0]:
            raise ValueError("Recording too short")
        intervals = [(ta, tb, (b-a) & 15) for (ta, a), (tb, b) in zip(stream, stream[1:])]
        gaps[device] = [(a, b) for a, b, step in intervals if step > 1]
        counts = Counter(step for _, _, step in intervals)
        dt = sorted((b-a)/1e6 for a, b, _ in intervals)
        hz = (len(stream)-1)*1e9/(stream[-1][0]-stream[0][0])
        print(f"device {device} · {len(stream)} reports · {hz:.2f} Hz · median {median(dt):.2f} ms"
              f" · p95 {dt[ceil(.95*len(dt))-1]:.2f} ms · max {dt[-1]:.2f} ms")
        print(f"repeats {counts[0]} · jumps {len(gaps[device])} · steps {dict(sorted(counts.items()))}")
        for step in sorted(counts):
            durations = [(b-a)/1e6 for a, b, n in intervals if n == step]
            print(f"  step {step} · median {median(durations):.2f} ms")
    for device, spans in gaps.items():
        for other, stream in sorted(samples.items()):
            if other == device:
                continue
            # Count only fully covered gaps in the shared observation period.
            eligible = [(a, b) for a, b in spans if stream[0][0] <= a and stream[-1][0] >= b]
            from bisect import bisect_right
            times = [t for t, _ in stream]
            during = sum(times[bisect_right(times, a)] < b for a, b in eligible)
            print(f"device {other} delivered during {during}/{len(eligible)} of device {device}'s jumps")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("path", type=Path)
    summarize(parser.parse_args().path)
