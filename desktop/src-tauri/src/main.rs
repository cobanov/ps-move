#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
use move_device::server::{self, Stop};
use std::sync::Mutex;
use tauri::{
    AppHandle, Manager, WebviewUrl, WebviewWindowBuilder,
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::TrayIconBuilder,
};
use tauri_plugin_autostart::ManagerExt;

struct Runtime {
    pairing: Mutex<Option<std::thread::JoinHandle<()>>>,
    stop: Stop,
    thread: Mutex<Option<std::thread::JoinHandle<()>>>,
}
impl Runtime {
    fn shutdown(&self) {
        self.stop.stop();
        if let Some(handle) = self.pairing.lock().unwrap().take() {
            let _ = handle.join();
        }
        if let Some(handle) = self.thread.lock().unwrap().take() {
            let _ = handle.join();
        }
    }
}
fn show(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.eval("window.dispatchEvent(new Event('studio:show'))");
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}
#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
fn run() -> tauri::Result<()> {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .setup(|app| {
            let listener = server::bind()?;
            let stop = Stop::default();
            let worker = stop.clone();
            let handle = app.handle().clone();
            let task = std::thread::spawn(move || {
                if let Err(e) = server::serve(listener, worker) {
                    move_device::pair::show_error(&format!("Move Studio: {e}"));
                }
                handle.exit(0);
            });
            app.manage(Runtime {
                pairing: Mutex::new(None),
                stop,
                thread: Mutex::new(Some(task)),
            });
            let open = MenuItem::with_id(app, "show", "Move Studio", true, None::<&str>)?;
            let auto = CheckMenuItem::with_id(
                app,
                "startup",
                "Oturum açılınca başlat",
                true,
                app.autolaunch().is_enabled().unwrap_or(false),
                None::<&str>,
            )?;
            let quit = MenuItem::with_id(app, "exit", "Çıkış", true, None::<&str>)?;
            let pair = MenuItem::with_id(app, "pair", "USB kolunu eşleştir…", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &pair, &auto, &quit])?;
            let tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("Move Studio")
                .menu(&menu)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "show" => show(app),
                    "pair" => {
                        let rt = app.state::<Runtime>();
                        if let Some(task) = move_device::pair::start(rt.stop.clone()) {
                            *rt.pairing.lock().unwrap() = Some(task);
                        }
                    }
                    "startup" => {
                        let a = app.autolaunch();
                        let enabled = auto.is_checked().unwrap_or(false);
                        let result = if enabled { a.enable() } else { a.disable() };
                        if result.is_err() {
                            let _ = auto.set_checked(!enabled);
                        }
                    }
                    "exit" => {
                        app.state::<Runtime>().stop.stop();
                    }
                    _ => (),
                })
                .build(app)?;
            let signal = app.state::<Runtime>().stop.clone();
            std::thread::spawn(move || {
                let mut shown = None;
                while !signal.stopped() {
                    let status = signal.status();
                    if shown != Some(status) {
                        let (port, count) = status;
                        let title = if port == 0 {
                            "Move Studio".to_owned()
                        } else {
                            format!("Move Studio · {count} kol · OSC {port}")
                        };
                        let _ = tray.set_tooltip(Some(title));
                        shown = Some(status);
                    }
                    std::thread::sleep(std::time::Duration::from_millis(500));
                }
            });
            let win = WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External("http://127.0.0.1:8765/".parse()?),
            )
            .title("Move Studio")
            .inner_size(1320., 910.)
            .min_inner_size(760., 560.)
            .on_navigation(|u| {
                u.scheme() == "http" && u.host_str() == Some("127.0.0.1") && u.port() == Some(8765)
            })
            .build()?;
            let hide = win.clone();
            win.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = hide.eval("window.dispatchEvent(new Event('studio:hide'))");
                    let _ = hide.hide();
                }
            });
            Ok(())
        });
    builder
        .build(tauri::generate_context!())?
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event
                && let Some(runtime) = app.try_state::<Runtime>()
            {
                runtime.shutdown()
            }
        });
    Ok(())
}
#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
fn main() {
    if std::env::args_os().nth(1).as_deref() == Some(std::ffi::OsStr::new("--check-package")) {
        // No windows, profile reads, sockets or device enumeration in this mode.
        if server::check_package().is_err() || move_device::native::check_linkage().is_err() {
            std::process::exit(2);
        }
        return;
    }
    if let Err(error) = run() {
        move_device::pair::show_error(&format!("Move Studio: {error}"));
    }
}
#[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
fn main() {
    eprintln!("Native Move Studio is currently available on Windows x64.")
}
