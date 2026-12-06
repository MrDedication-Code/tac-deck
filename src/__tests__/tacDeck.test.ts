import { describe, expect, it } from 'vitest';
import rawAircraftJson from '../data/aircraft.json';
import weaponsDbJson from '../data/weapons_db.json';
import generatedLoadoutsJson from '../data/generated_loadouts.json';
import { NATIONS } from '../constants/hardwareKeys';
import { resolveWeaponForRig } from '../constants/rigPresets';
import { parseWarThunderControlsBlk } from '../utils/controlsBlkParser';
import type { AircraftRaw, Weapon } from '../types/tacDeck';
import {
  applyUserAircraftOverrides,
  buildAircraftProfiles,
  defaultUserProfile,
  filterAircraftList,
  getEffectiveWeaponBinds,
  matchTelemetryAircraftId,
  sanitizeUserOverrides,
  type GeneratedLoadoutEntry,
} from '../utils/tacDeckData';

const weaponsDb = weaponsDbJson as Record<string, Weapon>;
const profiles = buildAircraftProfiles(
  rawAircraftJson as AircraftRaw[],
  weaponsDb,
  generatedLoadoutsJson as Record<string, GeneratedLoadoutEntry>,
  defaultUserProfile()
);

describe('TAC-DECK Full Nuclear Escalation (BR >= 8.7) & Polish Verification', () => {
  it('loads all 406 unique-name BR >= 8.7 aircraft across all 10 nations & Ranks V-IX', () => {
    expect(profiles.length).toBeGreaterThanOrEqual(400);
    expect(profiles.every((a) => a.br >= 8.7)).toBe(true);
    for (const n of NATIONS) {
      expect(profiles.some((a) => a.nation === n.id)).toBe(true);
    }
    for (const rank of [5, 6, 7, 8, 9]) {
      expect(profiles.some((a) => a.rank === rank)).toBe(true);
    }
    // Zero duplicate displayNames
    const uniqueNames = new Set(profiles.map((a) => a.name));
    expect(uniqueNames.size).toBe(profiles.length);

    // Every aircraft has >= 1 non-empty loadout and no non-Harrier ADEN25 fallbacks
    expect(profiles.every((a) => a.loadouts.length >= 1 && a.loadouts[0].weapons.length >= 1)).toBe(
      true
    );
    const nonHarrierAden = profiles.filter(
      (a) =>
        !a.id.startsWith('harrier') &&
        a.loadouts.some((lo) => lo.weapons.some((w) => w.id === 'uk_25mm_aden_25'))
    );
    expect(nonHarrierAden).toHaveLength(0);

    const gripen = profiles.find((a) => a.id === 'saab_jas39c_south_africa');
    expect(gripen?.name).toBe('JAS39C Gripen (UK)');
    expect(gripen?.loadouts).toHaveLength(4);
    expect(gripen?.loadouts[0].title).toBe('1. SEAD & DEPOT SATURATION');

    const harrier = profiles.find((a) => a.id === 'harrier_gr7');
    expect(harrier?.name).toBe('Harrier GR.7 (UK)');
    expect(harrier?.hasRadar).toBe(false);
    expect(harrier?.sensors.sensorLabel).toBe('TIALD / FLIR / MAW EQUIPPED');
    expect(harrier?.loadouts[0].title).toBe('1. SEAD & SPAA HUNTER');
  });

  it('classifies Cold War MCLOS, SACLOS, Rear-Aspect IR, APKWS, and ARM SEAD weapons accurately', () => {
    expect(weaponsDb['us_agm_12b_bullpup']?.roleTag).toBe('agm_mclos');
    expect(weaponsDb['us_agm_12b_bullpup']?.steps.join(' ')).not.toContain('[V]');
    expect(weaponsDb['uk_fireflash']?.roleTag).toBe('aam_saclos');
    expect(weaponsDb['us_aim9b_sidewinder']?.roleTag).toBe('aam_ir_rear');
    expect(weaponsDb['us_apkws_m151']?.roleTag).toBe('agm_laser');
    expect(weaponsDb['uk_alarm']?.roleTag).toBe('arm_sead');

    const tornadoGr4 = profiles.find((a) => a.id === 'tornado_gr4');
    expect(tornadoGr4?.loadouts[0].weapons.some((w) => w.id === 'uk_alarm')).toBe(true);
    expect(
      tornadoGr4?.loadouts.find((l) => l.title.includes('PURE CAP'))?.weapons.some(
        (w) => w.id === 'uk_alarm'
      )
    ).toBe(false);

    const seaHarrierFa2 = profiles.find((a) => a.id === 'sea_harrier_fa2');
    expect(seaHarrierFa2?.loadouts[0].title).toBe('1. BVR / AIR SUPERIORITY');
  });

  it('rewrites weapon binds dynamically for Rig Presets AND aircraft missing TGP/CM', () => {
    const gripen = profiles.find((a) => a.id === 'saab_jas39c_south_africa')!;
    const aim9m = gripen.armory.find((w) => w.id === 'us_aim9m_sidewinder')!;
    const gbu39 = gripen.armory.find((w) => w.id === 'us_gbu_39')!;

    const fiveBtnFull = resolveWeaponForRig(aim9m, '5btn_full')!;
    expect(fiveBtnFull.binds.some((b) => b.keyId === 'K_X')).toBe(true);
    expect(fiveBtnFull.binds.some((b) => b.keyId === 'CLUTCH')).toBe(false);
    expect(fiveBtnFull.steps.join(' ')).toContain('[X]');

    const fiveBtnTkl = resolveWeaponForRig(aim9m, '5btn_tkl')!;
    expect(fiveBtnTkl.binds.some((b) => b.keyId === 'ALT+4')).toBe(true);
    expect(fiveBtnTkl.steps.join(' ')).toContain('[Alt+4]');

    // TGP-aware + CM-aware adaptation
    const noTgpGbu = resolveWeaponForRig(gbu39, '6btn_full', undefined, {
      hasTGP: false,
      hasCM: true,
      hasRadar: true,
    })!;
    expect(noTgpGbu.binds.some((b) => b.keyId === 'K_N')).toBe(false);
    expect(noTgpGbu.steps.join(' ')).not.toContain('LITENING');
    expect(noTgpGbu.steps.join(' ')).toContain('Seeker / HUD');

    const noCmAim9 = resolveWeaponForRig(aim9m, '6btn_full', undefined, {
      hasTGP: false,
      hasCM: false,
      hasRadar: false,
    })!;
    expect(noCmAim9.binds.some((b) => b.keyId === 'CLUTCH' || b.keyId === 'ALT+X')).toBe(false);
  });

  it('parses War Thunder controls.blk hotkeys into TAC-DECK semantic slots', () => {
    const sampleBlk = `
      hotkeys {
        ID_FLARES {
          mouseButton:i=3
        }
        ID_SENSOR_MODE_SWITCH {
          keyboardKey:i=56
          keyboardKey:i=3
        }
        ID_WEAPON_LOCK {
          mouseButton:i=4
        }
      }
    `;
    const res = parseWarThunderControlsBlk(sampleBlk);
    expect(res.matchedCount).toBe(3);
    expect(res.overrides.COUNTERMEASURES).toBe('M4');
    expect(res.overrides.RADAR_MODE).toBe('ALT+2');
    expect(res.overrides.WEAPON_LOCK).toBe('M5');
  });

  it('matches War Thunder 8111/indicators `type` strings and suppresses radar binds without radar', () => {
    expect(matchTelemetryAircraftId('harrier_gr7', profiles)?.id).toBe('harrier_gr7');
    expect(matchTelemetryAircraftId('EF_2000_FGR4', profiles)?.id).toBe('ef_2000_fgr4');
    expect(matchTelemetryAircraftId('', profiles)).toBeNull();

    const sampleBinds = [
      { keyId: 'K_1', label: 'Select Weapon', category: 'weapon' as const },
      { keyId: 'NUM_2', label: 'TWS Mode', category: 'target' as const },
      { keyId: 'ALT+4', label: 'IRST', category: 'target' as const },
      { keyId: 'M4', label: 'Fire', category: 'fire' as const },
    ];
    expect(getEffectiveWeaponBinds(sampleBinds, false).map((b) => b.keyId)).toEqual([
      'K_1',
      'M4',
    ]);
  });

  it('filters by era, nation, rank, role, favorites, and search query', () => {
    const favs = new Set(['harrier_gr7', 'saab_jas39c_south_africa']);
    const coldWarJets = filterAircraftList(profiles, {
      nation: 'all',
      rank: 'all',
      era: 'cold_war',
      role: 'all',
      favoritesOnly: false,
      favorites: favs,
      search: '',
    });
    expect(coldWarJets.length).toBeGreaterThan(50);
    expect(coldWarJets.every((a) => a.br >= 8.7 && a.br < 10.7)).toBe(true);

    const favOnly = filterAircraftList(profiles, {
      nation: 'all',
      rank: 'all',
      favoritesOnly: true,
      favorites: favs,
      search: 'gripen',
    });
    expect(favOnly.map((a) => a.id)).toEqual(['saab_jas39c_south_africa']);
  });

  it('sanitizes lightweight user_overrides without persisting full 406-jet catalog', () => {
    const dirtyInput = {
      ...defaultUserProfile(),
      favorites: ['harrier_gr7'],
      rigPreset: '5btn_tkl' as const,
      // Simulate someone accidentally trying to attach the full catalog
      allAircraft: profiles,
      extraBulk: new Array(100).fill('heavy'),
    } as unknown as Record<string, unknown>;

    const cleaned = sanitizeUserOverrides(dirtyInput as Partial<ReturnType<typeof defaultUserProfile>>);
    expect(cleaned.favorites).toEqual(['harrier_gr7']);
    expect(cleaned.rigPreset).toBe('5btn_tkl');
    expect('allAircraft' in cleaned).toBe(false);
    expect('extraBulk' in cleaned).toBe(false);

    // applyUserAircraftOverrides preserves untouched object identities and handles custom edits/deletions
    const sameRef = applyUserAircraftOverrides(profiles, {
      deletedAircraftIds: [],
      customAircrafts: {},
      extraAircrafts: [],
    });
    expect(sameRef).toBe(profiles);

    const harrierCustom = { ...profiles.find((p) => p.id === 'harrier_gr7')!, isCustom: true };
    const patched = applyUserAircraftOverrides(profiles, {
      deletedAircraftIds: ['ef_2000_fgr4'],
      customAircrafts: { harrier_gr7: harrierCustom },
      extraAircrafts: [],
    });
    expect(patched.some((p) => p.id === 'ef_2000_fgr4')).toBe(false);
    expect(patched.find((p) => p.id === 'harrier_gr7')?.isCustom).toBe(true);
    // Untouched entries preserve reference equality
    expect(patched.find((p) => p.id === 'saab_jas39c_south_africa')).toBe(
      profiles.find((p) => p.id === 'saab_jas39c_south_africa')
    );
  });
});
