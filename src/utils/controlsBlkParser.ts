import type { SemanticSlotId } from '../constants/rigPresets';

/**
 * DirectInput scan codes used by War Thunder `controls.blk`
 */
const DIK_TO_KEY_ID: Record<number, string> = {
  2: 'K_1',
  3: 'K_2',
  4: 'K_3',
  5: 'K_4',
  6: 'K_5',
  7: 'K_6',
  16: 'K_Q',
  17: 'K_W',
  18: 'K_E',
  19: 'K_R',
  30: 'K_A',
  31: 'K_S',
  32: 'K_D',
  33: 'K_F',
  34: 'K_G',
  38: 'K_L',
  44: 'K_Z',
  45: 'K_X',
  46: 'K_C',
  47: 'K_V',
  48: 'K_B',
  49: 'K_N',
  56: 'K_ALT',
  184: 'K_ALT',
  82: 'NUM_0',
  79: 'NUM_1',
  80: 'NUM_2',
  81: 'NUM_3',
  75: 'NUM_4',
  76: 'NUM_5',
};

const MOUSE_BTN_TO_KEY_ID: Record<number, string> = {
  0: 'LMB',
  1: 'RMB',
  2: 'MMB',
  3: 'M4',
  4: 'M5',
  5: 'CLUTCH',
};

const WT_ACTION_TO_SLOT: Record<string, SemanticSlotId> = {
  ID_FIRE_CANNONS: 'FIRE_CANNON',
  ID_FIRE_ADDITIONAL_GUNS: 'FIRE_CANNON',
  ID_ZOOM_TOGGLE: 'ZOOM',
  ID_TARGETING_HOLD_GM: 'LOCK_SPI',
  ID_DESIGNATE_TARGET: 'LOCK_SPI',
  ID_UNLOCK_TARGET: 'CLEAR_SPI',
  ID_FIRE_SECONDARY_WEAPONS: 'FIRE_SECONDARY',
  ID_FIRE_AGM: 'FIRE_SECONDARY',
  ID_FIRE_AAM: 'FIRE_SECONDARY',
  ID_WEAPON_LOCK: 'WEAPON_LOCK',
  ID_FLARES: 'COUNTERMEASURES',
  ID_FLARES_SERIES: 'PERIODIC_CM',
  ID_SWITCH_SHOOTING_CYCLE_SECONDARY: 'SWITCH_WEAPON',
  ID_CHANGE_SHOT_FREQ: 'RIPPLE_QTY',
  ID_EXIT_SHOOTING_CYCLE_MODE: 'EXIT_MODE',
  ID_SENSOR_TARGET_LOCK: 'RADAR_LOCK',
  ID_LOCK_TARGET: 'RADAR_LOCK',
  ID_CAMERA_OPTICS: 'TGP_VIEW',
  ID_NV_TOGGLE: 'THERMALS',
  ID_LASER_DESIGNATOR: 'LASER_TOGGLE',
  ID_JETTISON_SECONDARY: 'JETTISON',
  ID_SENSOR_SWITCH: 'RADAR_POWER',
  ID_SENSOR_MODE_SWITCH: 'RADAR_MODE',
  ID_SENSOR_RANGE_SWITCH: 'RADAR_RANGE',
  ID_SENSOR_TYPE_SWITCH: 'RADAR_IRST',
  ID_SENSOR_TARGET_SWITCH: 'RADAR_TWS_TARGET',
  ID_SENSOR_ACM_SWITCH: 'RADAR_ACM',
};

function resolveCombo(keys: number[], mouseButtons: number[]): string | null {
  const hasAlt = keys.includes(56) || keys.includes(184);
  const nonModKeys = keys.filter((k) => k !== 56 && k !== 184);

  if (mouseButtons.length > 0) {
    const mb = MOUSE_BTN_TO_KEY_ID[mouseButtons[0]];
    if (!mb) return null;
    if (hasAlt && mb === 'MMB') return 'ALT+MMB';
    return mb;
  }

  if (nonModKeys.length > 0) {
    const primary = DIK_TO_KEY_ID[nonModKeys[0]];
    if (!primary) return null;
    if (hasAlt) {
      const stripped = primary.replace(/^K_/, '');
      const candidate = `ALT+${stripped}`;
      if (['ALT+X', 'ALT+1', 'ALT+2', 'ALT+3', 'ALT+4', 'ALT+5', 'ALT+R'].includes(candidate)) {
        return candidate;
      }
    }
    return primary;
  }

  return null;
}

export interface ControlsImportResult {
  overrides: Partial<Record<SemanticSlotId, string>>;
  matchedCount: number;
  summary: string[];
}

export function parseWarThunderControlsBlk(blkText: string): ControlsImportResult {
  const overrides: Partial<Record<SemanticSlotId, string>> = {};
  const summary: string[] = [];

  const blockRegex = /\b(ID_[A-Z0-9_]+)\s*\{([^}]*)\}/g;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(blkText)) !== null) {
    const actionId = match[1];
    const slot = WT_ACTION_TO_SLOT[actionId];
    if (!slot || overrides[slot]) continue;

    const body = match[2];
    const kbMatches = [...body.matchAll(/keyboardKey:i=(\d+)/g)].map((m) => parseInt(m[1], 10));
    const mbMatches = [...body.matchAll(/mouseButton:i=(\d+)/g)].map((m) => parseInt(m[1], 10));

    const keyId = resolveCombo(kbMatches, mbMatches);
    if (keyId) {
      overrides[slot] = keyId;
      summary.push(`${slot} -> ${keyId}`);
    }
  }

  return {
    overrides,
    matchedCount: Object.keys(overrides).length,
    summary,
  };
}
