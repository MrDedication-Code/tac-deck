import { HARDWARE_KEYS } from './hardwareKeys';
import type { BindCategory, SensorSuite, Weapon } from '../types/tacDeck';

export type RigPresetId = '6btn_full' | '5btn_full' | '5btn_tkl';

export type SemanticSlotId =
  | 'FIRE_CANNON'
  | 'ZOOM'
  | 'LOCK_SPI'
  | 'CLEAR_SPI'
  | 'FIRE_SECONDARY'
  | 'WEAPON_LOCK'
  | 'COUNTERMEASURES'
  | 'PERIODIC_CM'
  | 'SWITCH_WEAPON'
  | 'RIPPLE_QTY'
  | 'EXIT_MODE'
  | 'RADAR_LOCK'
  | 'TGP_VIEW'
  | 'THERMALS'
  | 'LASER_TOGGLE'
  | 'JETTISON'
  | 'RADAR_ACM'
  | 'RADAR_POWER'
  | 'RADAR_MODE'
  | 'RADAR_RANGE'
  | 'RADAR_IRST'
  | 'RADAR_TWS_TARGET';

export interface ControlSlotMeta {
  slotId: SemanticSlotId;
  label: string;
  category: BindCategory;
}

export const CONTROL_SLOTS: ControlSlotMeta[] = [
  { slotId: 'SWITCH_WEAPON', label: 'Switch Secondary Weapon', category: 'weapon' },
  { slotId: 'RIPPLE_QTY', label: 'Bomb/Rocket Ripple Qty', category: 'weapon' },
  { slotId: 'EXIT_MODE', label: 'Exit Weapon Selection', category: 'weapon' },
  { slotId: 'WEAPON_LOCK', label: 'Seeker / Missile Lock', category: 'fire' },
  { slotId: 'FIRE_SECONDARY', label: 'Fire / Drop Secondary', category: 'fire' },
  { slotId: 'FIRE_CANNON', label: 'Fire Primary Cannon', category: 'fire' },
  { slotId: 'COUNTERMEASURES', label: 'Countermeasures Dump', category: 'fire' },
  { slotId: 'PERIODIC_CM', label: 'Periodic Countermeasures', category: 'weapon' },
  { slotId: 'TGP_VIEW', label: 'Targeting Pod View', category: 'target' },
  { slotId: 'THERMALS', label: 'Pod Thermals / NVD', category: 'target' },
  { slotId: 'ZOOM', label: 'Pod / Cockpit Zoom', category: 'target' },
  { slotId: 'LOCK_SPI', label: 'Sight Stabilization / SPI', category: 'target' },
  { slotId: 'CLEAR_SPI', label: 'Clear SPI / CCIP Reset', category: 'target' },
  { slotId: 'LASER_TOGGLE', label: 'Laser Designator Toggle', category: 'target' },
  { slotId: 'JETTISON', label: 'Jettison Drop Tank / Pods', category: 'weapon' },
  { slotId: 'RADAR_LOCK', label: 'Radar Hard Lock', category: 'fire' },
  { slotId: 'RADAR_POWER', label: 'Radar On / Off', category: 'target' },
  { slotId: 'RADAR_MODE', label: 'Radar Mode (TWS/PD/SEA)', category: 'target' },
  { slotId: 'RADAR_RANGE', label: 'Radar Scope Range', category: 'target' },
  { slotId: 'RADAR_IRST', label: 'Radar / IRST Toggle', category: 'target' },
  { slotId: 'RADAR_TWS_TARGET', label: 'Cycle TWS Radar Target', category: 'target' },
  { slotId: 'RADAR_ACM', label: 'Radar ACM / BVR Toggle', category: 'target' },
];

export interface RigPresetDefinition {
  id: RigPresetId;
  name: string;
  subtitle: string;
  diagramTitle: string;
  mouseLabel: string;
  hasMousePaddle: boolean;
  keyboardMode: 'full' | 'tkl';
  slots: Record<SemanticSlotId, string>;
}

