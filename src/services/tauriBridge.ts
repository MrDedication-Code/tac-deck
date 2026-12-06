import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  OverlayCorner,
  OverlayPreset,
  OverlayWindowState,
  ShortcutBindings,
  TelemetryState,
} from '../types/tacDeck';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function getTelemetryState(): Promise<TelemetryState | null> {
  if (!isTauriRuntime()) return null;
  return invoke<TelemetryState>('get_telemetry_state');
}

export async function setTelemetryConfig(params: {
  pollingEnabled: boolean;
  manualOverride: boolean;
  pollIntervalMs: number;
  telemetryHost?: string;
}): Promise<TelemetryState | null> {
  if (!isTauriRuntime()) return null;
  return invoke<TelemetryState>('set_telemetry_config', params);
}

export async function setMockTelemetry(params: {
  mockEnabled: boolean;
  mockAircraftId: string | null;
  mockBingo?: boolean;
}): Promise<TelemetryState | null> {
  if (!isTauriRuntime()) return null;
  return invoke<TelemetryState>('set_mock_telemetry', params);
}

export async function getOverlayState(): Promise<OverlayWindowState | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OverlayWindowState>('get_overlay_state');
}

export async function setOverlayWindowMode(params: {
  overlay: boolean;
  clickThrough: boolean;
  preset?: OverlayPreset;
}): Promise<OverlayWindowState | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OverlayWindowState>('set_overlay_window_mode', params);
}

export async function snapOverlayCorner(corner: OverlayCorner): Promise<OverlayWindowState | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OverlayWindowState>('snap_overlay_corner', { corner });
}

export async function setSavedOverlayPos(x: number, y: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('set_saved_overlay_pos', { x, y });
}

export async function setClickThrough(enabled: boolean): Promise<OverlayWindowState | null> {
  if (!isTauriRuntime()) return null;
  return invoke<OverlayWindowState>('set_click_through', { enabled });
}

export async function registerGlobalShortcuts(bindings: ShortcutBindings): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('register_shortcuts', { bindings });
}

export async function getUserProfilePath(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string>('get_user_profile_path');
}

export async function saveUserProfileDisk(jsonContent: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string>('save_user_profile_disk', { jsonContent });
}

export async function loadUserProfileDisk(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string | null>('load_user_profile_disk');
}

export async function subscribeTelemetry(
  cb: (state: TelemetryState) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<TelemetryState>('telemetry-update', (event) => cb(event.payload));
}

export async function subscribeOverlayState(
  cb: (state: OverlayWindowState) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<OverlayWindowState>('overlay-state-changed', (event) => cb(event.payload));
}

export async function subscribeOverlayPosMoved(
  cb: (pos: { x: number; y: number }) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<{ x: number; y: number }>('overlay-pos-moved', (event) => cb(event.payload));
}

export async function subscribeGlobalShortcutActions(
  cb: (action: string) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<{ action: string }>('global-shortcut-action', (event) => cb(event.payload.action));
}
