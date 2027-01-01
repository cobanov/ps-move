import { useEffect, useRef, useState, type CSSProperties } from "react";
import { model } from "../../../ui/wand.js";
import type { Device, Command, Vec3 } from "../../../sdk/typescript/index.ts";

export type Send = (id: number, action: Command, value?: unknown) => void;
const axes = ["#ff948e", "#6ce8b3", "#8fb6ff"];
const sensors = [
  ["accel", "Accelerometer", "g", 1.5],
  ["gyro", "Gyroscope", "rad/s", 3],
  ["mag", "Magnetometer", "raw", 512],
] as const;
const colors = [
  "#3bd5ee",
  "#5d83ff",
  "#bb96ff",
  "#ff659a",
  "#ff7e57",
  "#dded69",
  "#000000",
];
const inputs = [
  ["square", "Square", "□", "#f5a3cd"],
  ["triangle", "Triangle", "△", "#6ce8b3"],
  ["circle", "Circle", "○", "#ff968e"],
  ["cross", "Cross", "×", "#92beff"],
  ["move", "Move"],
  ["t", "T"],
  ["select", "Select"],
  ["ps", "PS"],
  ["start", "Start"],
];

function Graph({
  sensor,
  device,
}: {
  sensor: (typeof sensors)[number];
  device?: Device;
}) {
  const [name, label, unit, base] = sensor;
  const sample = device?.data;
  const values = sample?.[name];
  const raw = name === "mag" || device?.calibrated === false;
  const history = useRef<[number, ...Vec3][]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    history.current = [];
  }, [device?.id, sample?.session]);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const w = el.clientWidth,
      h = el.clientHeight,
      k = Math.min(2, devicePixelRatio);
    if (!w || !h) return;
    if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) {
      el.width = Math.round(w * k);
      el.height = Math.round(h * k);
    }
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const points = history.current;
    if (!sample || !values) {
      points.length = 0;
      return;
    }
    const t = sample.timestamp;
    if (
      points.length &&
      (t < points.at(-1)![0] || t - points.at(-1)![0] > 0.55)
    )
      points.length = 0;
    if (t !== points.at(-1)?.[0]) points.push([t, ...values]);
    while (points.length && points[0][0] < t - 5) points.shift();
    let scale: number = base;
    for (const [, x, y, z] of points)
      scale = Math.max(scale, Math.abs(x), Math.abs(y), Math.abs(z));
    ctx.lineWidth = 1.55;
    ctx.lineJoin = "round";
    axes.forEach((color, i) => {
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.beginPath();
      let last = -Infinity,
        x = 0,
        y = 0;
      for (const p of points) {
        x = (w - 3) * (1 - (t - p[0]) / 5);
        y = h * (0.5 - (0.44 * p[i + 1]) / scale);
        if (p[0] - last > 0.18) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        last = p[0];
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 2.3, 0, Math.PI * 2);
      ctx.fill();
    });
  }, [sample, values, base]);
  return (
    <div className="graph">
      <div className="sensor">
        {label}
        <span className="unit">{raw ? "raw" : unit}</span>
      </div>
      <div className="plot">
        <canvas ref={canvas} aria-label={label + " · 5 s"} />
      </div>
      <div className="values">
        {axes.map((color, i) => (
          <span className={values ? "" : "missing"} key={color}>
            {values ? values[i].toFixed(raw ? 0 : 2) : "—"}
          </span>
        ))}
      </div>
    </div>
  );
}

function Wand({
  device,
  locked,
  status,
}: {
  device?: Device;
  locked: boolean;
  status: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const view = useRef<ReturnType<typeof model> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = stage.current!;
    try {
      view.current = model(el);
    } catch {
      setFailed(true);
    }
    return () => {
      view.current?.dispose();
      view.current = null;
      el.querySelector("canvas")?.remove();
    };
  }, []);
  useEffect(() => {
    view.current?.draw(device ?? { color: "#000000", data: null }, locked);
  }, [device, locked]);
  return (
    <div className="stage" ref={stage}>
      <div className="scope" />
      <span className="preview">{failed ? "WebGL unavailable" : status}</span>
    </div>
  );
}

