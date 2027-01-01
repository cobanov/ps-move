import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  StudioClient,
  type StudioState,
} from "../../../sdk/typescript/index.ts";
import "./studio.css";

const AirPaint = lazy(() =>
  import("./AirPaint").then((module) => ({ default: module.AirPaint })),
);
const client = new StudioClient();
function App() {
  const [tab, setTab] = useState(location.hash.slice(1) || "studio");
  const [state, setState] = useState<StudioState>({
    ready: false,
    devices: [],
  });
  const [guide, setGuide] = useState(!localStorage.getItem("studio-setup-v1"));
  const [step, setStep] = useState("");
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
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => {
      off();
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
            : live.length + " kol · OSC 9000"}
        </small>
        <button onClick={() => setGuide(true)}>Kol bağla</button>
      </nav>
      {visible &&
        (tab === "paint" ? (
          <Suspense fallback={<p>Tuval açılıyor…</p>}>
            <AirPaint client={client} />
          </Suspense>
        ) : (
          <iframe
            title="Move Studio"
            src={
              tab === "play" ? "/games/neon-hat/games.html" : "/ui/index.html"
            }
          />
        ))}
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
                Sistem tepsisinde Move Studio simgesine sağ tıkla ve “USB kolunu
                eşleştir” seçeneğine bas. Ardından USB’yi çıkarıp PS’ye kısa
                bas.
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
