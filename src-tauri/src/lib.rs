use std::sync::atomic::{AtomicU64, Ordering};

use tauri::Manager;
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

#[cfg(target_os = "linux")]
mod sound;

// Elsewhere the page plays its flip sounds through Web Audio, on the system's output.
#[cfg(not(target_os = "linux"))]
mod sound {
    pub type Outputs = ();
    const NONE: &str = "the app plays no sound itself on this system";
    pub fn init(_: tauri::AppHandle) {}
    pub fn outputs() -> Result<Outputs, String> {
        Err(NONE.into())
    }
    pub fn use_output(_: bool, _: String) -> Result<(), String> {
        Err(NONE.into())
    }
    pub fn play(_: Vec<f32>, _: f64) -> Result<(), String> {
        Err(NONE.into())
    }
}

/// The outputs flip sounds can go to, and the system default.
#[tauri::command]
async fn sound_outputs() -> Result<sound::Outputs, String> {
    sound::outputs()
}

/// Flip sounds on or off, and their output ("" for the system default).
#[tauri::command]
async fn sound_use(on: bool, output: String) -> Result<(), String> {
    sound::use_output(on, output)
}

/// One flip sound from the page: 16-bit mono samples, heard `at` seconds from now.
#[tauri::command]
async fn sound_play(at: f64, samples: Vec<i16>) -> Result<(), String> {
    sound::play(samples.into_iter().map(|sample| f32::from(sample) / 32767.0).collect(), at)
}

// WebKitGTK paces page rendering near 60 fps by default. On a 144 Hz screen those 60 frames land on
// alternating 2- and 3-vblank intervals, which reads as judder in the flip. Ask it to follow the display.
// (WebKitFeature arrived in WebKitGTK 2.42, after the webkit2gtk bindings, hence the declarations.)
#[cfg(target_os = "linux")]
mod display_rate {
    use std::ffi::{c_char, c_int, c_void, CStr};
    extern "C" {
        fn webkit_settings_get_all_features() -> *mut c_void;
        fn webkit_feature_list_get_length(list: *mut c_void) -> usize;
        fn webkit_feature_list_get(list: *mut c_void, index: usize) -> *mut c_void;
        fn webkit_feature_list_unref(list: *mut c_void);
        fn webkit_feature_get_identifier(feature: *mut c_void) -> *const c_char;
        fn webkit_settings_set_feature_enabled(settings: *mut c_void, feature: *mut c_void, enabled: c_int);
    }

    /// # Safety
    /// `settings` must be a live WebKitSettings.
    pub unsafe fn follow_display_refresh(settings: *mut c_void) -> bool {
        let list = webkit_settings_get_all_features();
        if list.is_null() {
            return false;
        }
        let mut found = false;
        for index in 0..webkit_feature_list_get_length(list) {
            let feature = webkit_feature_list_get(list, index);
            let id = webkit_feature_get_identifier(feature);
            if !id.is_null() && CStr::from_ptr(id).to_bytes() == b"PreferPageRenderingUpdatesNear60FPSEnabled" {
                webkit_settings_set_feature_enabled(settings, feature, 0);
                found = true;
            }
        }
        webkit_feature_list_unref(list);
        found
    }
}

// Bumped on every move of the clock; a save runs only if no newer move followed it.
static MOVE_SEQ: AtomicU64 = AtomicU64::new(0);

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
            if window.label() != "main" {
                return;
            }
            match event {
                tauri::WindowEvent::Destroyed => window.app_handle().exit(0),
                // The plugin only saves on a clean exit, so a logout, kill or crash forgot where the
                // clock was. Save the position once it has been still for a moment after a move.
                tauri::WindowEvent::Moved(_) => {
                    let seq = MOVE_SEQ.fetch_add(1, Ordering::SeqCst) + 1;
                    let app = window.app_handle().clone();
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_millis(600));
                        if MOVE_SEQ.load(Ordering::SeqCst) == seq {
                            let _ = app.save_window_state(StateFlags::POSITION);
                        }
                    });
                }
                _ => {}
            }
        })
        // The clock starts hidden and shows itself once it is sized and in place (App.tsx). If the page
        // never gets that far, show the window anyway rather than leave an invisible app running.
        .setup(|app| {
            sound::init(app.handle().clone());
            #[cfg(target_os = "linux")]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.with_webview(|webview| {
                    use webkit2gtk::glib::translate::ToGlibPtr;
                    use webkit2gtk::WebViewExt;
                    if let Some(settings) = webview.inner().settings() {
                        let raw: *mut webkit2gtk::ffi::WebKitSettings = settings.to_glib_none().0;
                        // SAFETY: the settings object is alive for the duration of this call.
                        unsafe { display_rate::follow_display_refresh(raw.cast()) };
                    }
                });
            }
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(5));
                if let Some(window) = handle.get_webview_window("main") {
                    if !window.is_visible().unwrap_or(true) {
                        let _ = window.show();
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![open_stylingmenu_window, sound_outputs, sound_use, sound_play])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