const BASE_SLOTS: Record<SemanticSlotId, string> = {
  FIRE_CANNON: 'LMB',
  ZOOM: 'RMB',
  LOCK_SPI: 'MMB',
  CLEAR_SPI: 'ALT+MMB',
  FIRE_SECONDARY: 'M4',
  WEAPON_LOCK: 'M5',
  COUNTERMEASURES: 'CLUTCH',
  PERIODIC_CM: 'ALT+X',
  SWITCH_WEAPON: 'K_1',
  RIPPLE_QTY: 'K_2',
  EXIT_MODE: 'K_3',
  RADAR_LOCK: 'K_R',
  TGP_VIEW: 'K_V',
  THERMALS: 'K_N',
  LASER_TOGGLE: 'K_L',
  JETTISON: 'K_B',
  RADAR_ACM: 'NUM_0',
  RADAR_POWER: 'NUM_1',
  RADAR_MODE: 'NUM_2',
  RADAR_RANGE: 'NUM_3',
  RADAR_IRST: 'NUM_4',
  RADAR_TWS_TARGET: 'NUM_5',
};

export const RIG_PRESETS: Record<RigPresetId, RigPresetDefinition> = {
  '6btn_full': {
    id: '6btn_full',
    name: '6-Button Paddle Mouse + Full-Size',
    subtitle: 'Thumb Paddle (CM) + 100% Numpad Radar',
    diagramTitle: '6-BUTTON PADDLE MOUSE & FULL-SIZE KEYBOARD',
    mouseLabel: '6-Button Mouse',
    hasMousePaddle: true,
    keyboardMode: 'full',
    slots: { ...BASE_SLOTS },
  },
  '5btn_full': {
    id: '5btn_full',
    name: '5-Button Mouse + Full-Size',
    subtitle: 'Standard 5-Button Mouse (X for CM) + Numpad Radar',
    diagramTitle: '5-BUTTON MOUSE & FULL-SIZE KEYBOARD',
    mouseLabel: '5-Button Mouse',
    hasMousePaddle: false,
    keyboardMode: 'full',
    slots: {
      ...BASE_SLOTS,
      COUNTERMEASURES: 'K_X',
    },
  },
  '5btn_tkl': {
    id: '5btn_tkl',
    name: '5-Button Mouse + TKL Compact',
    subtitle: 'Standard 5-Button Mouse + Alt+1–5 / Alt+R Radar Layer',
    diagramTitle: '5-BUTTON MOUSE & TKL COMPACT KEYBOARD',
    mouseLabel: '5-Button Mouse',
    hasMousePaddle: false,
    keyboardMode: 'tkl',
    slots: {
      ...BASE_SLOTS,
      COUNTERMEASURES: 'K_X',
      RADAR_POWER: 'ALT+1',
      RADAR_MODE: 'ALT+2',
      RADAR_RANGE: 'ALT+3',
      RADAR_IRST: 'ALT+4',
      RADAR_TWS_TARGET: 'ALT+5',
      RADAR_ACM: 'ALT+R',
    },
  },
};

const CANONICAL_KEY_TO_SLOT: Record<string, SemanticSlotId> = {
  LMB: 'FIRE_CANNON',
  RMB: 'ZOOM',
  MMB: 'LOCK_SPI',
  'ALT+MMB': 'CLEAR_SPI',
  M4: 'FIRE_SECONDARY',
  M5: 'WEAPON_LOCK',
  CLUTCH: 'COUNTERMEASURES',
  'ALT+X': 'PERIODIC_CM',
  K_1: 'SWITCH_WEAPON',
  K_2: 'RIPPLE_QTY',
  K_3: 'EXIT_MODE',
  K_R: 'RADAR_LOCK',
  K_V: 'TGP_VIEW',
  K_N: 'THERMALS',
  K_L: 'LASER_TOGGLE',
  K_B: 'JETTISON',
  NUM_0: 'RADAR_ACM',
  NUM_1: 'RADAR_POWER',
  NUM_2: 'RADAR_MODE',
  NUM_3: 'RADAR_RANGE',
  NUM_4: 'RADAR_IRST',
  NUM_5: 'RADAR_TWS_TARGET',
};

const TOKEN_TO_SLOT: Record<string, SemanticSlotId> = {
  LMB: 'FIRE_CANNON',
  RMB: 'ZOOM',
  MMB: 'LOCK_SPI',
  'ALT+MMB': 'CLEAR_SPI',
  M4: 'FIRE_SECONDARY',
  M5: 'WEAPON_LOCK',
  CLUTCH: 'COUNTERMEASURES',
  PADDLE: 'COUNTERMEASURES',
  'ALT+X': 'PERIODIC_CM',
  '1': 'SWITCH_WEAPON',
  '2': 'RIPPLE_QTY',
  '3': 'EXIT_MODE',
  R: 'RADAR_LOCK',
  V: 'TGP_VIEW',
  N: 'THERMALS',
  L: 'LASER_TOGGLE',
  B: 'JETTISON',
  'NUM 0': 'RADAR_ACM',
  'NUM 1': 'RADAR_POWER',
  'NUM 2': 'RADAR_MODE',
  'NUM 3': 'RADAR_RANGE',
  'NUM 4': 'RADAR_IRST',
  'NUM 5': 'RADAR_TWS_TARGET',
};