export function Controller({
  left,
  id,
  d,
  eye,
  send,
}: {
  left: boolean;
  id: number;
  d?: Device;
  eye: boolean;
  send: Send;
}) {
  const a = d?.data,
    tr = a?.tracking,
    usb = d?.link === "USB",
    locked = !!(eye && d && !usb);
  const side = left ? "Left" : "Right",
    color = d?.color ?? "#000000";
  const status = !d
    ? "Offline"
    : usb
      ? "USB"
      : !a
        ? "Waiting"
        : d.idle
          ? "LED off · live"
          : "Bluetooth";
  const pos = eye ? a?.optical : null;
  const [flash, setFlash] = useState("");
  const centers = useRef<number | undefined>(undefined);
  useEffect(() => {
    const last = centers.current;
    centers.current = tr?.centers;
    if (!tr || last === undefined || last === tr.centers) {
      setFlash("");
      return;
    }
    setFlash(tr.mode === "pose" ? "Pose reset" : "Heading reset");
    const timer = setTimeout(() => setFlash(""), 1650);
    return () => clearTimeout(timer);
  }, [tr?.centers, tr?.mode, a?.session]);
  return (
    <article
      className={
        (left ? "left" : "right") +
        (a ? " active" : "") +
        (locked ? " locked" : "")
      }
      data-slot={id}
      aria-label={side + " controller and motion"}
    >
      <section className="controller">
        <div className="title">
          <span className="hand">{side[0]}</span>
          <h1>Move 0{id + 1}</h1>
          <span className="model">{d?.model}</span>
        </div>
        <div className="metrics">
          <span
            className="link"
            title={
              d?.idle
                ? "Lift or press a button to relight. Bluetooth is still active."
                : ""
            }
          >
            <svg className="icon">
              <use href={usb ? "#usbIcon" : "#btIcon"} />
            </svg>
            <span>{status}</span>
          </span>
          <span
            className="rate"
            title={
              d?.stats
                ? "Sequence jumps " +
                  d.stats.sequenceJumps +
                  " · repeats " +
                  d.stats.repeats
                : ""
            }
          >
            {d?.hz ? Math.round(d.hz) : "—"} Hz
          </span>
          <span className="battery">
            <svg className="icon">
              <use href="#batteryIcon" />
            </svg>
            <span>{a?.batteryText ?? "—"}</span>
          </span>
        </div>
        <Wand
          device={d}
          locked={locked}
          status={a ? "" : usb ? "USB preview" : status}
        />
        <div className={"xyz" + (pos ? " found" : "")}>
          <div className="positionHead">
            <strong>Position</strong>
            <small className="posState">
              {pos
                ? a?.quat
                  ? "6DoF · m"
                  : "3D · m"
                : !a
                  ? "Bluetooth required"
                  : eye
                    ? "Not visible"
                    : "Camera off"}
            </small>
          </div>
          <div
            className="coords"
            title={
              pos
                ? pos.diameter.toFixed(1) +
                  " px · " +
                  Math.round(pos.quality * 100) +
                  "%"
                : "X right · Y up · Z away from camera"
            }
          >
            {["X", "Y", "Z"].map((axis, i) => (
              <span key={axis}>
                <i>{axis}</i>
                <b>{pos?.position[i].toFixed(2) ?? "—"}</b>
              </span>
            ))}
          </div>
        </div>
        <div className="controls">
          <div className="row">
            <h2>Inputs</h2>
            <span className="inputstate mono">
              {usb ? "Output only" : a ? "Live" : status}
            </span>
          </div>
          <div className="keys">
            {inputs.map(([key, label, symbol, tint]) => (
              <div key={key} className={"key" + (a?.buttons[key] ? " on" : "")}>
                {symbol && (
                  <span style={{ color: tint, fontSize: "17px" }}>
                    {symbol}
                  </span>
                )}
                {label}
              </div>
            ))}
          </div>
          <div className="row trigger">
            <label>Analog trigger</label>
            <span className="trig mono">{a?.trigger ?? "—"} / 255</span>
          </div>
          <div
            className="track"
            role="meter"
            aria-label="Analog trigger"
            aria-valuemin={0}
            aria-valuemax={255}
            aria-valuenow={a?.trigger}
          >
            <div style={{ width: (a?.trigger ?? 0) / 2.55 + "%" }} />
          </div>
        </div>
        <div className="feedback">
          <div className="row">
            <h2>{locked ? "Tracking LED" : "Sphere"}</h2>
            <label
              className="picker"
              style={{ "--chip": color } as CSSProperties}
            >
              <input
                type="color"
                aria-label={side + " sphere color"}
                disabled={!d || locked}
                value={color}
                onChange={(e) => send(id, "color", e.currentTarget.value)}
              />
              <code>{d ? color.toUpperCase() : "—"}</code>
            </label>
          </div>
          <div className="colors">
            {colors.map((c, i) => (
              <button
                className={i === 6 ? "off" : ""}
                aria-label={side + " " + c}
                aria-pressed={c === d?.color}
                disabled={!d || locked}
                style={{ background: c }}
                key={c}
                onClick={() => send(id, "color", c)}
              >
                {i === 6 ? "Off" : ""}
              </button>
            ))}
          </div>
          <button
            className={"pulse" + (d?.pulse ? " on" : "")}
            title={d?.output}
            disabled={!d}
            onClick={() => send(id, "pulse")}
          >
            <svg className="icon">
              <use href="#pulseIcon" />
            </svg>
            Test vibration <small>350 ms</small>
          </button>
          <span className="result">
            {d?.output === "Write failed" ? "Output write failed" : ""}
          </span>
        </div>
      </section>
      <section className="motion">
        <div className="motion-head">
          <svg className="icon">
            <use href="#motionIcon" />
          </svg>
          <h2>{side} motion</h2>
          <span className="motion-status">{a ? "5 s" : status}</span>
          <div className="legend">
            <span>X</span>
            <span>Y</span>
            <span>Z</span>
          </div>
        </div>
        <div className="graphs">
          {sensors.map((s) => (
            <Graph key={s[0]} sensor={s} device={d} />
          ))}
        </div>
        <div className="orientation">
          <div className="orientation-data">
            <span className="qtitle">
              Quaternion{" "}
              <span
                className={"cal-state" + (tr?.ready ? " ready" : "")}
                title={
                  tr
                    ? "Gyro bias (°/s) " +
                      tr.biasDps.map((n) => n.toFixed(2)).join(" ")
                    : ""
                }
              >
                {!tr
                  ? ""
                  : d?.idle
                    ? "Idle"
                    : !tr.ready
                      ? "Rest on table"
                      : tr.still
                        ? "Steady"
                        : "Tracking"}
              </span>
            </span>
            <div className="quat">
              {["W", "X", "Y", "Z"].map((axis, i) => (
                <span key={axis}>
                  <b>{axis}</b>
                  <span>{a?.quat?.[i].toFixed(3) ?? "—"}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="reset-tools">
            <div className="reset-actions">
              <button
                className="center"
                disabled={!a?.quat}
                onClick={(e) =>
                  send(id, "center", e.shiftKey ? "pose" : "heading")
                }
                title="Reset heading"
              >
                <svg className="icon">
                  <use href="#centerIcon" />
                </svg>
                Recenter
              </button>
              <button
                className="full-pose"
                disabled={!a?.quat}
                onClick={() => send(id, "center", "pose")}
                title="Set current pose as upright"
              >
                Full
              </button>
            </div>
            <span
              hidden={!a?.quat}
              className={"shortcut" + (flash ? " confirmed" : "")}
            >
              {flash || "Start + Select · 0.7 s"}
            </span>
          </div>
        </div>
      </section>
    </article>
  );
}
