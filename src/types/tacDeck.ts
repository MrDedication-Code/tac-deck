import type { RigPresetId, SemanticSlotId } from '../constants/rigPresets';

export type NationId =
  | 'usa'
  | 'germany'
  | 'ussr'
  | 'britain'
  | 'japan'
  | 'china'
  | 'italy'
  | 'france'
  | 'sweden'
  | 'israel';

export type BindCategory = 'target' | 'weapon' | 'fire';
export type EraId = 'cold_war' | 'gen4' | 'top_tier';
export type OverlayPreset = 'mini-hud' | 'slim-strip';
export type OverlayCorner = 'top-right' | 'top-center' | 'bottom-right' | 'top-left';

export interface KeyBindHighlight {
  keyId: string;
  label: string;
  category: BindCategory;
}

export interface Weapon {
  id: string;
  name: string;
  category: string;
  roleTag?: string;
  tierScore?: number;
  mass: string;
  guidance: string;
  envelope: string;
  steps: string[];
  note: string;
  binds: KeyBindHighlight[];
  curated?: boolean;
}

export interface SensorSuite {
  hasRadar: boolean;
  hasTGP: boolean;
  hasHMD: boolean;
  hasMAW: boolean;
  hasIRST: boolean;
  hasCCIP?: boolean;
  hasCCRP?: boolean;
  hasCM?: boolean;
  sensorLabel: string;
}

export interface AircraftRaw {
  id: string;
  displayName: string;
  nation: NationId;
  nationCode: string;
  rank: number;
  br: number;
  era?: EraId;
  unitClass?: string;
  sensors: SensorSuite;
  weaponIds: string[];
}

export interface Loadout {
  id: string;
  title: string;
  roleBadge: string;
  pylons: string[];
  tactic: string;
  weapons: Weapon[];
}

export interface AircraftProfile {
  id: string;
  name: string;
  nation: NationId;
  nationCode: string;
  rank: number;
  br: number;
  era?: EraId;
  unitClass?: string;
  theater: string;
  hasRadar: boolean;
  sensors: SensorSuite;
  armory: Weapon[];
  loadouts: Loadout[];
  isCustom?: boolean;
}

export interface TelemetryState {
  pollingEnabled: boolean;
  pollIntervalMs: number;
  telemetryHost: string;
  manualOverride: boolean;
  mockEnabled: boolean;
  mockAircraftId: string | null;
  mockBingo: boolean;
  connected: boolean;
  inMatch: boolean;
  rawType: string | null;
  army: string | null;
  speedIas: number | null;
  mach: number | null;
  altitude: number | null;
  fuelKg: number | null;
  fuelMaxKg: number | null;
  fuelPct: number | null;
  bingoFuel: boolean;
  lastUpdatedMs: number;
}

export interface OverlayWindowState {
  overlayMode: boolean;
  overlayPreset: OverlayPreset;
  clickThrough: boolean;
  visible: boolean;
  overlayPos?: [number, number] | null;
}

export interface ShortcutBindings {
  toggleVisibility: string;
  toggleOverlay: string;
  toggleClickThrough: string;
  loadout1: string;
  loadout2: string;
  loadout3: string;
  loadout4: string;
  weaponPrev: string;
  weaponNext: string;
}

export interface UserProfile {
  favorites: string[];
  customAircrafts: Record<string, AircraftProfile>;
  extraAircrafts: AircraftProfile[];
  deletedAircraftIds: string[];
  shortcuts: ShortcutBindings;
  overlayOpacity: number;
  overlayPreset: OverlayPreset;
  autoOverlayOnSpawn: boolean;
  showFlightStrip: boolean;
  telemetryHost: string;
  rigPreset: RigPresetId;
  slotOverrides: Partial<Record<SemanticSlotId, string>>;
  lastLoadoutByAircraft: Record<string, number>;
  overlayPos: [number, number] | null;
  audioCuesEnabled: boolean;
  onboardingDismissed: boolean;
}

export interface ToastItem {
  id: number;
  message: string;
  type: 'cyan' | 'amber' | 'crimson';
}
