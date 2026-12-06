use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayWindowState {
    pub overlay_mode: bool,
    pub overlay_preset: String,
    pub click_through: bool,
    pub visible: bool,
    pub overlay_pos: Option<(i32, i32)>,
    #[serde(skip)]
    pub saved_hangar_size: Option<(f64, f64)>,
    #[serde(skip)]
    pub saved_hangar_pos: Option<(i32, i32)>,
    #[serde(skip)]
    pub saved_overlay_pos: Option<(i32, i32)>,
}

impl Default for OverlayWindowState {
    fn default() -> Self {
        Self {
            overlay_mode: false,
            overlay_preset: "mini-hud".to_string(),
            click_through: false,
            visible: true,
            overlay_pos: None,
            saved_hangar_size: None,
            saved_hangar_pos: None,
            saved_overlay_pos: None,
        }
    }
}

pub type SharedOverlayState = Mutex<OverlayWindowState>;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutBindings {
    pub toggle_visibility: String,
    pub toggle_overlay: String,
    pub toggle_click_through: String,
    pub loadout_1: String,
    pub loadout_2: String,
    pub loadout_3: String,
    pub loadout_4: String,
    pub weapon_prev: String,
    pub weapon_next: String,
}

impl Default for ShortcutBindings {
    fn default() -> Self {
        Self {
            toggle_visibility: "CommandOrControl+Shift+K".to_string(),
            toggle_overlay: "CommandOrControl+Shift+O".to_string(),
            toggle_click_through: "CommandOrControl+Shift+C".to_string(),
            loadout_1: "CommandOrControl+Shift+1".to_string(),
            loadout_2: "CommandOrControl+Shift+2".to_string(),
            loadout_3: "CommandOrControl+Shift+3".to_string(),
            loadout_4: "CommandOrControl+Shift+4".to_string(),
            weapon_prev: "CommandOrControl+Shift+Q".to_string(),
            weapon_next: "CommandOrControl+Shift+E".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ShortcutActionPayload {
    action: String,
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn preset_logical_dimensions(preset: &str) -> (f64, f64) {
    if preset == "slim-strip" {
        (440.0, 245.0)
    } else {
        (760.0, 410.0)
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn compute_corner_physical_pos(
    window: &WebviewWindow,
    corner: &str,
    target_logical_w: f64,
    target_logical_h: f64,
) -> Option<(i32, i32)> {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())?;
    let m_pos = monitor.position();
    let m_size = monitor.size();
    let scale = monitor.scale_factor();

    let win_w = (target_logical_w * scale).round() as i32;
    let win_h = (target_logical_h * scale).round() as i32;
    let pad_x = (24.0 * scale).round() as i32;
    let pad_top = (44.0 * scale).round() as i32;
    let pad_bot = (36.0 * scale).round() as i32;

    let max_x = m_pos.x + (m_size.width as i32) - win_w - pad_x;
    let max_y = m_pos.y + (m_size.height as i32) - win_h - pad_bot;
    let min_x = m_pos.x + pad_x;
    let min_y = m_pos.y + pad_top;

    let pos = match corner {
        "top-left" => (min_x, min_y),
        "top-center" => (m_pos.x + ((m_size.width as i32) - win_w) / 2, min_y),
        "bottom-right" => (max_x.max(min_x), max_y.max(min_y)),
        // "top-right" default — clear of WT Top-Left IAS/RWR & Mid/Bottom-Right Radar/Map
        _ => (max_x.max(min_x), min_y),
    };
    Some(pos)
}

#[tauri::command]
pub fn get_overlay_state(state: State<'_, SharedOverlayState>) -> Result<OverlayWindowState, String> {
    let guard = state.lock().map_err(|e| e.to_string())?;
    Ok(guard.clone())
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub fn apply_overlay_mode_internal(
    window: &WebviewWindow,
    state: &SharedOverlayState,
    overlay: bool,
    click_through: bool,
    preset: Option<String>,
) -> Result<OverlayWindowState, String> {
    use tauri::{LogicalSize, PhysicalPosition};

    let mut guard = state.lock().map_err(|e| e.to_string())?;
    if let Some(p) = preset {
        if p == "slim-strip" || p == "mini-hud" {
            guard.overlay_preset = p;
        }
    }

    let was_overlay = guard.overlay_mode;

    if overlay && !was_overlay {
        if let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) {
            let logical = size.to_logical::<f64>(scale);
            guard.saved_hangar_size = Some((logical.width, logical.height));
        }
        if let Ok(pos) = window.outer_position() {
            guard.saved_hangar_pos = Some((pos.x, pos.y));
        }
    } else if !overlay && was_overlay {
        if let Ok(pos) = window.outer_position() {
            guard.saved_overlay_pos = Some((pos.x, pos.y));
            guard.overlay_pos = Some((pos.x, pos.y));
        }
    }

    guard.overlay_mode = overlay;
    guard.click_through = if overlay { click_through } else { false };

    if overlay {
        let (target_w, target_h) = preset_logical_dimensions(&guard.overlay_preset);
        let _ = window.set_decorations(false);
        let _ = window.set_always_on_top(true);
        let _ = window.set_ignore_cursor_events(guard.click_through);
        let _ = window.set_size(LogicalSize::new(target_w, target_h));

        if !was_overlay {
            if let Some((ox, oy)) = guard.saved_overlay_pos {
                let _ = window.set_position(PhysicalPosition::new(ox, oy));
            } else if let Some((cx, cy)) =
                compute_corner_physical_pos(window, "top-right", target_w, target_h)
            {
                guard.saved_overlay_pos = Some((cx, cy));
                guard.overlay_pos = Some((cx, cy));
                let _ = window.set_position(PhysicalPosition::new(cx, cy));
            }
        }
    } else {
        let _ = window.set_ignore_cursor_events(false);
        let _ = window.set_always_on_top(false);
        let _ = window.set_decorations(true);
        let (w, h) = guard.saved_hangar_size.unwrap_or((1480.0, 920.0));
        let _ = window.set_size(LogicalSize::new(w.max(960.0), h.max(640.0)));
        if let Some((hx, hy)) = guard.saved_hangar_pos {
            let _ = window.set_position(PhysicalPosition::new(hx, hy));
        }
    }

    let snapshot = guard.clone();
    let _ = window.emit("overlay-state-changed", &snapshot);
    Ok(snapshot)
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub fn apply_overlay_mode_internal(
    window: &WebviewWindow,
    state: &SharedOverlayState,
    overlay: bool,
    click_through: bool,
    preset: Option<String>,
) -> Result<OverlayWindowState, String> {
    let mut guard = state.lock().map_err(|e| e.to_string())?;
    if let Some(p) = preset {
        if p == "slim-strip" || p == "mini-hud" {
            guard.overlay_preset = p;
        }
    }
    guard.overlay_mode = overlay;
    guard.click_through = if overlay { click_through } else { false };
    let snapshot = guard.clone();
    let _ = window.emit("overlay-state-changed", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub fn set_overlay_window_mode(
    window: WebviewWindow,
    state: State<'_, SharedOverlayState>,
    overlay: bool,
    click_through: bool,
    preset: Option<String>,
) -> Result<OverlayWindowState, String> {
    apply_overlay_mode_internal(&window, state.inner(), overlay, click_through, preset)
}

#[tauri::command]
pub fn snap_overlay_corner(
    window: WebviewWindow,
    state: State<'_, SharedOverlayState>,
    corner: String,
) -> Result<OverlayWindowState, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        use tauri::PhysicalPosition;
        let mut guard = state.lock().map_err(|e| e.to_string())?;
        let (w, h) = preset_logical_dimensions(&guard.overlay_preset);
        if let Some((cx, cy)) = compute_corner_physical_pos(&window, &corner, w, h) {
            guard.saved_overlay_pos = Some((cx, cy));
            guard.overlay_pos = Some((cx, cy));
            let _ = window.set_position(PhysicalPosition::new(cx, cy));
        }
        let snapshot = guard.clone();
        let _ = window.emit("overlay-state-changed", &snapshot);
        return Ok(snapshot);
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (window, corner);
        let guard = state.lock().map_err(|e| e.to_string())?;
        Ok(guard.clone())
    }
}

#[tauri::command]
pub fn set_saved_overlay_pos(
    state: State<'_, SharedOverlayState>,
    x: i32,
    y: i32,
) -> Result<(), String> {
    let mut guard = state.lock().map_err(|e| e.to_string())?;
    guard.saved_overlay_pos = Some((x, y));
    guard.overlay_pos = Some((x, y));
    Ok(())
}

#[tauri::command]
pub fn set_click_through(
    window: WebviewWindow,
    state: State<'_, SharedOverlayState>,
    enabled: bool,
) -> Result<OverlayWindowState, String> {
    let mut guard = state.lock().map_err(|e| e.to_string())?;
    guard.click_through = enabled;
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        window
            .set_ignore_cursor_events(enabled)
            .map_err(|e| e.to_string())?;
    }
    let snapshot = guard.clone();
    let _ = window.emit("overlay-state-changed", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub fn toggle_kneeboard_visibility(
    window: WebviewWindow,
    state: State<'_, SharedOverlayState>,
) -> Result<bool, String> {
    toggle_visibility_internal(&window, state.inner())
}

pub fn toggle_visibility_internal(
    window: &WebviewWindow,
    state: &SharedOverlayState,
) -> Result<bool, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let visible = window.is_visible().unwrap_or(true);
        let next = !visible;
        if next {
            // Do NOT call set_focus() so War Thunder stays focused in-flight.
            window.show().map_err(|e| e.to_string())?;
        } else {
            window.hide().map_err(|e| e.to_string())?;
        }
        let mut guard = state.lock().map_err(|e| e.to_string())?;
        guard.visible = next;
        let snapshot = guard.clone();
        let _ = window.emit("overlay-state-changed", &snapshot);
        return Ok(next);
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = window;
        let guard = state.lock().map_err(|e| e.to_string())?;
        Ok(guard.visible)
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub fn register_shortcuts_internal(
    app: &AppHandle,
    bindings: &ShortcutBindings,
) -> Result<(), String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    let entries: Vec<(&str, &str)> = vec![
        (&bindings.toggle_visibility, "toggle-visibility"),
        (&bindings.toggle_overlay, "toggle-overlay"),
        (&bindings.toggle_click_through, "toggle-clickthrough"),
        (&bindings.loadout_1, "loadout-1"),
        (&bindings.loadout_2, "loadout-2"),
        (&bindings.loadout_3, "loadout-3"),
        (&bindings.loadout_4, "loadout-4"),
        (&bindings.weapon_prev, "weapon-prev"),
        (&bindings.weapon_next, "weapon-next"),
    ];

    for (combo, action_name) in entries {
        let trimmed = combo.trim();
        if trimmed.is_empty() {
            continue;
        }
        let action_owned = action_name.to_string();
        gs.on_shortcut(trimmed, move |app_handle, _shortcut, event| {
            // Filter strictly on Pressed to prevent double-firing on key release.
            if event.state != ShortcutState::Pressed {
                return;
            }
            if action_owned == "toggle-visibility" {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let overlay_state = app_handle.state::<SharedOverlayState>();
                    let _ = toggle_visibility_internal(&win, overlay_state.inner());
                }
            } else if action_owned == "toggle-clickthrough" {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let overlay_state = app_handle.state::<SharedOverlayState>();
                    if let Ok(mut guard) = overlay_state.lock() {
                        let next = !guard.click_through;
                        guard.click_through = next;
                        let _ = win.set_ignore_cursor_events(next);
                        let snapshot = guard.clone();
                        let _ = win.emit("overlay-state-changed", &snapshot);
                    };
                }
            }
            let _ = app_handle.emit(
                "global-shortcut-action",
                ShortcutActionPayload {
                    action: action_owned.clone(),
                },
            );
        })
        .map_err(|e| format!("Failed to register shortcut '{}': {}", trimmed, e))?;
    }

    Ok(())
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub fn register_shortcuts_internal(
    _app: &AppHandle,
    _bindings: &ShortcutBindings,
) -> Result<(), String> {
    Ok(())
}

#[tauri::command]
pub fn register_shortcuts(app: AppHandle, bindings: ShortcutBindings) -> Result<(), String> {
    register_shortcuts_internal(&app, &bindings)
}

fn profile_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve app_config_dir: {}", e))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create config dir: {}", e))?;
    Ok(dir.join("user_profile.json"))
}

#[tauri::command]
pub fn get_user_profile_path(app: AppHandle) -> Result<String, String> {
    let p = profile_file_path(&app)?;
    Ok(p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn save_user_profile_disk(app: AppHandle, json_content: String) -> Result<String, String> {
    let p = profile_file_path(&app)?;
    fs::write(&p, json_content).map_err(|e| format!("Failed to write profile: {}", e))?;
    Ok(p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn load_user_profile_disk(app: AppHandle) -> Result<Option<String>, String> {
    let p = profile_file_path(&app)?;
    if !p.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&p).map_err(|e| format!("Failed to read profile: {}", e))?;
    Ok(Some(content))
}
