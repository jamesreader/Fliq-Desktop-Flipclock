use tauri::Manager;

#[tauri::command]
async fn open_stylingmenu_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("Styling") {
        if window.is_minimized().unwrap_or(false) {
            window.unminimize().map_err(|error| error.to_string())?;
        }
        window.show().map_err(|error| error.to_string())?;
        return window.set_focus().map_err(|error| error.to_string());
    }
    tauri::WebviewWindowBuilder::new(
        &app,
        "Styling",
        tauri::WebviewUrl::App("stylingMenu.html".into()),
    )
    .inner_size(520.0, 680.0)
    .min_inner_size(460.0, 520.0)
    .prevent_overflow()
    .center()
    .resizable(true)
    .title("Fliq Settings")
    .build()
    .map(|_| ())
    .map_err(|error| error.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Linux on Wayland: the compositor ignores a client's keep-above and saved position, which
    // the clock depends on, so run through XWayland unless a GDK backend was chosen explicitly.
    // Set here so every launch path (app menu, terminal, start on login) behaves the same.
    #[cfg(target_os = "linux")]
    if std::env::var_os("GDK_BACKEND").is_none()
        && std::env::var_os("WAYLAND_DISPLAY").is_some()
        && std::env::var_os("DISPLAY").is_some()
    {
        std::env::set_var("GDK_BACKEND", "x11");
    }

    tauri::Builder::default()
        // Must be first: a second launch just brings the running clock forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(tauri_plugin_window_state::StateFlags::POSITION)
                .build(),
        )
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        // The clock is the app: once it is gone (Exit, Alt+F4), quit instead of idling headless.
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .invoke_handler(tauri::generate_handler![open_stylingmenu_window])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
