mod telemetry;
mod window_ctl;

use std::sync::{Arc, Mutex};
use serde::Serialize;
use tauri::{Emitter, Manager};
use tokio::sync::RwLock;

use telemetry::{
    get_telemetry_state, set_mock_telemetry, set_telemetry_config, spawn_telemetry_poller,
    SharedTelemetry, TelemetryState,
};
use window_ctl::{
    get_overlay_state, get_user_profile_path, load_user_profile_disk, register_shortcuts,
    save_user_profile_disk, set_click_through, set_overlay_window_mode, set_saved_overlay_pos,
    snap_overlay_corner, toggle_kneeboard_visibility, DiskIoLock, OverlayWindowState,
    SharedOverlayState, ShortcutLock,
};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct OverlayPosPayload {
    x: i32,
    y: i32,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let telemetry_state: SharedTelemetry = Arc::new(RwLock::new(TelemetryState::default()));
    let overlay_state: SharedOverlayState = Mutex::new(OverlayWindowState::default());
    let shortcut_lock = ShortcutLock::new();
    let disk_lock = DiskIoLock::new();

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .manage(telemetry_state.clone())
        .manage(overlay_state)
        .manage(shortcut_lock)
        .manage(disk_lock);

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());

    builder
        .setup(move |app| {
            let handle = app.handle().clone();
            spawn_telemetry_poller(handle, telemetry_state.clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let tauri::WindowEvent::Moved(pos) = event {
                let state = window.state::<SharedOverlayState>();
                // Use try_lock so the Win32/Cocoa WndProc message loop NEVER blocks on window move.
                let should_emit = if let Ok(mut guard) = state.try_lock() {
                    if guard.overlay_mode && guard.overlay_pos != Some((pos.x, pos.y)) {
                        guard.saved_overlay_pos = Some((pos.x, pos.y));
                        guard.overlay_pos = Some((pos.x, pos.y));
                        true
                    } else {
                        false
                    }
                } else {
                    false
                };
                if should_emit {
                    let _ = window.emit(
                        "overlay-pos-moved",
                        OverlayPosPayload { x: pos.x, y: pos.y },
                    );
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_telemetry_state,
            set_telemetry_config,
            set_mock_telemetry,
            get_overlay_state,
            set_overlay_window_mode,
            set_saved_overlay_pos,
            snap_overlay_corner,
            set_click_through,
            toggle_kneeboard_visibility,
            register_shortcuts,
            get_user_profile_path,
            save_user_profile_disk,
            load_user_profile_disk,
        ])
        .run(tauri::generate_context!())
        .expect("error while running TAC-DECK Tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::any::TypeId;
    use std::collections::HashSet;

    #[test]
    fn managed_state_types_are_all_distinct() {
        let mut ids = HashSet::new();
        assert!(ids.insert(TypeId::of::<SharedTelemetry>()));
        assert!(ids.insert(TypeId::of::<SharedOverlayState>()));
        assert!(ids.insert(TypeId::of::<ShortcutLock>()));
        assert!(ids.insert(TypeId::of::<DiskIoLock>()));
        assert_eq!(ids.len(), 4);
    }
}
