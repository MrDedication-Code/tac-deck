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

export function buildAircraftProfiles(
  rawAircraft: AircraftRaw[],
  weaponsDb: Record<string, Weapon>,
  generatedLoadouts: Record<string, GeneratedLoadoutEntry>,
  userProfile?: UserProfile
): AircraftProfile[] {
  const deleted = new Set(userProfile?.deletedAircraftIds ?? []);
  const customMap = userProfile?.customAircrafts ?? {};

  const resolveWeapon = (wid: string, override?: Partial<Weapon>): Weapon | null => {
    const base = weaponsDb[wid];
    if (!base) return null;
    if (!override) return { ...base, binds: base.binds.map((b) => ({ ...b })) };
    return {
      ...base,
      ...override,
      binds: (override.binds ?? base.binds).map((b) => ({ ...b })),
      steps: override.steps ?? [...base.steps],
    };
  };

  const baseProfiles: AircraftProfile[] = [];

  for (const ac of rawAircraft) {
    if (deleted.has(ac.id)) continue;
    if (customMap[ac.id]) {
      baseProfiles.push(customMap[ac.id]);
      continue;
    }

    const gen = generatedLoadouts[ac.id];
    const armory: Weapon[] = ac.weaponIds
      .map((wid) => resolveWeapon(wid))
      .filter((w): w is Weapon => w !== null);

    const loadouts: Loadout[] = (gen?.loadouts ?? []).map((lo) => {
      const weapons: Weapon[] =
        lo.weapons && lo.weapons.length > 0
          ? lo.weapons
          : (lo.weaponIds ?? [])
              .map((wid) => resolveWeapon(wid, lo.weaponOverrides?.[wid]))
              .filter((w): w is Weapon => w !== null);
      return {
        id: lo.id,
        title: lo.title,
        roleBadge: lo.roleBadge,
        pylons: lo.pylons,
        tactic: lo.tactic,
        weapons,
      };
    });

    const sensors = {
      ...ac.sensors,
      sensorLabel: gen?.sensorLabel || ac.sensors.sensorLabel,
    };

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

  for (const extra of userProfile?.extraAircrafts ?? []) {
    if (!deleted.has(extra.id) && !baseProfiles.some((a) => a.id === extra.id)) {
      baseProfiles.push(extra);
    }
  }

  return baseProfiles;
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
    if (q) {
      const hay = `${ac.name} ${ac.id} ${ac.br} ${ac.nationCode} ${ac.armory.map((w) => w.name).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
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
