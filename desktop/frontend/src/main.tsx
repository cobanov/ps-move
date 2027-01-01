import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  StudioClient,
  type StudioState,
} from "../../../sdk/typescript/index.ts";
import "./studio.css";
import { Painting } from "./paint";
import { Settings } from "./Settings";
const Dashboard = lazy(() => import("./Dashboard"));

const AirPaint = lazy(() =>
  import("./AirPaint").then((module) => ({ default: module.AirPaint })),
);
const client = new StudioClient();
const isMac = navigator.platform.startsWith("Mac");
function App() {
  const [art] = useState(() => new Painting());
  const [tab, setTab] = useState(location.hash.slice(1) || "studio");
  const [state, setState] = useState<StudioState>({
    ready: false,
    devices: [],
  });
  const [guide, setGuide] = useState(!localStorage.getItem("studio-setup-v1"));
  const [step, setStep] = useState("");
  const [settings, setSettings] = useState(false);
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    let next = 0;
    const off = client.subscribe((s) => {
      const now = performance.now();
      if (now >= next || !s.ready) {
        setState(s);
        next = now + 100;
      }
    });
    let hiddenInTray = false;
    const onChange = () => setVisible(!hiddenInTray && !document.hidden);
    const hide = () => {
      hiddenInTray = true;
      onChange();
    };
    const show = () => {
      hiddenInTray = false;
      onChange();
    };
    window.addEventListener("studio:hide", hide);
    window.addEventListener("studio:show", show);
    document.addEventListener("visibilitychange", onChange);
    return () => {
      off();
      window.removeEventListener("studio:hide", hide);
      window.removeEventListener("studio:show", show);
      document.removeEventListener("visibilitychange", onChange);
    };
  }, []);
  const live = state.devices.filter((d) => d.link === "Bluetooth" && d.data);
  const usb = state.devices.filter((d) => d.link === "USB");
  return (
    <main>
      <nav>
        <b>
          MOVE <span>STUDIO</span>
        </b>
        {Object.entries({
          studio: "Kontrol paneli",
          paint: "Air Paint",
          play: "Neon Hat",
        }).map(([id, label]) => (
          <button key={id} aria-pressed={id === tab} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
        <small className={state.ready ? "online" : ""}>
          {!state.ready
            ? "Bağlantı bekleniyor"
            : live.length + " kol · OSC " + (state.osc ?? "—")}
        </small>
        <button onClick={() => setSettings(true)}>Ayarlar</button>
        <button onClick={() => setGuide(true)}>Kol bağla</button>
      </nav>
      {visible &&
        (tab === "paint" ? (
          <Suspense fallback={<p>Tuval açılıyor…</p>}>
            <AirPaint
              client={client}
              art={art}
              available={state.camera?.available !== false}
            />
          </Suspense>
        ) : tab === "play" ? (
          <iframe title="Neon Hat" src="/games/neon-hat/games.html" />
        ) : (
          <Suspense fallback={<p>Panel açılıyor…</p>}>
            <Dashboard client={client} />
          </Suspense>
        ))}
      {settings && (
        <Settings
          state={state}
          client={client}
          close={() => setSettings(false)}
        />
      )}
      {guide && (
        <div className="shade">
          <section role="dialog" aria-modal="true" className="guide">
            <small>MOVE STUDIO　 /　 ZCM1</small>
            <h1>İlk kolunu bağla</h1>
            <p>
              Hareket ve tuşlar için Bluetooth yeterli. PS Eye’ı 3B çizim için
              açabilirsin.
            </p>
            <div>
              <button
                aria-pressed={step === "usb"}
                onClick={() => setStep("usb")}
              >
                Kol bağla
              </button>
              <button
                aria-pressed={step === "bt"}
                onClick={() => setStep("bt")}
              >
                Zaten eşleştirdim
              </button>
            </div>
            {step === "usb" && (
              <p>
                Tek bir kolu Mini-USB veri kablosuyla tak.{" "}
                {usb.length === 1 ? "USB algılandı." : "Tek kol bekleniyor."}{" "}
                {isMac ? (
                  <>
                    Menü çubuğunda Move Studio → “USB bağlantısını ayarla…” seç.
                    Bu işlem kolun Bluetooth hedefini değiştirebilir. Windows’a
                    dönmek için yeniden eşleştirmen gerekebilir. macOS desteği
                    deneysel. USB’yi çıkarıp PS’ye bas ve varsa macOS bağlantı
                    isteğini onayla. Canlı veri gelene kadar bağlantı tamamlanmaz.
                  </>
                ) : (
                  <>
                    Sistem tepsisinde Move Studio simgesine sağ tıkla ve “USB kolunu
                    eşleştir” seçeneğine bas. Ardından USB’yi çıkarıp PS’ye kısa bas.
                  </>
                )}
              </p>
            )}
            {step === "bt" && (
              <p>
                Kabloyu çıkar ve PS’ye kısa bas. Bir saniye sabit tut, sonra T
                tetiğini sık. İkinci kolu da aynı şekilde bağlayabilirsin.
              </p>
            )}
            {[0, 1].map((i) => {
              const d = state.devices.find((d) => d.id === i);
              return (
                <div key={i} className="row">
                  Move 0{i + 1}
                  <strong>
                    {d?.data
                      ? d.hz + " Hz · T " + d.data.trigger + "/255"
                      : d?.link === "USB"
                        ? "USB önizleme"
                        : i
                          ? "İsteğe bağlı"
                          : "Veri bekleniyor"}
                  </strong>
                </div>
              );
            })}
            <button
              onClick={() => {
                setGuide(false);
                setSettings(true);
              }}
            >
              Eski ayarları aktar
            </button>
            {state.error && <p>{state.error}</p>}
            <button
              className="primary"
              onClick={() => {
                localStorage.setItem("studio-setup-v1", "1");
                setGuide(false);
              }}
            >
              {live.length ? "Studio’ya geç" : "Şimdilik atla"} →
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
