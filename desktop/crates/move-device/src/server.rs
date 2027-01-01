//! Loopback-only compatibility server. One hardware thread, bounded commands and latest-only preview.
use anyhow::Result;
use axum::{
    Router,
    extract::{
        Request, State, WebSocketUpgrade,
        ws::{Message, WebSocket},
    },
    http::{HeaderMap, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use include_dir::{Dir, include_dir};
use serde_json::{Value, json};
use std::{
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::Duration,
};
use tokio::sync::{mpsc, oneshot, watch};

static UI: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../../ui");
static GAME: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../../games/neon-hat");
#[cfg(feature = "shell")]
static FRONT: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../frontend/dist");
#[cfg(feature = "shell")]
pub fn check_package() -> Result<()> {
    let index = FRONT
        .get_file("index.html")
        .and_then(|x| x.contents_utf8())
        .ok_or_else(|| anyhow::anyhow!("Missing frontend"))?;
    anyhow::ensure!(index.contains("/assets/"), "Unexpected entry page");
    for url in index.split('"').filter(|s| s.starts_with("/assets/")) {
        anyhow::ensure!(FRONT.get_file(&url[1..]).is_some(), "Missing asset {url}");
    }
    for name in ["games.js", "games.html", "mirror.js"] {
        anyhow::ensure!(GAME.get_file(name).is_some(), "Missing game resource");
    }
    Ok(())
}
const HOST: &str = "127.0.0.1:8765";
const ORIGIN: &str = "http://127.0.0.1:8765";

pub struct Command {
    pub value: Value,
    pub reply: oneshot::Sender<Result<(), String>>,
}
#[derive(Clone, Default)]
pub struct Stop(Arc<AtomicBool>, Arc<Mutex<BridgeStatus>>);
#[derive(Default)]
struct BridgeStatus {
    port: u16,
    updated: Option<std::time::Instant>,
    // Pairing verifies reports from the exact target without opening a second HID reader.
    live: [Option<(String, f64)>; 2],
}
impl Stop {
    pub(crate) fn update(&self, port: u16, live: [Option<(String, f64)>; 2]) {
        *self.1.lock().unwrap() = BridgeStatus {
            port,
            live,
            updated: Some(std::time::Instant::now()),
        };
    }
    pub fn status(&self) -> (u16, usize) {
        let s = self.1.lock().unwrap();
        (s.port, s.live.iter().flatten().count())
    }
    pub(crate) fn session(&self, keys: &[String]) -> Option<f64> {
        let status = self.1.lock().unwrap();
        if status.updated?.elapsed() > Duration::from_millis(250) {
            return None;
        }
        status
            .live
            .iter()
            .flatten()
            .find(|(key, _)| keys.contains(key))
            .map(|(_, t)| *t)
    }
    pub fn stop(&self) {
        self.0.store(true, Ordering::Release)
    }
    pub fn stopped(&self) -> bool {
        self.0.load(Ordering::Acquire)
    }
}
pub type Preview = Arc<Mutex<Option<(std::time::Instant, Vec<u8>)>>>;
#[derive(Clone)]
struct Shared {
    state: watch::Receiver<String>,
    preview: Preview,
    stop: Stop,
    tx: mpsc::Sender<Command>,
}

fn allowed(h: &HeaderMap, write: bool) -> bool {
    let origin = h.get("origin");
    h.get("host").is_some_and(|x| x == HOST)
        && ((!write && origin.is_none()) || origin.is_some_and(|o| o == ORIGIN))
}
async fn guard(req: Request, next: Next) -> Response {
    if !allowed(req.headers(), req.method() != "GET") {
        return StatusCode::FORBIDDEN.into_response();
    }
    let camera = req.uri().path() == "/eye.jpg";
    if camera && req.headers().get("x-move-preview").is_none_or(|v| v != "1") {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut r = next.run(req).await;
    let h = r.headers_mut();
    h.insert("cache-control", "no-store".parse().unwrap());
    h.insert(
        "cross-origin-resource-policy",
        "same-origin".parse().unwrap(),
    );
    if camera {
        h.insert("cache-control", "no-store, private".parse().unwrap());
    }
    h.insert("x-frame-options", "SAMEORIGIN".parse().unwrap());
    h.insert("x-content-type-options", "nosniff".parse().unwrap());
    r
}
async fn assets(req: Request) -> Response {
    let path = req.uri().path();
    if path == "/ui/games.html" {
        return axum::response::Redirect::temporary("/games/neon-hat/games.html").into_response();
    }
    let asset = if let Some(p) = path.strip_prefix("/games/neon-hat/") {
        GAME.get_file(p)
    } else if let Some(p) = path.strip_prefix("/ui/") {
        UI.get_file(p)
    } else {
        #[cfg(feature = "shell")]
        {
            FRONT.get_file(if path == "/" {
                "index.html"
            } else {
                path.trim_start_matches('/')
            })
        }
        #[cfg(not(feature = "shell"))]
        {
            if path == "/" {
                UI.get_file("index.html")
            } else {
                None
            }
        }
    };
    let Some(file) = asset else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let mime = match file
        .path()
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
    {
        "js" | "mjs" => "text/javascript",
        "css" => "text/css",
        "html" => "text/html; charset=utf-8",
        "png" => "image/png",
        "svg" => "image/svg+xml",
        "woff2" => "font/woff2",
        "json" => "application/json",
        _ => "application/octet-stream",
    };
    ([("content-type", mime)], file.contents()).into_response()
}
async fn session(mut socket: WebSocket, mut shared: Shared) {
    shared.state.mark_changed();
    loop {
        let outbound = tokio::select! {
        biased;
        incoming=socket.recv()=>{
        match incoming{
        Some(Ok(Message::Text(text)))=>{
        let Ok(cmd)=serde_json::from_str::<Value>(&text) else{break};
        let request=cmd["request"].clone();
        let (reply,wait)=oneshot::channel();
        let err=if shared.tx.try_send(Command{value:cmd,reply}).is_err(){Some("Device queue busy".into())}
        else{match tokio::time::timeout(Duration::from_secs(2),wait).await{Ok(Ok(result))=>result.err(),_=>Some("Command timed out".into())}};
        if request.is_null(){continue}
        json!({"type":"ack","request":request,"ok":err.is_none(),"error":err}).to_string()
        }
        Some(Ok(Message::Ping(_)|Message::Pong(_)))=>continue,
        _=>break
        }
        }
        changed=shared.state.changed()=>{
        if changed.is_err(){break}shared.state.borrow_and_update().clone()
        }
        };
        if !matches!(
            tokio::time::timeout(
                Duration::from_secs(2),
                socket.send(Message::Text(outbound.into()))
            )
            .await,
            Ok(Ok(()))
        ) {
            break;
        }
    }
}
async fn preview(State(s): State<Shared>) -> Response {
    if let Some((at, bytes)) = &*s.preview.lock().unwrap()
        && at.elapsed() < Duration::from_millis(400)
    {
        return ([("content-type", "image/jpeg")], bytes.clone()).into_response();
    }
    StatusCode::NO_CONTENT.into_response()
}

fn router(shared: Shared) -> Router {
    Router::new()
        .route(
            "/state",
            get(|State(s): State<Shared>| async move {
                (
                    [("content-type", "application/json")],
                    s.state.borrow().clone(),
                )
            }),
        )
        .route(
            "/ws",
            get(|ws: WebSocketUpgrade, State(s): State<Shared>| async move {
                ws.max_message_size(4096)
                    .on_upgrade(move |socket| session(socket, s))
            }),
        )
        .route("/eye.jpg", get(preview))
        .route(
            "/shutdown",
            post(|State(s): State<Shared>| async move {
                s.stop.stop();
                "Stopped"
            }),
        )
        .fallback(get(assets))
        .layer(middleware::from_fn(guard))
        .with_state(shared)
}
#[cfg(any(
    all(target_os = "windows", target_arch = "x86_64"),
    all(target_os = "macos", target_arch = "aarch64")
))]
pub fn serve(listener: std::net::TcpListener, stop: Stop) -> Result<()> {
    let (tx, rx) = mpsc::channel(32);
    let (publish, state) =
        watch::channel(json!({"ready":false,"devices":[],"sent":0,"error":""}).to_string());
    let img = Preview::default();
    let app = router(Shared {
        tx,
        stop: stop.clone(),
        state,
        preview: img.clone(),
    });
    let worker_stop = stop.clone();
    listener.set_nonblocking(true)?;
    let rt = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()?;
    let hw = std::thread::spawn(move || {
        let result = crate::native::run(worker_stop.clone(), rx, publish, img);
        worker_stop.stop();
        result
    });
    let server_stop = stop.clone();
    let result=rt.block_on(async move {
 let tcp=tokio::net::TcpListener::from_std(listener)?;
 tokio::select!{
 result=std::future::IntoFuture::into_future(axum::serve(tcp,app))=>result,
 ()=async{while !server_stop.stopped(){tokio::time::sleep(Duration::from_millis(50)).await}}=>Ok(())
 }
 });
    stop.stop();
    hw.join()
        .map_err(|_| anyhow::anyhow!("Device thread stopped"))??;
    result?;
    Ok(())
}
pub fn bind() -> Result<std::net::TcpListener> {
    std::net::TcpListener::bind(HOST).map_err(|e| {
        anyhow::anyhow!(
            "Studio port 8765 unavailable. Close the existing bridge before native mode. {e}"
        )
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn loopback_only() {
        let mut h = HeaderMap::new();
        h.insert("host", HOST.parse().unwrap());
        assert!(allowed(&h, false));
        assert!(!allowed(&h, true));
        h.insert("origin", "https://psmove.cobanov.dev".parse().unwrap());
        assert!(!allowed(&h, false));
        h.insert("origin", ORIGIN.parse().unwrap());
        assert!(allowed(&h, true));
        h.insert("host", "other.test:8765".parse().unwrap());
        assert!(!allowed(&h, false));
    }
}

#[cfg(test)]
mod routes {
    use super::*;
    use axum::body::Body;
    use tower::ServiceExt;
    async fn fetch(path: &str, preview: bool) -> Response {
        let (tx, _) = mpsc::channel(1);
        let (_, state) = watch::channel("{}".into());
        let service = router(Shared {
            tx,
            state,
            preview: Preview::default(),
            stop: Stop::default(),
        });
        let mut req = Request::builder().uri(path).header("host", HOST);
        if preview {
            req = req.header("x-move-preview", "1");
        }
        service
            .oneshot(req.body(Body::empty()).unwrap())
            .await
            .unwrap()
    }
    #[tokio::test]
    async fn eye_requires_explicit_preview_and_is_private() {
        assert_eq!(
            fetch("/eye.jpg", false).await.status(),
            StatusCode::FORBIDDEN
        );
        let response = fetch("/eye.jpg", true).await;
        assert_eq!(response.status(), StatusCode::NO_CONTENT);
        assert_eq!(
            response.headers()["cross-origin-resource-policy"],
            "same-origin"
        );
        assert!(
            response.headers()["cache-control"]
                .to_str()
                .unwrap()
                .contains("no-store")
        );
    }
    #[tokio::test]
    async fn legacy_links_load_and_profile_paths_are_not_assets() {
        assert_eq!(
            fetch("/ui/games.html", false).await.headers()["location"],
            "/games/neon-hat/games.html"
        );
        for path in [
            "/",
            "/ui/index.html",
            "/games/neon-hat/games.html",
            "/state",
        ] {
            assert_eq!(fetch(path, false).await.status(), StatusCode::OK, "{path}");
        }
        assert_eq!(
            fetch("/.slots.json", false).await.status(),
            StatusCode::NOT_FOUND
        );
    }
}
