import type {
  AircraftProfile,
  AircraftRaw,
  EraId,
  KeyBindHighlight,
  Loadout,
  NationId,
  UserProfile,
  Weapon,
} from '../types/tacDeck';
import { DEFAULT_SHORTCUTS } from '../constants/hardwareKeys';

export interface GeneratedLoadoutEntry {
  source: string;
  displayName?: string;
  theater?: string;
  sensorLabel?: string | null;
  loadouts: Array<{
    id: string;
    title: string;
    roleBadge: string;
    pylons: string[];
    tactic: string;
    weaponIds?: string[];
    weapons?: Weapon[];
    weaponOverrides?: Record<string, Partial<Weapon>>;
  }>;
}

export function defaultUserProfile(): UserProfile {
  return {
    favorites: ['saab_jas39c_south_africa', 'harrier_gr7'],
    customAircrafts: {},
    extraAircrafts: [],
    deletedAircraftIds: [],
    shortcuts: { ...DEFAULT_SHORTCUTS },
    overlayOpacity: 0.88,
    overlayPreset: 'mini-hud',
    autoOverlayOnSpawn: true,
    showFlightStrip: true,
    telemetryHost: '127.0.0.1:8111',
    rigPreset: '6btn_full',
    slotOverrides: {},
    lastLoadoutByAircraft: {},
    overlayPos: null,
    audioCuesEnabled: true,
    onboardingDismissed: false,
  };
}

/**
 * Strips any unexpected fields and persists ONLY lightweight user overrides,
 * favorites, custom loadouts, and keybind settings (never the 406-jet catalog).
 */
export function sanitizeUserOverrides(profile: Partial<UserProfile> | UserProfile): UserProfile {
  const defaults = defaultUserProfile();
  return {
    favorites: Array.isArray(profile.favorites) ? [...profile.favorites] : defaults.favorites,
    customAircrafts:
      profile.customAircrafts && typeof profile.customAircrafts === 'object'
        ? profile.customAircrafts
        : defaults.customAircrafts,
    extraAircrafts: Array.isArray(profile.extraAircrafts)
      ? profile.extraAircrafts
      : defaults.extraAircrafts,
    deletedAircraftIds: Array.isArray(profile.deletedAircraftIds)
      ? profile.deletedAircraftIds
      : defaults.deletedAircraftIds,
    shortcuts: { ...DEFAULT_SHORTCUTS, ...(profile.shortcuts ?? {}) },
    overlayOpacity:
      typeof profile.overlayOpacity === 'number'
        ? profile.overlayOpacity
        : defaults.overlayOpacity,
    overlayPreset:
      profile.overlayPreset === 'slim-strip' || profile.overlayPreset === 'mini-hud'
        ? profile.overlayPreset
        : defaults.overlayPreset,
    autoOverlayOnSpawn:
      typeof profile.autoOverlayOnSpawn === 'boolean'
        ? profile.autoOverlayOnSpawn
        : defaults.autoOverlayOnSpawn,
    showFlightStrip:
      typeof profile.showFlightStrip === 'boolean'
        ? profile.showFlightStrip
        : defaults.showFlightStrip,
    telemetryHost:
      typeof profile.telemetryHost === 'string' && profile.telemetryHost.trim().length > 0
        ? profile.telemetryHost
        : defaults.telemetryHost,
    rigPreset: profile.rigPreset ?? defaults.rigPreset,
    slotOverrides:
      profile.slotOverrides && typeof profile.slotOverrides === 'object'
        ? profile.slotOverrides
        : defaults.slotOverrides,
    lastLoadoutByAircraft:
      profile.lastLoadoutByAircraft && typeof profile.lastLoadoutByAircraft === 'object'
        ? profile.lastLoadoutByAircraft
        : defaults.lastLoadoutByAircraft,
    overlayPos: Array.isArray(profile.overlayPos) && profile.overlayPos.length === 2
      ? [profile.overlayPos[0], profile.overlayPos[1]]
      : null,
    audioCuesEnabled:
      typeof profile.audioCuesEnabled === 'boolean'
        ? profile.audioCuesEnabled
        : defaults.audioCuesEnabled,
    onboardingDismissed:
      typeof profile.onboardingDismissed === 'boolean'
        ? profile.onboardingDismissed
        : defaults.onboardingDismissed,
  };
}

export function buildAircraftProfiles(
  rawAircraft: AircraftRaw[],
  weaponsDb: Record<string, Weapon>,
  generatedLoadouts: Record<string, GeneratedLoadoutEntry>,
  userProfile?: UserProfile
): AircraftProfile[] {
  const resolveWeapon = (wid: string, override?: Partial<Weapon>): Weapon | null => {
    const base = weaponsDb[wid];
    if (!base) return null;
    if (!override) return base;
    return {
      ...base,
      ...override,
      binds: (override.binds ?? base.binds).map((b) => ({ ...b })),
      steps: override.steps ?? [...base.steps],
    };
  };

  const baseProfiles: AircraftProfile[] = [];

  for (const ac of rawAircraft) {
    const gen = generatedLoadouts[ac.id];
    const armory: Weapon[] = [];
    for (const wid of ac.weaponIds) {
      const w = resolveWeapon(wid);
      if (w) armory.push(w);
    }

    const loadouts: Loadout[] = (gen?.loadouts ?? []).map((lo) => {
      let weapons: Weapon[];
      if (lo.weapons && lo.weapons.length > 0) {
        weapons = lo.weapons;
      } else {
        weapons = [];
        for (const wid of lo.weaponIds ?? []) {
          const w = resolveWeapon(wid, lo.weaponOverrides?.[wid]);
          if (w) weapons.push(w);
        }
      }
      return {
        id: lo.id,
        title: lo.title,
        roleBadge: lo.roleBadge,
        pylons: lo.pylons,
        tactic: lo.tactic,
        weapons,
      };
    });

    const sensors = gen?.sensorLabel
      ? { ...ac.sensors, sensorLabel: gen.sensorLabel }
      : ac.sensors;

    const era: EraId =
      ac.era ?? (ac.br < 10.7 ? 'cold_war' : ac.br < 13.0 ? 'gen4' : 'top_tier');

    baseProfiles.push({
      id: ac.id,
      name: gen?.displayName || ac.displayName,
      nation: ac.nation,
      nationCode: ac.nationCode,
      rank: ac.rank,
      br: ac.br,
      era,
      unitClass: ac.unitClass,
      theater: gen?.theater || `NUCLEAR ESCALATION // ${ac.nationCode}`,
      hasRadar: ac.sensors.hasRadar,
      sensors,
      armory,
      loadouts,
    });
  }

  return applyUserAircraftOverrides(baseProfiles, userProfile);
}