export function getKeyToken(keyId: string): string {
  const found = HARDWARE_KEYS.find((k) => k.id === keyId);
  if (found) return found.token;
  return keyId.replace(/^K_/, '').replace(/^NUM_/, 'Num ');
}

export function resolveSlotKey(
  slotId: SemanticSlotId,
  rigId: RigPresetId,
  customOverrides?: Partial<Record<SemanticSlotId, string>>
): string {
  const override = customOverrides?.[slotId];
  if (override) return override;
  const preset = RIG_PRESETS[rigId] ?? RIG_PRESETS['6btn_full'];
  return preset.slots[slotId] ?? BASE_SLOTS[slotId];
}

function rewriteStepTokens(
  text: string,
  rigId: RigPresetId,
  customOverrides?: Partial<Record<SemanticSlotId, string>>
): string {
  return text.replace(/\[([^\]]+)\]/g, (full, rawToken: string) => {
    const slot = TOKEN_TO_SLOT[rawToken.trim().toUpperCase()];
    if (!slot) return full;
    const keyId = resolveSlotKey(slot, rigId, customOverrides);
    return `[${getKeyToken(keyId)}]`;
  });
}

export function resolveWeaponForRig(
  weapon: Weapon | null,
  rigId: RigPresetId,
  customOverrides?: Partial<Record<SemanticSlotId, string>>,
  sensors?: Pick<SensorSuite, 'hasTGP' | 'hasCM' | 'hasRadar'>
): Weapon | null {
  if (!weapon) return null;

  const noTgp = sensors ? sensors.hasTGP === false : false;
  const noCm = sensors ? sensors.hasCM === false : false;
  const isLaserWeapon =
    weapon.roleTag === 'lgb' ||
    weapon.roleTag === 'agm_laser' ||
    weapon.roleTag === 'dual_mode_bomb';

  let filteredBinds = weapon.binds.filter((b) => {
    if (noCm && (b.keyId === 'CLUTCH' || b.keyId === 'ALT+X')) return false;
    if (noTgp && b.keyId === 'K_N') return false;
    if (noTgp && !isLaserWeapon && b.keyId === 'K_L') return false;
    return true;
  });

  const resolvedBinds = filteredBinds.map((b) => {
    const slot = CANONICAL_KEY_TO_SLOT[b.keyId];
    const mappedKey = slot ? resolveSlotKey(slot, rigId, customOverrides) : b.keyId;
    let label = b.label;
    if (noTgp && b.keyId === 'K_V') {
      label = 'Seeker / TV View';
    }
    return { ...b, keyId: mappedKey, label };
  });

  const adaptStepText = (txt: string): string => {
    let out = txt;
    if (noTgp) {
      out = out
        .replace(/LITENING II|TIALD Pod|TIALD|Targeting Pod|Pod/gi, 'Seeker / HUD')
        .replace(/\s*\+\s*\[N\]\s*Thermals/gi, '')
        .replace(/\[N\]\s*Thermals,?\s*/gi, '');
    }
    return rewriteStepTokens(out, rigId, customOverrides);
  };

  return {
    ...weapon,
    steps: weapon.steps.map(adaptStepText),
    note: weapon.note ? adaptStepText(weapon.note) : weapon.note,
    binds: resolvedBinds,
  };
}

export function extractStepKeyIds(
  stepText: string,
  rigId: RigPresetId,
  customOverrides?: Partial<Record<SemanticSlotId, string>>
): string[] {
  const out: string[] = [];
  const matches = stepText.match(/\[([^\]]+)\]/g);
  if (!matches) return out;
  for (const m of matches) {
    const token = m.slice(1, -1).trim().toUpperCase();
    const slot = TOKEN_TO_SLOT[token];
    if (slot) {
      out.push(resolveSlotKey(slot, rigId, customOverrides));
      continue;
    }
    const direct = HARDWARE_KEYS.find((hk) => hk.token.toUpperCase() === token);
    if (direct) out.push(direct.id);
  }
  return out;
}
