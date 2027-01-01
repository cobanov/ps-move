import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type {
  StudioClient,
  StudioState,
} from "../../../sdk/typescript/index.ts";
import { Controller, type Send } from "./Controller";
import base from "../../../ui/style.css?inline";
import eye from "../../../ui/eye.css?inline";
import glass from "../../../ui/studio-glass.css?inline";
import { Symbols } from "./Symbols";

// Scope the shared 3D panel styles without an iframe or a second socket.
const css =
  [base, eye, glass]
    .join("\n")
    .replaceAll(":root", ":host")
    .replace(/\bbody\b/g, ".workspace") +
  " .workspace{min-height:100%;font-family:Geist,system-ui} .workspace footer{flex-wrap:wrap;gap:8px} #eyeToggle{margin-left:auto} .eyeHeading button{min-height:24px;padding:3px 8px} .workspace #eyeClose{margin-left:0} #swap{padding:4px 8px;min-height:26px} .posState{white-space:nowrap}";

function Camera({ state, send }: { state: StudioState; send: Send }) {
  const cam = state.camera,
    enabled = !!cam?.enabled,
    ready = enabled && !!cam?.running;
  const canvas = useRef<HTMLCanvasElement>(null),
    body = useRef<HTMLDivElement>(null);
  const [video, setVideo] = useState(false),
    [stack, setStack] = useState(false);
  const [chosen, choose] = useState<number | null>(null);
  const [distance, setDistance] = useState("50");
  const [exposure, setExposure] = useState<number | null>(null);
  const devices = state.devices.filter((d) => d.data && d.link === "Bluetooth");
  const target =
    devices.find((d) => d.id === chosen) ??
    devices.find((d) => d.data?.optical) ??
    devices[0];
  const point = target?.data?.optical;
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    if (cam?.reference) setDistance(String(Math.round(cam.reference * 100)));
  }, [cam?.reference]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setStack(
        entry.contentRect.width / Math.max(1, entry.contentRect.height) < 1.62,
      ),
    );
    observer.observe(body.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    ctx.clearRect(0, 0, 640, 480);
    setVideo(false);
    if (!ready) return;
    const stop = new AbortController();
    let timer: number;
    const draw = async () => {
      try {
        const r = await fetch("/eye.jpg", {
          headers: { "X-Move-Preview": "1" },
          cache: "no-store",
          signal: AbortSignal.any([stop.signal, AbortSignal.timeout(1500)]),
        });
        if (r.status !== 200) throw Error();
        const frame = await createImageBitmap(await r.blob());
        try {
          if (stop.signal.aborted) return;
          ctx.drawImage(frame, 0, 0);
          setVideo(true);
          for (const d of latest.current.devices) {
            const o = d.data?.optical;
            if (!o) continue;
            ctx.beginPath();
            ctx.arc(
              o.uv[0] * 640,
              o.uv[1] * 480,
              o.diameter / 2 + 6,
              0,
              2 * Math.PI,
            );
            ctx.lineWidth = 2;
            ctx.strokeStyle = d.color || "#ffffff";
            ctx.stroke();
          }
        } finally {
          frame.close();
        }
      } catch {
        if (!stop.signal.aborted) {
          setVideo(false);
          ctx.clearRect(0, 0, 640, 480);
        }
      }
      if (!stop.signal.aborted) timer = window.setTimeout(draw, 44);
    };
    void draw();
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [ready]);
  const exp = exposure ?? cam?.exposure ?? 28;
  const validDistance =
    Number.isInteger(+distance) && +distance >= 35 && +distance <= 300;
  return (
    <section
      id="eyePanel"
      className={
        (!enabled ? "offline " : "") +
        (stack ? "stack " : "") +
        (point ? "acquired" : "")
      }
    >
      <div className="eyeHeading">
        <svg className="icon">
          <use href="#cameraIcon" />
        </svg>
        <h2>PlayStation Eye</h2>
        <span className="mirror">Mirrored</span>
        <span id="eyeRate">
          {ready
            ? Math.round(cam!.hz) + " fps"
            : enabled
              ? "Starting…"
              : "Offline"}
        </span>
        <button
          id="eyeToggle"
          disabled={!cam || cam.available === false}
          title={
            cam?.available === false
              ? "This build does not include the PS Eye helper"
              : undefined
          }
          aria-pressed={enabled}
          onClick={() => send(0, "eye", !enabled)}
        >
          {enabled ? "Eye on" : "PS Eye"}
        </button>
      </div>
      <div className="eyeBody" ref={body}>
        <div className="cameraWell">
          <canvas
            id="feed"
            ref={canvas}
            width="640"
            height="480"
            aria-label="Live local PS Eye image"
          />
          <div className="reticle" aria-hidden="true" />
          <div id="videoNote" role="status" hidden={ready && video}>
            <div>
              <svg
                className="emptyCamera"
                viewBox="0 0 48 48"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
              >
                <path d="M7 7l34 34M16 10h21q6 0 6 6v15m-3 6a7 7 0 0 1-4 1H12q-7 0-7-7V17q0-4 3-6M23 16a8 8 0 0 1 9 9M28 31a8 8 0 0 1-11-11" />
              </svg>
              <span id="videoMessage">
                {enabled
                  ? cam?.error || "Starting camera…"
                  : "Camera not connected"}
              </span>
            </div>
          </div>
        </div>
        <div className="tools">
          <div className="exposureTool">
            <label htmlFor="exposure">
              Exposure <output id="expValue">{exp}</output>
            </label>
            <input
              type="range"
              min={2}
              max={140}
              id="exposure"
              disabled={!ready}
              value={exp}
              onChange={(e) => {
                setExposure(+e.target.value);
                send(0, "exposure", +e.target.value);
              }}
              onBlur={() => setExposure(null)}
            />
          </div>
          <div className="scaleTool">
            <div className="scaleHeading">
              <span id="scaleLabel">
                {cam?.calibrated
                  ? "Calibrated" +
                    (cam.referenceSlot != null
                      ? " · 0" + (cam.referenceSlot + 1)
                      : "")
                  : "Known distance"}
              </span>
              <button
                id="resetScale"
                disabled={!ready || !cam?.calibrated}
                onClick={() => send(0, "resetScale")}
              >
                Reset
              </button>
            </div>
            <div className="reference">
              <select
                id="refSlot"
                aria-label="Reference wand"
                disabled={!ready}
                value={target?.id ?? 0}
                onChange={(e) => choose(+e.target.value)}
              >
                {[0, 1].map((i) => (
                  <option
                    key={i}
                    value={i}
                    disabled={!devices.some((d) => d.id === i)}
                  >
                    Move 0{i + 1}
                  </option>
                ))}
              </select>
              <label title="Lens to sphere centre">
                <input
                  type="number"
                  aria-label="Distance in cm"
                  min={35}
                  max={300}
                  disabled={!ready}
                  id="distance"
                  value={distance}
                  onChange={(e) => setDistance(e.target.value)}
                />{" "}
                cm
              </label>
            </div>
            <button
              id="calibrate"
              disabled={!ready || !point || !validDistance}
              onClick={() =>
                send(target.id, "calibrate", Number(distance) / 100)
              }
            >
              Calibrate depth
            </button>
          </div>
          <div id="eyeNote" role="status">
            {!enabled
              ? cam?.available === false
                ? "Camera-free build"
                : "Select PS Eye to start"
              : !devices.length
                ? "Press PS to connect"
                : target?.idle
                  ? "Lift to light sphere"
                  : !point
                    ? "Show the lit sphere"
                    : cam?.calibrated
                      ? "Live depth · " +
                        Math.round(point.position[2] * 100) +
                        " cm"
                      : "Centre the sphere and hold still"}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Dashboard({ client }: { client: StudioClient }) {
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot>();
  const [state, set] = useState<StudioState>({ ready: false, devices: [] });
  const [issue, warn] = useState("");
  const [swap, flip] = useState(
    () => localStorage.getItem("move-studio-swap") === "1",
  );
  useEffect(() => {
    const el = host.current!;
    setRoot(el.shadowRoot ?? el.attachShadow({ mode: "open" }));
    let queued = 0,
      latest: StudioState;
    const unsubscribe = client.subscribe((s) => {
      latest = s;
      if (!queued)
        queued = requestAnimationFrame(() => {
          queued = 0;
          set(latest);
        });
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(queued);
    };
  }, [client]);
  useEffect(() => {
    if (issue) {
      const timer = setTimeout(() => warn(""), 5000);
      return () => clearTimeout(timer);
    }
  }, [issue]);
  const send: Send = (i, a, v) => {
    client.command(i, a, v).catch((err) => warn(err.message));
  };
  const issueText = issue || state.error || state.camera?.error;
  return (
    <div className="panelHost" ref={host}>
      {root &&
        createPortal(
          <>
            <style>{css}</style>
            <Symbols />
            <div className="workspace">
              {issueText && (
                <div id="warning" role="status">
                  {issueText}
                </div>
              )}
              <main
                id="rig"
                className="optical"
                aria-label="Controller workspace"
              >
                <Camera state={state} send={send} />
                {[0, 1].map((side) => {
                  const id = swap ? 1 - side : side;
                  return (
                    <Controller
                      left={side === 0}
                      id={id}
                      d={state.devices.find((d) => d.id === id)}
                      key={side + ":" + id}
                      eye={!!state.camera?.enabled}
                      send={send}
                    />
                  );
                })}
              </main>
              <footer>
                <span id="mode">
                  {state.camera?.enabled ? "OPTICAL + IMU" : "CAMERA-FREE"}
                </span>
                <button
                  id="swap"
                  aria-pressed={swap}
                  onClick={() => {
                    flip(!swap);
                    localStorage.setItem("move-studio-swap", swap ? "0" : "1");
                  }}
                >
                  <svg className="icon">
                    <use href="#swapIcon" />
                  </svg>
                  Swap sides
                </button>
                <label
                  className="eco"
                  title="Only the light turns off. Lift the controller to wake."
                >
                  Idle light
                  <select
                    id="idleDelay"
                    disabled={!state.ready}
                    value={state.idleDelay ?? 60}
                    onChange={(e) => send(0, "idleDelay", +e.target.value)}
                  >
                    <option value={60}>1 min</option>
                    <option value={180}>3 min</option>
                    <option value={300}>5 min</option>
                    <option value={0}>Always on</option>
                  </select>
                </label>
                <span id="count">
                  {state.sent?.toLocaleString("en-US") ?? "—"} OSC BUNDLES
                </span>
                <button
                  id="quit"
                  onClick={() => {
                    void fetch("/shutdown", { method: "POST" })
                      .then((r) => {
                        if (!r.ok) warn("Could not stop bridge");
                      })
                      .catch(() => warn("Could not stop bridge"));
                  }}
                >
                  Stop bridge
                </button>
              </footer>
            </div>
          </>,
          root,
        )}
    </div>
  );
}
