use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::RwLock;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryState {
    pub polling_enabled: bool,
    pub poll_interval_ms: u64,
    pub telemetry_host: String,
    pub manual_override: bool,
    pub mock_enabled: bool,
    pub mock_aircraft_id: Option<String>,
    pub mock_bingo: bool,
    pub connected: bool,
    pub in_match: bool,
    pub raw_type: Option<String>,
    pub army: Option<String>,
    pub speed_ias: Option<f64>,
    pub mach: Option<f64>,
    pub altitude: Option<f64>,
    pub fuel_kg: Option<f64>,
    pub fuel_max_kg: Option<f64>,
    pub fuel_pct: Option<f64>,
    pub bingo_fuel: bool,
    pub last_updated_ms: u64,
}

impl Default for TelemetryState {
    fn default() -> Self {
        Self {
            polling_enabled: true,
            poll_interval_ms: 1500,
            telemetry_host: "127.0.0.1:8111".to_string(),
            manual_override: false,
            mock_enabled: false,
            mock_aircraft_id: None,
            mock_bingo: false,
            connected: false,
            in_match: false,
            raw_type: None,
            army: None,
            speed_ias: None,
            mach: None,
            altitude: None,
            fuel_kg: None,
            fuel_max_kg: None,
            fuel_pct: None,
            bingo_fuel: false,
            last_updated_ms: 0,
        }
    }
}

pub type SharedTelemetry = Arc<RwLock<TelemetryState>>;

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn build_endpoint_url(host: &str, path: &str) -> String {
    let trimmed = host.trim().trim_end_matches('/');
    let base = if trimmed.is_empty() {
        "http://127.0.0.1:8111".to_string()
    } else if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else {
        format!("http://{}", trimmed)
    };
    let suffix = path.trim_start_matches('/');
    format!("{}/{}", base, suffix)
}

#[derive(Debug, Clone, PartialEq)]
pub struct ParsedIndicators {
    pub in_match: bool,
    pub raw_type: Option<String>,
    pub army: Option<String>,
    pub speed_ias: Option<f64>,
    pub mach: Option<f64>,
    pub altitude: Option<f64>,
}

