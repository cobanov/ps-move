"""Compare the two production detectors on a user's local, mirrored camera preview.
No camera access, frame storage, sensor generation, or network connection.
"""
import argparse
from collections import Counter, defaultdict
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
import time

import cv2 as cv

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from src.tracking.optical import Ball, DEFAULT_F  # noqa: E402


def summary(values):
    data = sorted(values)
    if not data:
        return "n/a"
    return "median %.2f p95 %.2f" % tuple(data[math.ceil(p * len(data))-1] for p in (0.5, 0.95))


def run(args):
    if not args.recording.is_file():
        raise ValueError("Local recording required")
    clip = cv.VideoCapture(str(args.recording.resolve()))
    fps = clip.get(cv.CAP_PROP_FPS)
    if fps <= 0 or args.frames < 1 or args.first < 0:
        raise ValueError("Check input video and frame range")
    x, y, w, h = args.crop
    if min(x, y) < 0 or min(w, h) <= 0 or abs(w/h - 4/3) > .01:
        raise ValueError("Use a 4:3 camera image area")
    clip.set(cv.CAP_PROP_POS_FRAMES, args.first)
    reference = [Ball(0), Ball(1)]
    counts = [Counter(), Counter()]
    timings = defaultdict(list)
    metrics = [defaultdict(list), defaultdict(list)]
    binary = ROOT / "desktop/target/release/examples/compare_optical.exe"
    with subprocess.Popen([binary], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        try:
            for i in range(args.frames):
                ok, img = clip.read()
                if not ok or y+h > img.shape[0] or x+w > img.shape[1]:
                    raise ValueError("Missing frame or invalid crop")
                frame = cv.resize(img[y:y+h, x:x+w], (640, 480))
                if not args.raw:
                    frame = cv.flip(frame, 1)
                t = (args.first+i)/fps
                proc.stdin.write(struct.pack("<d", t))
                proc.stdin.write(frame.tobytes())
                proc.stdin.flush()
                rust = json.loads(proc.stdout.readline())
                start = time.perf_counter_ns()
                hsv = cv.cvtColor(cv.flip(frame, 1), cv.COLOR_BGR2HSV)
                old = [b.locate(hsv, t, DEFAULT_F) for b in reference]
                timings["opencv_us"].append((time.perf_counter_ns()-start)/1000)
                timings["rust_us"].append(rust["us"])
                for slot, (a, b) in enumerate(zip(old, rust["observations"])):
                    counts[slot][("neither", "rust_only", "opencv_only", "both")[2*bool(a)+bool(b)]] += 1
                    if args.mismatches and bool(a) != bool(b):
                        print("different observation", i, slot, "Rust" if b else "OpenCV",
                              "diameter", round((a or b)["diameter"], 2))
                    if a and b:
                        u, v = [p-q for p, q in zip(a["uv"], b["uv"])]
                        metrics[slot]["center_px"].append(math.hypot(640*u, 480*v))
                        metrics[slot]["diameter_px"].append(abs(a["diameter"]-b["diameter"]))
                        metrics[slot]["depth_delta_pct"].append(abs(a["diameter"]/b["diameter"]-1)*100)
        finally:
            clip.release()
            proc.stdin.close()
        if proc.wait(timeout=10):
            raise RuntimeError("Rust detector failed")
    print(args.frames, "frames", fps, "fps")
    for slot in (0, 1):
        print("slot", slot, dict(counts[slot]))
        for k, v in metrics[slot].items():
            print(k, summary(v))
    for k, v in timings.items():
        print(k, summary(v))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("recording", type=Path)
    parser.add_argument("--crop", nargs=4, type=int, default=(0, 0, 640, 480))
    parser.add_argument("--raw", action="store_true", help="Use an unmirrored recording")
    parser.add_argument("--first", type=int, default=0)
    parser.add_argument("--frames", type=int, required=True)
    parser.add_argument("--mismatches", action="store_true")
    run(parser.parse_args())
