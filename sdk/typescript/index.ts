export type Source = "bridge" | "webhid";
export type Command =
  | "center"
  | "pulse"
  | "color"
  | "idleDelay"
  | "oscPort"
  | "importProfile"
  | "eye"
  | "calibrate"
  | "exposure"
  | "resetScale";
export type Vec3 = [number, number, number];
export interface Sample {
  timestamp: number;
  frame: number;
  session: number;
  trigger: number;
  quat: [number, number, number, number] | null;
  presses?: Record<string, number>;
  buttons: Record<string, number>;
  accel?: Vec3;
  gyro?: Vec3;
  mag?: Vec3;
  tracking?: {
    ready: boolean;
    still: boolean;
    biasDps: Vec3;
    centers: number;
    mode: "pose" | "heading";
  };
  optical?: {
    timestamp: number;
    position: Vec3;
    quality: number;
    uv: [number, number];
    diameter: number;
  } | null;
  batteryText?: string;
}
export interface Device {
  id: number;
  source?: Source;
  connected?: boolean;
  timestamp?: number | null;
  orientationValid?: boolean;
  poseValid?: boolean;
  capabilities?: {
    optical: boolean;
    osc: boolean;
    output: boolean;
    battery: boolean;
  };
  model: string;
  link: "USB" | "Bluetooth" | "HID";
  calibrated: boolean;
  idle: boolean;
  hz: number;
  color?: string;
  output?: string;
  pulse?: boolean;
  stats?: {
    sequenceJumps: number;
    repeats: number;
    streamBreaks?: number;
    intervals?: { medianMs: number; p95Ms: number; maxMs?: number } | null;
  };
  data: Sample | null;
}
export interface StudioState {
  devices: Device[];
  error?: string;
  ready: boolean;
  camera?: {
    available?: boolean;
    running: boolean;
    enabled: boolean;
    error?: string;
    hz: number;
    exposure: number;
    reference?: number;
    referenceSlot?: number;
    calibrated: boolean;
    focal: number;
  };
  idleDelay?: number;
  osc?: number;
  sent?: number;
  version?: number;
}
export function normalize(
  d: Device,
  source: Source,
  output = source === "bridge",
) {
  const live =
    d.link !== "USB" && !!d.data && Number.isFinite(d.data.timestamp);
  const sample = live ? d.data : null;
  const age = sample?.optical
    ? sample.timestamp - sample.optical.timestamp
    : Infinity;
  return {
    ...d,
    source,
    data: sample,
    connected: live,
    timestamp: sample?.timestamp ?? null,
    orientationValid: !!sample?.quat,
    poseValid:
      source === "bridge" &&
      !d.idle &&
      !!sample?.quat &&
      sample?.optical?.position?.length === 3 &&
      sample.optical.position.every(Number.isFinite) &&
      age >= 0 &&
      age <= 0.1,
    capabilities: {
      optical: source === "bridge",
      osc: source === "bridge",
      output,
      battery: sample?.batteryText !== undefined,
    },
  };
}
export class StudioClient {
  private ws?: WebSocket;
  private retry?: ReturnType<typeof setTimeout>;
  private serial = 0;
  private pending = new Map<number, { finish: (err?: string) => void }>();
  private handlers = new Set<(s: StudioState) => void>();
  private stopped = true;
  subscribe(cb: (s: StudioState) => void) {
    this.handlers.add(cb);
    if (this.stopped) {
      this.stopped = false;
      this.connect();
    }
    return () => {
      this.handlers.delete(cb);
      if (!this.handlers.size) this.close();
    };
  }
  private connect() {
    if (this.stopped) return;
    const socket = new WebSocket("ws://127.0.0.1:8765/ws");
    this.ws = socket;
    socket.onmessage = (e) => {
      if (this.ws !== socket) return;
      const state = JSON.parse(e.data);
      if (state.type === "ack") {
        this.pending
          .get(state.request)
          ?.finish(state.ok ? undefined : state.error || "Command failed");
        return;
      }
      if (!Array.isArray(state.devices)) return;
      state.devices = state.devices.map((device: Device) =>
        normalize(device, "bridge"),
      );
      for (const cb of this.handlers) cb(state);
    };
    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.rejectPending();
      for (const cb of this.handlers) cb({ devices: [], ready: false });
      if (!this.stopped) this.retry = setTimeout(() => this.connect(), 1000);
    };
  }
  private rejectPending() {
    for (const { finish } of this.pending.values()) finish("Disconnected");
  }
  close() {
    this.stopped = true;
    clearTimeout(this.retry);
    this.ws?.close();
    this.ws = undefined;
    this.rejectPending();
  }
  command(id: number, action: Command, value?: unknown) {
    if (this.ws?.readyState !== 1)
      return Promise.reject(new Error("Bridge offline"));
    if (this.pending.size >= 16)
      return Promise.reject(new Error("Command queue full"));
    const request = ++this.serial;
    return new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => finish("Command timeout"), 3500);
      const finish = (err?: string) => {
        clearTimeout(timeout);
        this.pending.delete(request);
        if (err) reject(new Error(err));
        else resolve();
      };
      this.pending.set(request, { finish });
      try {
        this.ws!.send(JSON.stringify({ id, action, value, request }));
      } catch {
        finish("Disconnected");
      }
    });
  }
}

/** Optional direct output for an already-open ZCM1. Never prompts or claims a device. */
export interface OpenZcm1 {
  vendorId: number;
  productId: number;
  opened: boolean;
  collections: ReadonlyArray<{
    usagePage?: number;
    usage?: number;
    outputReports?: ReadonlyArray<{
      reportId?: number;
      items?: ReadonlyArray<{ reportSize?: number; reportCount?: number }>;
    }>;
  }>;
  sendReport(id: number, data: Uint8Array<ArrayBuffer>): Promise<void>;
}
export function outputLength(device: OpenZcm1) {
  if (
    !device.opened ||
    device.vendorId !== 0x054c ||
    device.productId !== 0x03d5
  )
    return 0;
  const gamepad = device.collections.find(
    (c) => c.usagePage === 1 && c.usage === 5,
  );
  const report = gamepad?.outputReports?.find((r) => r.reportId === 6);
  const bits =
    report?.items?.reduce(
      (n, i) => n + (i.reportSize ?? 0) * (i.reportCount ?? 0),
      0,
    ) ?? 0;
  return bits >= 64 && bits <= 512 && bits % 8 === 0 ? bits / 8 : 0;
}
export async function writeZcm1(device: OpenZcm1, rgb: Vec3, pulse = false) {
  const length = outputLength(device);
  if (!length) throw new Error("ZCM1 output report 6 unavailable");
  if (
    rgb.length !== 3 ||
    !rgb.every((x) => Number.isInteger(x) && x >= 0 && x <= 255)
  )
    throw new Error("Expected RGB bytes");
  const bytes = new Uint8Array(length);
  bytes.set(rgb, 1);
  if (!pulse) return device.sendReport(6, bytes);
  bytes[5] = 170;
  try {
    await device.sendReport(6, bytes);
    await new Promise((resolve) => setTimeout(resolve, 350));
  } finally {
    bytes[5] = 0;
    if (device.opened) await device.sendReport(6, bytes);
  }
}