/// Parses War Thunder's `/indicators` JSON payload.
pub fn parse_indicators_json(val: &Value) -> ParsedIndicators {
    let valid = val.get("valid").and_then(|v| v.as_bool()).unwrap_or(false);
    if !valid {
        return ParsedIndicators {
            in_match: false,
            raw_type: None,
            army: None,
            speed_ias: None,
            mach: None,
            altitude: None,
        };
    }

    let raw_type = val
        .get("type")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);

    let army = val
        .get("army")
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);

    let speed_ias = val
        .get("ias")
        .or_else(|| val.get("speed"))
        .and_then(|v| v.as_f64());

    let mach = val.get("mach").and_then(|v| v.as_f64());

    let altitude = val
        .get("altitude_hour")
        .or_else(|| val.get("altitude"))
        .and_then(|v| v.as_f64());

    ParsedIndicators {
        in_match: true,
        raw_type,
        army,
        speed_ias,
        mach,
        altitude,
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct ParsedFlightState {
    pub valid: bool,
    pub speed_ias: Option<f64>,
    pub mach: Option<f64>,
    pub altitude: Option<f64>,
    pub fuel_kg: Option<f64>,
    pub fuel_max_kg: Option<f64>,
    pub fuel_pct: Option<f64>,
    pub bingo_fuel: bool,
}

/// Parses War Thunder's `/state` JSON payload (IAS, Mach, Altitude, Fuel & BINGO).
pub fn parse_state_json(val: &Value) -> ParsedFlightState {
    let valid = val.get("valid").and_then(|v| v.as_bool()).unwrap_or(false);
    if !valid {
        return ParsedFlightState {
            valid: false,
            speed_ias: None,
            mach: None,
            altitude: None,
            fuel_kg: None,
            fuel_max_kg: None,
            fuel_pct: None,
            bingo_fuel: false,
        };
    }

    let speed_ias = val.get("IAS, km/h").and_then(|v| v.as_f64());
    let mach = val.get("M").and_then(|v| v.as_f64());
    let altitude = val.get("H, m").and_then(|v| v.as_f64());
    let fuel_kg = val.get("Mfuel, kg").and_then(|v| v.as_f64());
    let fuel_max_kg = val.get("Mfuel0, kg").and_then(|v| v.as_f64());

    let (fuel_pct, bingo_fuel) = match (fuel_kg, fuel_max_kg) {
        (Some(cur), Some(max)) if max > 0.0 => {
            let pct = ((cur / max) * 100.0).clamp(0.0, 100.0);
            (Some(pct), pct <= 20.0)
        }
        _ => (None, false),
    };

    ParsedFlightState {
        valid: true,
        speed_ias,
        mach,
        altitude,
        fuel_kg,
        fuel_max_kg,
        fuel_pct,
        bingo_fuel,
    }
}

pub fn apply_mock_snapshot(state: &mut TelemetryState, timestamp_ms: u64) {
    state.connected = true;
    let has_mock_ac = state
        .mock_aircraft_id
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    state.in_match = has_mock_ac;
    state.raw_type = if has_mock_ac {
        state.mock_aircraft_id.clone()
    } else {
        None
    };
    state.army = if has_mock_ac {
        Some("air".to_string())
    } else {
        None
    };
    state.speed_ias = if has_mock_ac { Some(985.0) } else { None };
    state.mach = if has_mock_ac { Some(0.94) } else { None };
    state.altitude = if has_mock_ac { Some(4250.0) } else { None };
    if has_mock_ac {
        let pct = if state.mock_bingo { 14.0 } else { 78.0 };
        state.fuel_max_kg = Some(3000.0);
        state.fuel_kg = Some(3000.0 * (pct / 100.0));
        state.fuel_pct = Some(pct);
        state.bingo_fuel = state.mock_bingo;
    } else {
        state.fuel_kg = None;
        state.fuel_max_kg = None;
        state.fuel_pct = None;
        state.bingo_fuel = false;
    }
    state.last_updated_ms = timestamp_ms;
}

fn round_opt(val: Option<f64>, scale: f64) -> Option<i64> {
    val.map(|v| (v * scale).round() as i64)
}

/// Returns true only when telemetry values relevant to UI/logic actually changed,
/// suppressing idle/duplicate 8111 polls and sub-display-precision noise.
pub fn telemetry_meaningfully_changed(prev: &TelemetryState, next: &TelemetryState) -> bool {
    prev.polling_enabled != next.polling_enabled
        || prev.poll_interval_ms != next.poll_interval_ms
        || prev.telemetry_host != next.telemetry_host
        || prev.manual_override != next.manual_override
        || prev.mock_enabled != next.mock_enabled
        || prev.mock_aircraft_id != next.mock_aircraft_id
        || prev.mock_bingo != next.mock_bingo
        || prev.connected != next.connected
        || prev.in_match != next.in_match
        || prev.raw_type != next.raw_type
        || prev.army != next.army
        || prev.bingo_fuel != next.bingo_fuel
        || round_opt(prev.speed_ias, 1.0) != round_opt(next.speed_ias, 1.0)
        || round_opt(prev.mach, 100.0) != round_opt(next.mach, 100.0)
        || round_opt(prev.altitude, 1.0) != round_opt(next.altitude, 1.0)
        || round_opt(prev.fuel_pct, 1.0) != round_opt(next.fuel_pct, 1.0)
}

pub fn spawn_telemetry_poller(app: AppHandle, shared: SharedTelemetry) {
    tauri::async_runtime::spawn(async move {
        // Bypass system proxies with tight connect/request timeouts so localhost 8111 or LAN polling never stalls.
        let client = reqwest::Client::builder()
            .connect_timeout(Duration::from_millis(300))
            .timeout(Duration::from_millis(500))
            .no_proxy()
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        loop {
            let (polling_enabled, mock_enabled, interval_ms, host) = {
                let guard = shared.read().await;
                (
                    guard.polling_enabled,
                    guard.mock_enabled,
                    guard.poll_interval_ms.clamp(1000, 5000),
                    guard.telemetry_host.clone(),
                )
            };

            if mock_enabled {
                let maybe_snapshot = {
                    let mut guard = shared.write().await;
                    let mut candidate = guard.clone();
                    apply_mock_snapshot(&mut candidate, guard.last_updated_ms);
                    if telemetry_meaningfully_changed(&guard, &candidate) {
                        candidate.last_updated_ms = now_ms();
                        *guard = candidate.clone();
                        Some(candidate)
                    } else {
                        None
                    }
                };
                if let Some(snapshot) = maybe_snapshot {
                    let _ = app.emit("telemetry-update", &snapshot);
                }
            } else if polling_enabled {
                let ind_url = build_endpoint_url(&host, "indicators");
                let parsed_ind = match client.get(&ind_url).send().await {
                    Ok(resp) if resp.status().is_success() => resp
                        .json::<Value>()
                        .await
                        .ok()
                        .map(|j| parse_indicators_json(&j)),
                    _ => None,
                };

                // Only fetch /state when an active aircraft match is live on /indicators.
                let parsed_state = if parsed_ind.as_ref().map(|i| i.in_match).unwrap_or(false) {
                    let state_url = build_endpoint_url(&host, "state");
                    match client.get(&state_url).send().await {
                        Ok(resp) if resp.status().is_success() => resp
                            .json::<Value>()
                            .await
                            .ok()
                            .map(|j| parse_state_json(&j)),
                        _ => None,
                    }
                } else {
                    None
                };

                let maybe_snapshot = {
                    let mut guard = shared.write().await;
                    let mut candidate = guard.clone();
                    match parsed_ind {
                        Some(ind) => {
                            candidate.connected = true;
                            candidate.in_match = ind.in_match;
                            candidate.raw_type = ind.raw_type;
                            candidate.army = ind.army;
                            let st = parsed_state.filter(|s| s.valid);
                            candidate.speed_ias = st.as_ref().and_then(|s| s.speed_ias).or(ind.speed_ias);
                            candidate.mach = st.as_ref().and_then(|s| s.mach).or(ind.mach);
                            candidate.altitude = st.as_ref().and_then(|s| s.altitude).or(ind.altitude);
                            candidate.fuel_kg = st.as_ref().and_then(|s| s.fuel_kg);
                            candidate.fuel_max_kg = st.as_ref().and_then(|s| s.fuel_max_kg);
                            candidate.fuel_pct = st.as_ref().and_then(|s| s.fuel_pct);
                            candidate.bingo_fuel = st.as_ref().map(|s| s.bingo_fuel).unwrap_or(false);
                        }
                        None => {
                            candidate.connected = false;
                            candidate.in_match = false;
                            candidate.raw_type = None;
                            candidate.army = None;
                            candidate.speed_ias = None;
                            candidate.mach = None;
                            candidate.altitude = None;
                            candidate.fuel_kg = None;
                            candidate.fuel_max_kg = None;
                            candidate.fuel_pct = None;
                            candidate.bingo_fuel = false;
                        }
                    }
                    if telemetry_meaningfully_changed(&guard, &candidate) {
                        candidate.last_updated_ms = now_ms();
                        *guard = candidate.clone();
                        Some(candidate)
                    } else {
                        None
                    }
                };
                if let Some(snapshot) = maybe_snapshot {
                    let _ = app.emit("telemetry-update", &snapshot);
                }
            }

            tokio::time::sleep(Duration::from_millis(interval_ms)).await;
        }
    });
}

#[tauri::command]
pub async fn get_telemetry_state(state: State<'_, SharedTelemetry>) -> Result<TelemetryState, String> {
    Ok(state.read().await.clone())
}

#[tauri::command]
pub async fn set_telemetry_config(
    app: AppHandle,
    state: State<'_, SharedTelemetry>,
    polling_enabled: bool,
    manual_override: bool,
    poll_interval_ms: u64,
    telemetry_host: Option<String>,
) -> Result<TelemetryState, String> {
    let snapshot = {
        let mut guard = state.write().await;
        guard.polling_enabled = polling_enabled;
        guard.manual_override = manual_override;
        guard.poll_interval_ms = poll_interval_ms.clamp(1000, 5000);
        if let Some(h) = telemetry_host {
            let trimmed = h.trim();
            guard.telemetry_host = if trimmed.is_empty() {
                "127.0.0.1:8111".to_string()
            } else {
                trimmed.to_string()
            };
        }
        guard.last_updated_ms = now_ms();
        guard.clone()
    };
    let _ = app.emit("telemetry-update", &snapshot);
    Ok(snapshot)
}

#[tauri::command]
pub async fn set_mock_telemetry(
    app: AppHandle,
    state: State<'_, SharedTelemetry>,
    mock_enabled: bool,
    mock_aircraft_id: Option<String>,
    mock_bingo: Option<bool>,
) -> Result<TelemetryState, String> {
    let snapshot = {
        let mut guard = state.write().await;
        guard.mock_enabled = mock_enabled;
        guard.mock_aircraft_id = mock_aircraft_id;
        if let Some(b) = mock_bingo {
            guard.mock_bingo = b;
        }
        if mock_enabled {
            apply_mock_snapshot(&mut guard, now_ms());
        } else {
            guard.connected = false;
            guard.in_match = false;
            guard.raw_type = None;
            guard.army = None;
            guard.speed_ias = None;
            guard.mach = None;
            guard.altitude = None;
            guard.fuel_kg = None;
            guard.fuel_max_kg = None;
            guard.fuel_pct = None;
            guard.bingo_fuel = false;
            guard.last_updated_ms = now_ms();
        }
        guard.clone()
    };
    let _ = app.emit("telemetry-update", &snapshot);
    Ok(snapshot)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_active_aircraft_indicators() {
        let payload = json!({
            "valid": true,
            "army": "air",
            "type": "harrier_gr7",
            "speed": 260.5,
            "mach": 0.88,
            "altitude_hour": 3150.0
        });
        let parsed = parse_indicators_json(&payload);
        assert!(parsed.in_match);
        assert_eq!(parsed.raw_type.as_deref(), Some("harrier_gr7"));
        assert_eq!(parsed.army.as_deref(), Some("air"));
        assert_eq!(parsed.mach, Some(0.88));
        assert_eq!(parsed.speed_ias, Some(260.5));
        assert_eq!(parsed.altitude, Some(3150.0));
    }

    #[test]
    fn parses_hangar_invalid_indicators() {
        let payload = json!({ "valid": false });
        let parsed = parse_indicators_json(&payload);
        assert!(!parsed.in_match);
        assert_eq!(parsed.raw_type, None);
        assert_eq!(parsed.army, None);
    }

    #[test]
    fn parses_state_and_detects_bingo_fuel() {
        let normal = json!({
            "valid": true,
            "IAS, km/h": 1020.0,
            "M": 0.96,
            "H, m": 4800.0,
            "Mfuel, kg": 1500.0,
            "Mfuel0, kg": 3000.0
        });
        let s1 = parse_state_json(&normal);
        assert!(s1.valid);
        assert_eq!(s1.fuel_pct, Some(50.0));
        assert!(!s1.bingo_fuel);

        let low = json!({
            "valid": true,
            "IAS, km/h": 650.0,
            "M": 0.62,
            "H, m": 1200.0,
            "Mfuel, kg": 450.0,
            "Mfuel0, kg": 3000.0
        });
        let s2 = parse_state_json(&low);
        assert_eq!(s2.fuel_pct, Some(15.0));
        assert!(s2.bingo_fuel);
    }

    #[test]
    fn builds_lan_and_localhost_endpoint_urls() {
        assert_eq!(
            build_endpoint_url("127.0.0.1:8111", "indicators"),
            "http://127.0.0.1:8111/indicators"
        );
        assert_eq!(
            build_endpoint_url("192.168.1.42:8111/", "/state"),
            "http://192.168.1.42:8111/state"
        );
        assert_eq!(
            build_endpoint_url("  ", "state"),
            "http://127.0.0.1:8111/state"
        );
    }

    #[test]
    fn mock_telemetry_populates_active_jet_and_bingo() {
        let mut state = TelemetryState::default();
        state.mock_enabled = true;
        state.mock_aircraft_id = Some("saab_jas39c_south_africa".to_string());
        state.mock_bingo = true;
        apply_mock_snapshot(&mut state, 123456);
        assert!(state.connected);
        assert!(state.in_match);
        assert_eq!(
            state.raw_type.as_deref(),
            Some("saab_jas39c_south_africa")
        );
        assert!(state.bingo_fuel);
        assert_eq!(state.fuel_pct, Some(14.0));
        assert_eq!(state.last_updated_ms, 123456);
    }

    #[test]
    fn telemetry_change_detection_suppresses_identical_ticks() {
        let mut prev = TelemetryState::default();
        prev.connected = true;
        prev.in_match = true;
        prev.raw_type = Some("harrier_gr7".to_string());
        prev.speed_ias = Some(900.1);
        prev.mach = Some(0.841);
        prev.altitude = Some(2500.2);
        prev.fuel_pct = Some(64.2);

        let mut same_tick = prev.clone();
        same_tick.last_updated_ms = 999_999;
        same_tick.speed_ias = Some(900.4);
        same_tick.mach = Some(0.844);
        same_tick.altitude = Some(2500.4);
        same_tick.fuel_pct = Some(64.4);
        assert!(!telemetry_meaningfully_changed(&prev, &same_tick));

        let mut speed_changed = prev.clone();
        speed_changed.speed_ias = Some(902.0);
        assert!(telemetry_meaningfully_changed(&prev, &speed_changed));

        let mut bingo_changed = prev.clone();
        bingo_changed.bingo_fuel = true;
        assert!(telemetry_meaningfully_changed(&prev, &bingo_changed));
    }
}
