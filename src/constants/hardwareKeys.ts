import type { NationId, ShortcutBindings } from '../types/tacDeck';

export interface HardwareKeyMeta {
  id: string;
  label: string;
  token: string;
  keys?: string[];
}

export const HARDWARE_KEYS: HardwareKeyMeta[] = [
  { id: 'LMB', label: 'LMB (Primary Cannon)', token: 'LMB' },
  { id: 'RMB', label: 'RMB (Zoom / Track)', token: 'RMB' },
  { id: 'MMB', label: 'MMB (Sight Stab / SPI)', token: 'MMB' },
  { id: 'M4', label: 'M4 (Mouse Side Back)', token: 'M4' },
  { id: 'M5', label: 'M5 (Mouse Side Fwd)', token: 'M5' },
  { id: 'CLUTCH', label: 'Mouse Thumb Paddle', token: 'Paddle' },
  { id: 'ALT+MMB', label: 'Alt + MMB (Clear SPI)', token: 'Alt+MMB', keys: ['K_ALT', 'MMB'] },
  { id: 'ALT+X', label: 'Alt + X (Periodic CM)', token: 'Alt+X', keys: ['K_ALT', 'K_X'] },
  { id: 'ALT+1', label: 'Alt + 1 (TKL Radar Power)', token: 'Alt+1', keys: ['K_ALT', 'K_1'] },
  { id: 'ALT+2', label: 'Alt + 2 (TKL Radar Mode)', token: 'Alt+2', keys: ['K_ALT', 'K_2'] },
  { id: 'ALT+3', label: 'Alt + 3 (TKL Radar Range)', token: 'Alt+3', keys: ['K_ALT', 'K_3'] },
  { id: 'ALT+4', label: 'Alt + 4 (TKL Radar/IRST)', token: 'Alt+4', keys: ['K_ALT', 'K_4'] },
  { id: 'ALT+5', label: 'Alt + 5 (TKL TWS Target)', token: 'Alt+5', keys: ['K_ALT', 'K_5'] },
  { id: 'ALT+R', label: 'Alt + R (TKL ACM/BVR)', token: 'Alt+R', keys: ['K_ALT', 'K_R'] },
  { id: 'K_1', label: 'Key 1', token: '1' },
  { id: 'K_2', label: 'Key 2', token: '2' },
  { id: 'K_3', label: 'Key 3', token: '3' },
  { id: 'K_4', label: 'Key 4', token: '4' },
  { id: 'K_5', label: 'Key 5', token: '5' },
  { id: 'K_6', label: 'Key 6', token: '6' },
  { id: 'K_R', label: 'Key R', token: 'R' },
  { id: 'K_V', label: 'Key V', token: 'V' },
  { id: 'K_N', label: 'Key N', token: 'N' },
  { id: 'K_L', label: 'Key L', token: 'L' },
  { id: 'K_B', label: 'Key B', token: 'B' },
  { id: 'K_C', label: 'Key C', token: 'C' },
  { id: 'K_F', label: 'Key F', token: 'F' },
  { id: 'K_G', label: 'Key G', token: 'G' },
  { id: 'K_X', label: 'Key X', token: 'X' },
  { id: 'K_Z', label: 'Key Z', token: 'Z' },
  { id: 'K_ALT', label: 'Key Alt', token: 'Alt' },
  { id: 'NUM_0', label: 'Num 0 (ACM/BVR)', token: 'Num 0' },
  { id: 'NUM_1', label: 'Num 1 (Radar On/Off)', token: 'Num 1' },
  { id: 'NUM_2', label: 'Num 2 (Radar Mode)', token: 'Num 2' },
  { id: 'NUM_3', label: 'Num 3 (Radar Range)', token: 'Num 3' },
  { id: 'NUM_4', label: 'Num 4 (Radar/IRST)', token: 'Num 4' },
  { id: 'NUM_5', label: 'Num 5 (TWS Target)', token: 'Num 5' },
];

export const HARDWARE_KEYS_BY_ID: Record<string, HardwareKeyMeta> = Object.fromEntries(
  HARDWARE_KEYS.map((k) => [k.id, k])
);

export interface NationInfo {
  id: NationId;
  code: string;
  label: string;
}

export const NATIONS: NationInfo[] = [
  { id: 'usa', code: 'US', label: 'USA' },
  { id: 'germany', code: 'DE', label: 'Germany' },
  { id: 'ussr', code: 'SU', label: 'USSR' },
  { id: 'britain', code: 'UK', label: 'Great Britain' },
  { id: 'japan', code: 'JP', label: 'Japan' },
  { id: 'china', code: 'CN', label: 'China' },
  { id: 'italy', code: 'IT', label: 'Italy' },
  { id: 'france', code: 'FR', label: 'France' },
  { id: 'sweden', code: 'SE', label: 'Sweden' },
  { id: 'israel', code: 'IL', label: 'Israel' },
];

export const DEFAULT_SHORTCUTS: ShortcutBindings = {
  toggleVisibility: 'CommandOrControl+Shift+K',
  toggleOverlay: 'CommandOrControl+Shift+O',
  toggleClickThrough: 'CommandOrControl+Shift+C',
  loadout1: 'CommandOrControl+Shift+1',
  loadout2: 'CommandOrControl+Shift+2',
  loadout3: 'CommandOrControl+Shift+3',
  loadout4: 'CommandOrControl+Shift+4',
  weaponPrev: 'CommandOrControl+Shift+Q',
  weaponNext: 'CommandOrControl+Shift+E',
};