/**
 * Applies user-only aircraft deletions, custom edits, and extra aircraft onto immutable base profiles
 * in O(N) pointer copies without rebuilding unmodified aircraft entries.
 */
export function applyUserAircraftOverrides(
  baseProfiles: AircraftProfile[],
  userProfile?: Pick<UserProfile, 'deletedAircraftIds' | 'customAircrafts' | 'extraAircrafts'>
): AircraftProfile[] {
  if (!userProfile) return baseProfiles;
  const deletedIds = userProfile.deletedAircraftIds ?? [];
  const customMap = userProfile.customAircrafts ?? {};
  const extraList = userProfile.extraAircrafts ?? [];

  if (
    deletedIds.length === 0 &&
    Object.keys(customMap).length === 0 &&
    extraList.length === 0
  ) {
    return baseProfiles;
  }

  const deleted = new Set(deletedIds);
  const result: AircraftProfile[] = [];
  const seenIds = new Set<string>();

  for (const ac of baseProfiles) {
    if (deleted.has(ac.id)) continue;
    const custom = customMap[ac.id];
    const picked = custom ?? ac;
    result.push(picked);
    seenIds.add(picked.id);
  }

  for (const extra of extraList) {
    if (!deleted.has(extra.id) && !seenIds.has(extra.id)) {
      result.push(extra);
      seenIds.add(extra.id);
    }
  }

  return result;
}

export function normalizeAircraftKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function matchTelemetryAircraftId(
  rawType: string | null | undefined,
  aircraftList: AircraftProfile[]
): AircraftProfile | null {
  if (!rawType) return null;
  const trimmed = rawType.trim().toLowerCase();
  if (!trimmed) return null;

  const exact = aircraftList.find((a) => a.id.toLowerCase() === trimmed);
  if (exact) return exact;

  const norm = normalizeAircraftKey(trimmed);
  const byNormId = aircraftList.find((a) => normalizeAircraftKey(a.id) === norm);
  if (byNormId) return byNormId;

  const byName = aircraftList.find((a) => normalizeAircraftKey(a.name).includes(norm));
  return byName ?? null;
}

export interface AircraftFilterOptions {
  nation: NationId | 'all';
  rank: number | 'all';
  era?: EraId | 'all';
  role?: 'all' | 'fighter' | 'strike';
  favoritesOnly: boolean;
  favorites: Set<string>;
  search: string;
}

const searchHaystackCache = new WeakMap<AircraftProfile, string>();

function getSearchHaystack(ac: AircraftProfile): string {
  let cached = searchHaystackCache.get(ac);
  if (cached !== undefined) return cached;
  cached = `${ac.name} ${ac.id} ${ac.br} ${ac.nationCode} ${ac.armory.map((w) => w.name).join(' ')}`.toLowerCase();
  searchHaystackCache.set(ac, cached);
  return cached;
}

export function filterAircraftList(
  list: AircraftProfile[],
  opts: AircraftFilterOptions
): AircraftProfile[] {
  const q = opts.search.trim().toLowerCase();
  return list.filter((ac) => {
    if (opts.nation !== 'all' && ac.nation !== opts.nation) return false;
    if (opts.rank !== 'all' && ac.rank !== opts.rank) return false;
    if (opts.era && opts.era !== 'all') {
      const acEra: EraId =
        ac.era ?? (ac.br < 10.7 ? 'cold_war' : ac.br < 13.0 ? 'gen4' : 'top_tier');
      if (acEra !== opts.era) return false;
    }
    if (opts.role && opts.role !== 'all') {
      const isFighter = ac.unitClass === 'exp_fighter';
      if (opts.role === 'fighter' && !isFighter) return false;
      if (opts.role === 'strike' && isFighter) return false;
    }
    if (opts.favoritesOnly && !opts.favorites.has(ac.id)) return false;
    if (q && !getSearchHaystack(ac).includes(q)) return false;
    return true;
  });
}

export function getEffectiveWeaponBinds(
  binds: KeyBindHighlight[] | undefined,
  hasRadar: boolean
): KeyBindHighlight[] {
  if (!binds) return [];
  if (hasRadar) return binds;
  return binds.filter((b) => {
    const k = b.keyId;
    return !k.startsWith('NUM_') && !['ALT+1', 'ALT+2', 'ALT+3', 'ALT+4', 'ALT+5', 'ALT+R'].includes(k);
  });
}
