import { useEffect, useRef, useState } from "react";
import * as T from "three";
import type { Painting, Point } from "./paint";
import type { StudioClient } from "../../../sdk/typescript/index.ts";

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const pos = (p: Point) => new T.Vector3(p[0], p[1], 1 - p[2]);
function ribbon(line: Point[]) {
  if (line.length === 1)
    return new T.SphereGeometry(0.003 + 0.009 * line[0][3], 12, 10).translate(
      ...pos(line[0]).toArray(),
    );
  const path = new T.CatmullRomCurve3(line.map(pos));
  const mesh = new T.TubeGeometry(path, line.length - 1, 1, 7, false);
  const v = mesh.getAttribute("position");
  line.forEach((p, i) => {
    const center = pos(p);
    for (let j = 0; j < 8; j++) {
      const k = i * 8 + j;
      const a = new T.Vector3()
        .fromBufferAttribute(v, k)
        .sub(center)
        .normalize()
        .multiplyScalar(0.002 + 0.011 * p[3])
        .add(center);
      v.setXYZ(k, a.x, a.y, a.z);
    }
  });
  mesh.computeBoundingSphere();
  return mesh;
}
export function AirPaint({
  client,
  art,
  available,
}: {
  client: StudioClient;
  available: boolean;
  art: Painting;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    exportBoth = useRef(() => {});
  const [note, setNote] = useState(
    "İki küreyi kameraya göster. Çizmek için tetikleri sık.",
  );
  useEffect(() => {
    const renderer = new T.WebGLRenderer({
      canvas: canvas.current!,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new T.Scene();
    scene.background = new T.Color(0x0c1016);
    const view = new T.PerspectiveCamera(46, 1, 0.01, 30);
    const group = new T.Group();
    scene.add(group);
    const grid = new T.GridHelper(4, 40, 0x384753, 0x192431);
    grid.position.y = -0.56;
    scene.add(grid);
    scene.add(new T.HemisphereLight(0xffffff, 0xa2adce, 2.0));
    const key = new T.DirectionalLight(0xffffff, 2.1);
    key.position.set(2, 3, 2);
    scene.add(key);
    const pens = art.hands.map((h) => {
      const m = new T.Mesh(
        new T.SphereGeometry(0.018, 16, 16),
        new T.MeshBasicMaterial({
          color: new T.Color("rgb(" + h.rgb.join(",") + ")"),
        }),
      );
      group.add(m);
      return m;
    });
    const paths = new Map<
      Point[],
      { mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>; length: number }
    >();
    const resize = new ResizeObserver(() => {
      const c = canvas.current!;
      view.aspect = c.clientWidth / Math.max(1, c.clientHeight);
      view.updateProjectionMatrix();
      renderer.setSize(c.clientWidth, c.clientHeight, false);
    });
    resize.observe(canvas.current!);
    let revision = -1,
      angle = art.angle,
      last = performance.now();
    const unsub = client.subscribe((s) => art.receive(s, performance.now()));
    exportBoth.current = () => {
      const name = "Move-" + new Date().toISOString().replace(/[:.]/g, "-");
      download(
        new Blob([art.serialize()], { type: "application/json" }),
        name + ".json",
      );
      renderer.render(scene, view);
      canvas.current?.toBlob((blob) => {
        if (blob) download(blob, name + ".png");
      });
    };
    renderer.setAnimationLoop((now) => {
      art.expire(now);
      if (art.orbit) angle += Math.min(now - last, 100) * 0.00035;
      art.angle = angle;
      last = now;
      view.position.set(Math.sin(angle) * 2.2, 0.12, Math.cos(angle) * 2.2);
      view.lookAt(0, 0, 0);
      if (art.revision !== revision) {
        revision = art.revision;
        pens.forEach((pen, i) =>
          pen.material.color.setRGB(
            ...(art.hands[i].rgb.map((c) => c / 255) as [
              number,
              number,
              number,
            ]),
            T.SRGBColorSpace,
          ),
        );
        const keep = new Set<Point[]>();
        for (const hand of art.hands)
          for (const stroke of hand.strokes) {
            if (!stroke.length) continue;
            keep.add(stroke);
            const existing = paths.get(stroke);
            if (existing?.length === stroke.length) continue;
            if (existing) {
              existing.mesh.geometry.dispose();
              existing.mesh.geometry = ribbon(stroke);
              existing.length = stroke.length;
            } else {
              const mesh = new T.Mesh(
                ribbon(stroke),
                new T.MeshStandardMaterial({
                  color: new T.Color("rgb(" + hand.rgb.join(",") + ")"),
                  roughness: 0.45,
                }),
              );
              group.add(mesh);
              paths.set(stroke, { mesh, length: stroke.length });
            }
          }
        for (const [stroke, { mesh }] of paths) {
          if (!keep.has(stroke)) {
            group.remove(mesh);
            mesh.geometry.dispose();
            mesh.material.dispose();
            paths.delete(stroke);
          }
        }
      }
      pens.forEach((m, i) => {
        const p = art.points[i];
        m.visible = !!p;
        if (p) m.position.copy(pos(p));
      });
      renderer.render(scene, view);
      if (art.save) {
        art.save = false;
        exportBoth.current();
      }
    });
    return () => {
      unsub();
      art.pause();
      resize.disconnect();
      renderer.setAnimationLoop(null);
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o === grid) {
          const m = o as T.Mesh;
          m.geometry.dispose();
          for (const mat of [m.material].flat()) mat.dispose();
        }
      });
      renderer.dispose();
    };
  }, [client, art]);
  return (
    <section className="art">
      <canvas ref={canvas} />
      <aside>
        <h2>Air Paint</h2>
        <p>{note}</p>
        {!available && (
          <p>
            Bu paket kamerayı desteklemiyor. Kayıtlı bir çizimi açabilirsin.
          </p>
        )}
        <button
          disabled={!available}
          onClick={() =>
            client.command(0, "eye", true).catch((e) => setNote(e.message))
          }
        >
          PS Eye’ı aç
        </button>
        <button
          onClick={() => {
            const a = art;
            a.orbit = !a.orbit;
          }}
        >
          Yörünge △
        </button>
        <button onClick={() => exportBoth.current()}>PNG + JSON ○</button>
        <label>
          Çizim aç
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f)
                try {
                  if (f.size > 16_000_000) throw Error("Dosya çok büyük");
                  art.load(await f.text());
                  setNote("Çizim açıldı");
                } catch {
                  setNote("Bu çizim okunamadı.");
                }
            }}
          />
        </label>
        <p>□ Geri al · × O eli temizle</p>
      </aside>
    </section>
  );
}
