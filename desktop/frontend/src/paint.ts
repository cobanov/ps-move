import type { Device, StudioState } from "../../../sdk/typescript/index.ts";
export type Point = [number, number, number, number];
export type Hand = { rgb: number[]; strokes: Point[][] };
const palette = [
  [69, 235, 214],
  [255, 100, 157],
];
export function readPainting(json: string): Hand[] {
  if (json.length > 16_000_000) throw Error("Dosya çok büyük");
  const object = JSON.parse(json);
  if (
    !Array.isArray(object.hands) ||
    object.hands.length !== 2 ||
    object.units !== "metres"
  )
    throw Error("Geçersiz Air Paint dosyası");
  let total = 0;
  return object.hands.map((h: Hand) => {
    if (
      !Array.isArray(h.rgb) ||
      h.rgb.length !== 3 ||
      !h.rgb.every((v) => Number.isInteger(v) && v >= 0 && v <= 255) ||
      !Array.isArray(h.strokes) ||
      h.strokes.length > 128
    )
      throw Error("Geçersiz fırça");
    for (const line of h.strokes) {
      if (
        !Array.isArray(line) ||
        (total += line.length) > 120000 ||
        !line.every(
          (p) =>
            Array.isArray(p) &&
            p.length === 4 &&
            p.every((v) => Number.isFinite(v) && Math.abs(v) < 100) &&
            p[3] >= 0 &&
            p[3] <= 1,
        )
      )
        throw Error("Geçersiz çizgi");
    }
    return { rgb: h.rgb, strokes: h.strokes.filter((line) => line.length > 0) };
  });
}
export class Painting {
  hands: Hand[] = palette.map((rgb) => ({ rgb, strokes: [] }));
  points: (Point | null)[] = [null, null];
  private pens = palette.map(() => ({
    last: -Infinity,
    session: -1,
    frame: -1,
    held: {} as Record<string, number>,
    active: false,
    blocked: false,
  }));
  angle = 0;
  orbit = false;
  // Rendering may be suspended without destroying the drawing. Ignore all events
  // made on another tab until we have a fresh frame and a released trigger.
  pause() {
    this.pens.forEach((p, i) => {
      this.break(i);
      p.session = -1;
      p.blocked = true;
    });
    this.save = false;
  }
  revision = 0;
  save = false;
  break(i: number) {
    this.pens[i].active = false;
    this.points[i] = null;
  }
  expire(now: number) {
    this.pens.forEach((p, i) => {
      if (now - p.last >= 150) this.break(i);
    });
  }
  load(json: string) {
    this.hands = readPainting(json);
    this.pens.forEach((pen, i) => {
      this.break(i);
      pen.blocked = true;
    });
    this.revision++;
  }
  serialize() {
    return JSON.stringify({
      units: "metres",
      axes: "right, up, away from lens",
      points: "x y z pressure",
      hands: this.hands,
    });
  }
  receive(state: StudioState, now: number) {
    this.expire(now);
    for (let i = 0; i < 2; i++)
      this.draw(
        state.devices.find((d) => d.id === i),
        i,
        now,
      );
  }
  private draw(device: Device | undefined, i: number, now: number) {
    const d = device?.data,
      pen = this.pens[i],
      hand = this.hands[i];
    if (!d || device?.link !== "Bluetooth" || device.idle) {
      this.break(i);
      return;
    }
    const fresh = d.session !== pen.session;
    if (fresh) {
      this.break(i);
      pen.session = d.session;
      pen.frame = -1;
      pen.held = d.presses ?? d.buttons;
      pen.blocked = pen.blocked || d.trigger >= 28;
    }
    if (d.frame <= pen.frame) return;
    pen.frame = d.frame;
    pen.last = now;
    const current = d.presses ?? d.buttons;
    const rise = (name: string) => (current[name] ?? 0) > (pen.held[name] ?? 0);
    if (rise("triangle")) this.orbit = !this.orbit;
    if (rise("circle")) this.save = true;
    if (rise("cross") || rise("square")) {
      if (rise("cross")) hand.strokes = [];
      else hand.strokes.pop();
      pen.active = false;
      pen.blocked = true;
      this.revision++;
    }
    pen.held = current;
    const o = d.optical;
    if (
      !o ||
      !d.quat ||
      d.timestamp < o.timestamp ||
      d.timestamp - o.timestamp > 0.1 ||
      !o.position.every(Number.isFinite)
    ) {
      this.break(i);
      return;
    }
    const p: Point = [...o.position, d.trigger / 255];
    this.points[i] = p;
    if (p[3] < 0.06) {
      pen.active = false;
      pen.blocked = false;
      return;
    }
    if (pen.blocked || (!pen.active && p[3] < 0.11)) return;
    if (!pen.active) {
      if (hand.strokes.length >= 128) hand.strokes.shift();
      hand.strokes.push([]);
      pen.active = true;
    }
    const stroke = hand.strokes.at(-1)!;
    const prev = stroke.at(-1);
    if (
      prev &&
      Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 0.002
    )
      return;
    if (stroke.length >= 4096) {
      pen.active = false;
      return;
    }
    stroke.push(p);
    this.revision++;
  }
}
