import { useState } from "react";
import type {
  StudioClient,
  StudioState,
} from "../../../sdk/typescript/index.ts";

const legacy = [".slots.json", ".idle.json", ".eye.calibration"];
export async function readSettings(files: File[]) {
  const data: Record<string, unknown> = {};
  for (const f of files) {
    if (!legacy.includes(f.name) || f.name in data || f.size > 1024)
      throw Error("Yalnızca listelenen dosyalardan birer tane seç.");
    try {
      data[f.name] = JSON.parse(await f.text());
    } catch {
      throw Error(f.name + " okunamadı.");
    }
  }
  return data;
}
export function Settings({
  state,
  client,
  close,
}: {
  state: StudioState;
  client: StudioClient;
  close: () => void;
}) {
  const [port, setPort] = useState(String(state.osc ?? 9000));
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [message, setMessage] = useState("");
  async function submit(work: () => Promise<void>, ok: string) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await work();
      setMessage(ok);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="shade">
      <section
        className="guide preferences"
        role="dialog"
        aria-modal="true"
        aria-label="Ayarlar"
      >
        <small>MOVE STUDIO</small>
        <h2>Ayarlar</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(
              () => client.command(0, "oscPort", Number(port)),
              "OSC hedefi kaydedildi.",
            );
          }}
        >
          <p>
            TouchDesigner’daki OSC In CHOP ile aynı portu kullan. Hedef bu
            bilgisayarda kalır.
          </p>
          <div className="settingsLine">
            127.0.0.1
            <input
              required
              type="number"
              aria-label="OSC UDP portu"
              min="1"
              max="65535"
              value={port}
              onChange={(e) => setPort(e.target.value)}
            />
            <button
              disabled={busy || !state.ready || Number(port) === state.osc}
            >
              Kaydet
            </button>
          </div>
        </form>
        {state.devices
          .filter((d) => d.data && d.stats)
          .map((d) => (
            <div key={d.id} className="row">
              <span>
                Move 0{d.id + 1} · {d.hz} Hz
              </span>
              <small>
                {d.stats?.intervals &&
                  "Ortanca " +
                    d.stats.intervals.medianMs.toFixed(1) +
                    " ms · p95 " +
                    d.stats.intervals.p95Ms.toFixed(1) +
                    " ms · "}
                {d.stats?.sequenceJumps} sıra atlaması · {d.stats?.repeats}{" "}
                tekrar · {d.stats?.streamBreaks ?? 0} kesinti
              </small>
            </div>
          ))}
        <h2>Önceki Studio ayarları</h2>
        <p>
          Eski proje klasöründen istediğin dosyaları seç. Önce mevcut ayarların
          yedeği alınır. Kol sırası değişebilir.
        </p>
        <code>{legacy.join(" · ")}</code>
        <input
          type="file"
          multiple
          aria-label="Eski ayar dosyaları"
          onChange={(e) => {
            setFiles(Array.from(e.currentTarget.files ?? []));
            setMessage("");
          }}
        />
        {state.camera?.enabled && <p>Aktarmadan önce PS Eye’ı kapat.</p>}
        <button
          disabled={
            !files.length || busy || !state.ready || state.camera?.enabled
          }
          onClick={() =>
            void submit(async () => {
              await client.command(
                0,
                "importProfile",
                await readSettings(files),
              );
              setFiles([]);
            }, "Ayarlar aktarıldı. Önceki sürümün dosyaları korundu.")
          }
        >
          Yedekle ve aktar
        </button>
        <p role="status">{message}</p>
        <button className="primary" disabled={busy} onClick={close}>
          Kapat
        </button>
      </section>
    </div>
  );
}
