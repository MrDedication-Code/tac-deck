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

pub struct ShortcutLock(pub tokio::sync::Mutex<()>);

impl ShortcutLock {
    pub fn new() -> Self {
        Self(tokio::sync::Mutex::new(()))
    }
}

pub struct DiskIoLock(pub tokio::sync::Mutex<()>);

impl DiskIoLock {
    pub fn new() -> Self {
        Self(tokio::sync::Mutex::new(()))
    }
}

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
pub async fn get_overlay_state(
    state: State<'_, SharedOverlayState>,
) -> Result<OverlayWindowState, String> {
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

    // Read Win32/Cocoa window metrics BEFORE acquiring overlay_state lock to avoid AB-BA WndProc deadlocks.
    let measured_hangar_size = if let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) {
        let logical = size.to_logical::<f64>(scale);
        Some((logical.width, logical.height))
    } else {
        None
    };
    let measured_outer_pos = window.outer_position().ok().map(|p| (p.x, p.y));

    let (
        was_overlay,
        active_preset,
        target_click_through,
        hangar_size,
        hangar_pos,
        mut target_overlay_pos,
        mut snapshot,
    ) = {
        let mut guard = state.lock().map_err(|e| e.to_string())?;
        if let Some(p) = preset {
            if p == "slim-strip" || p == "mini-hud" {
                guard.overlay_preset = p;
            }
        }

        let was_overlay = guard.overlay_mode;

        if overlay && !was_overlay {
            if let Some(sz) = measured_hangar_size {
                guard.saved_hangar_size = Some(sz);
            }
            if let Some(pos) = measured_outer_pos {
                guard.saved_hangar_pos = Some(pos);
            }
        } else if !overlay && was_overlay {
            if let Some(pos) = measured_outer_pos {
                guard.saved_overlay_pos = Some(pos);
                guard.overlay_pos = Some(pos);
            }
        }

        guard.overlay_mode = overlay;
        guard.click_through = if overlay { click_through } else { false };

        (
            was_overlay,
            guard.overlay_preset.clone(),
            guard.click_through,
            guard.saved_hangar_size,
            guard.saved_hangar_pos,
            guard.saved_overlay_pos,
            guard.clone(),
        )
    };

    if overlay {
        let (target_w, target_h) = preset_logical_dimensions(&active_preset);
        if !was_overlay && target_overlay_pos.is_none() {
            if let Some((cx, cy)) =
                compute_corner_physical_pos(window, "top-right", target_w, target_h)
            {
                target_overlay_pos = Some((cx, cy));
                if let Ok(mut guard) = state.lock() {
                    guard.saved_overlay_pos = Some((cx, cy));
                    guard.overlay_pos = Some((cx, cy));
                    snapshot = guard.clone();
                }
            }
        }

        // Perform all Win32 / Cocoa window mutations AFTER dropping overlay_state lock.
        let _ = window.set_decorations(false);
        let _ = window.set_always_on_top(true);
        let _ = window.set_ignore_cursor_events(target_click_through);
        let _ = window.set_size(LogicalSize::new(target_w, target_h));
        if !was_overlay {
            if let Some((ox, oy)) = target_overlay_pos {
                let _ = window.set_position(PhysicalPosition::new(ox, oy));
            }
        }
    } else {
        let _ = window.set_ignore_cursor_events(false);
        let _ = window.set_always_on_top(false);
        let _ = window.set_decorations(true);
        let (w, h) = hangar_size.unwrap_or((1480.0, 920.0));
        let _ = window.set_size(LogicalSize::new(w.max(960.0), h.max(640.0)));
        if let Some((hx, hy)) = hangar_pos {
            let _ = window.set_position(PhysicalPosition::new(hx, hy));
        }
    }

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
    let snapshot = {
        let mut guard = state.lock().map_err(|e| e.to_string())?;
        if let Some(p) = preset {
            if p == "slim-strip" || p == "mini-hud" {
                guard.overlay_preset = p;
            }
        }
        guard.overlay_mode = overlay;
        guard.click_through = if overlay { click_through } else { false };
        guard.clone()
    };
    let _ = window.emit("overlay-state-changed", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub async fn set_overlay_window_mode(
    window: WebviewWindow,
    state: State<'_, SharedOverlayState>,
    overlay: bool,
    click_through: bool,
    preset: Option<String>,
) -> Result<OverlayWindowState, String> {
    apply_overlay_mode_internal(&window, state.inner(), overlay, click_through, preset)
}

#[tauri::command]
pub async fn snap_overlay_corner(
    window: WebviewWindow,
    state: State<'_, SharedOverlayState>,
    corner: String,
) -> Result<OverlayWindowState, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        use tauri::PhysicalPosition;
        let active_preset = {
            let guard = state.lock().map_err(|e| e.to_string())?;
            guard.overlay_preset.clone()
        };
        let (w, h) = preset_logical_dimensions(&active_preset);
        let computed = compute_corner_physical_pos(&window, &corner, w, h);
        let snapshot = {
            let mut guard = state.lock().map_err(|e| e.to_string())?;
            if let Some((cx, cy)) = computed {
                guard.saved_overlay_pos = Some((cx, cy));
                guard.overlay_pos = Some((cx, cy));
            }
            guard.clone()
        };
        if let Some((cx, cy)) = computed {
            let _ = window.set_position(PhysicalPosition::new(cx, cy));
        }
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
pub async fn set_saved_overlay_pos(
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
pub async fn set_click_through(
    window: WebviewWindow,
    state: State<'_, SharedOverlayState>,
    enabled: bool,
) -> Result<OverlayWindowState, String> {
    let snapshot = {
        let mut guard = state.lock().map_err(|e| e.to_string())?;
        guard.click_through = enabled;
        guard.clone()
    };
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        window
            .set_ignore_cursor_events(enabled)
            .map_err(|e| e.to_string())?;
    }
    let _ = window.emit("overlay-state-changed", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub async fn toggle_kneeboard_visibility(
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
        let snapshot = {
            let mut guard = state.lock().map_err(|e| e.to_string())?;
            guard.visible = next;
            guard.clone()
        };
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
pub async fn register_shortcuts_internal(
    app: &AppHandle,
    shortcut_lock: &ShortcutLock,
    bindings: &ShortcutBindings,
) -> Result<(), String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

    let _guard = shortcut_lock.0.lock().await;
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

    let mut errors: Vec<String> = Vec::new();
    for (combo, action_name) in entries {
        let trimmed = combo.trim();
        if trimmed.is_empty() {
            continue;
        }
        let action_owned = action_name.to_string();
        if let Err(e) = gs.on_shortcut(trimmed, move |app_handle, _shortcut, event| {
            // Filter strictly on Pressed to prevent double-firing on key release.
            if event.state != ShortcutState::Pressed {
                return;
            }
            // Offload work from the OS hotkey hook thread immediately.
            let handle = app_handle.clone();
            let action = action_owned.clone();
            tauri::async_runtime::spawn(async move {
                if action == "toggle-visibility" {
                    if let Some(win) = handle.get_webview_window("main") {
                        let overlay_state = handle.state::<SharedOverlayState>();
                        let _ = toggle_visibility_internal(&win, overlay_state.inner());
                    }
                } else if action == "toggle-clickthrough" {
                    if let Some(win) = handle.get_webview_window("main") {
                        let overlay_state = handle.state::<SharedOverlayState>();
                        let click_snapshot = {
                            if let Ok(mut guard) = overlay_state.lock() {
                                let next = !guard.click_through;
                                guard.click_through = next;
                                Some((next, guard.clone()))
                            } else {
                                None
                            }
                        };
                        if let Some((next, snapshot)) = click_snapshot {
                            let _ = win.set_ignore_cursor_events(next);
                            let _ = win.emit("overlay-state-changed", &snapshot);
                        }
                    }
                }
                let _ = handle.emit("global-shortcut-action", ShortcutActionPayload { action });
            });
        }) {
            errors.push(format!("'{}': {}", trimmed, e));
        }
    }

    if !errors.is_empty() {
        return Err(format!("Failed to register shortcut(s): {}", errors.join("; ")));
    }

    Ok(())
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub async fn register_shortcuts_internal(
    _app: &AppHandle,
    _shortcut_lock: &ShortcutLock,
    _bindings: &ShortcutBindings,
) -> Result<(), String> {
    Ok(())
}

#[tauri::command]
pub async fn register_shortcuts(
    app: AppHandle,
    shortcut_lock: State<'_, ShortcutLock>,
    bindings: ShortcutBindings,
) -> Result<(), String> {
    register_shortcuts_internal(&app, shortcut_lock.inner(), &bindings).await
}

fn overrides_file_path_for_dir(dir: &PathBuf) -> PathBuf {
    dir.join("user_overrides.json")
}

fn legacy_profile_file_path_for_dir(dir: &PathBuf) -> PathBuf {
    dir.join("user_profile.json")
}

#[tauri::command]
pub async fn get_user_profile_path(app: AppHandle) -> Result<String, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve app_config_dir: {}", e))?;
    let p = tauri::async_runtime::spawn_blocking(move || -> Result<PathBuf, String> {
        fs::create_dir_all(&dir).map_err(|e| format!("Failed to create config dir: {}", e))?;
        Ok(overrides_file_path_for_dir(&dir))
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))??;
    Ok(p.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn save_user_profile_disk(
    app: AppHandle,
    disk_lock: State<'_, DiskIoLock>,
    json_content: String,
) -> Result<String, String> {
    let _guard = disk_lock.0.lock().await;
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve app_config_dir: {}", e))?;
    let p = tauri::async_runtime::spawn_blocking(move || -> Result<PathBuf, String> {
        fs::create_dir_all(&dir).map_err(|e| format!("Failed to create config dir: {}", e))?;
        let target = overrides_file_path_for_dir(&dir);
        let tmp = dir.join("user_overrides.json.tmp");
        fs::write(&tmp, &json_content)
            .map_err(|e| format!("Failed to write temp overrides file: {}", e))?;
        if fs::rename(&tmp, &target).is_err() {
            fs::write(&target, &json_content)
                .map_err(|e| format!("Failed to write overrides file: {}", e))?;
            let _ = fs::remove_file(&tmp);
        }
        Ok(target)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))??;
    Ok(p.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn load_user_profile_disk(
    app: AppHandle,
    disk_lock: State<'_, DiskIoLock>,
) -> Result<Option<String>, String> {
    let _guard = disk_lock.0.lock().await;
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve app_config_dir: {}", e))?;
    tauri::async_runtime::spawn_blocking(move || -> Result<Option<String>, String> {
        fs::create_dir_all(&dir).map_err(|e| format!("Failed to create config dir: {}", e))?;
        let primary = overrides_file_path_for_dir(&dir);
        if primary.exists() {
            let content = fs::read_to_string(&primary)
                .map_err(|e| format!("Failed to read user_overrides.json: {}", e))?;
            return Ok(Some(content));
        }
        let legacy = legacy_profile_file_path_for_dir(&dir);
        if legacy.exists() {
            let content = fs::read_to_string(&legacy)
                .map_err(|e| format!("Failed to read legacy user_profile.json: {}", e))?;
            return Ok(Some(content));
        }
        Ok(None)
    })
    .await
    .map_err(|e| format!("Task join error: {}", e))?
}
