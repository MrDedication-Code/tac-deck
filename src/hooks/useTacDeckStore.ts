import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import rawAircraftJson from '../data/aircraft.json';
import weaponsDbJson from '../data/weapons_db.json';
import generatedLoadoutsJson from '../data/generated_loadouts.json';
import { resolveWeaponForRig, type RigPresetId, type SemanticSlotId } from '../constants/rigPresets';
import {
  getOverlayState,
  getTelemetryState,
  getUserProfilePath,
  isTauriRuntime,
  loadUserProfileDisk,
  registerGlobalShortcuts,
  saveUserProfileDisk,
  setClickThrough as bridgeSetClickThrough,
  setMockTelemetry as bridgeSetMockTelemetry,
  setOverlayWindowMode as bridgeSetOverlayWindowMode,
  setSavedOverlayPos as bridgeSetSavedOverlayPos,
  setTelemetryConfig as bridgeSetTelemetryConfig,
  snapOverlayCorner as bridgeSnapOverlayCorner,
  subscribeGlobalShortcutActions,
  subscribeOverlayPosMoved,
  subscribeOverlayState,
  subscribeTelemetry,
} from '../services/tauriBridge';
import type {
  AircraftProfile,
  AircraftRaw,
  EraId,
  NationId,
  OverlayCorner,
  OverlayPreset,
  OverlayWindowState,
  ShortcutBindings,
  TelemetryState,
  ToastItem,
  UserProfile,
  Weapon,
} from '../types/tacDeck';
import {
  applyUserAircraftOverrides,
  buildAircraftProfiles,
  defaultUserProfile,
  filterAircraftList,
  matchTelemetryAircraftId,
  sanitizeUserOverrides,
  type GeneratedLoadoutEntry,
} from '../utils/tacDeckData';
import { playBingoFuelAlert, playTelemetryLockChime } from '../utils/tacticalAudio';

const LOCAL_STORAGE_KEY = 'tac_deck_tauri_profile_v2';
const AUTO_SAVE_DEBOUNCE_MS = 500;
const EMPTY_WEAPONS: Weapon[] = [];

const DEFAULT_TELEMETRY: TelemetryState = {
  pollingEnabled: true,
  pollIntervalMs: 1500,
  telemetryHost: '127.0.0.1:8111',
  manualOverride: false,
  mockEnabled: false,
  mockAircraftId: null,
  mockBingo: false,
  connected: false,
  inMatch: false,
  rawType: null,
  army: null,
  speedIas: null,
  mach: null,
  altitude: null,
  fuelKg: null,
  fuelMaxKg: null,
  fuelPct: null,
  bingoFuel: false,
  lastUpdatedMs: 0,
};

export function useTacDeckStore() {
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserProfile>;
        return sanitizeUserOverrides(parsed);
      }
    } catch {
      // ignore invalid storage
    }
    return defaultUserProfile();
  });

  const [profilePath, setProfilePath] = useState<string | null>(null);
  const [selectedAircraftId, setSelectedAircraftId] = useState<string>('saab_jas39c_south_africa');
  const [loadoutIdx, setLoadoutIdx] = useState(0);
  const [weaponIdx, setWeaponIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'loadouts' | 'armory'>('loadouts');
  const [armoryCategory, setArmoryCategory] = useState<string>('All');
  const [armoryWeaponIdx, setArmoryWeaponIdx] = useState(0);

  // Hangar filter state
  const [nationFilter, setNationFilter] = useState<NationId | 'all'>('all');
  const [rankFilter, setRankFilter] = useState<number | 'all'>('all');
  const [eraFilter, setEraFilter] = useState<EraId | 'all'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'fighter' | 'strike'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Telemetry & Overlay state
  const [telemetry, setTelemetry] = useState<TelemetryState>(DEFAULT_TELEMETRY);
  const [overlayState, setOverlayState] = useState<OverlayWindowState>({
    overlayMode: false,
    overlayPreset: userProfile.overlayPreset ?? 'mini-hud',
    clickThrough: false,
    visible: true,
    overlayPos: userProfile.overlayPos ?? null,
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeq = useRef(1);
  const lastMatchedTelemetryType = useRef<string | null>(null);
  const prevInMatch = useRef<boolean>(false);
  const prevBingoFuel = useRef<boolean>(false);
  const autoEnteredOverlay = useRef<boolean>(false);
  const posSaveTimer = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const persistDirtyRef = useRef<boolean>(false);

  const pushToast = useCallback((message: string, type: ToastItem['type'] = 'cyan') => {
    const id = toastSeq.current++;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2400);
  }, []);

  // Build immutable 406-jet base catalog ONCE
  const baseAircraftProfiles = useMemo(() => {
    return buildAircraftProfiles(
      rawAircraftJson as AircraftRaw[],
      weaponsDbJson as Record<string, Weapon>,
      generatedLoadoutsJson as Record<string, GeneratedLoadoutEntry>
    );
  }, []);

  // Apply only custom/deleted/extra aircraft overrides so favorites/opacity/loadout clicks never rebuild 406 jets
  const allAircraft = useMemo(() => {
    return applyUserAircraftOverrides(baseAircraftProfiles, {
      deletedAircraftIds: userProfile.deletedAircraftIds,
      customAircrafts: userProfile.customAircrafts,
      extraAircrafts: userProfile.extraAircrafts,
    });
  }, [
    baseAircraftProfiles,
    userProfile.deletedAircraftIds,
    userProfile.customAircrafts,
    userProfile.extraAircrafts,
  ]);

  const aircraftById = useMemo(
    () => new Map(allAircraft.map((a) => [a.id, a])),
    [allAircraft]
  );

  const favoritesSet = useMemo(() => new Set(userProfile.favorites), [userProfile.favorites]);

  const filteredAircraft = useMemo(() => {
    return filterAircraftList(allAircraft, {
      nation: nationFilter,
      rank: rankFilter,
      era: eraFilter,
      role: roleFilter,
      favoritesOnly,
      favorites: favoritesSet,
      search: deferredSearchQuery,
    });
  }, [
    allAircraft,
    nationFilter,
    rankFilter,
    eraFilter,
    roleFilter,
    favoritesOnly,
    favoritesSet,
    deferredSearchQuery,
  ]);

  const currentAircraft = useMemo(() => {
    return aircraftById.get(selectedAircraftId) ?? filteredAircraft[0] ?? allAircraft[0];
  }, [aircraftById, selectedAircraftId, filteredAircraft, allAircraft]);

  const currentLoadout = useMemo(() => {
    if (!currentAircraft?.loadouts?.length) return null;
    const idx = Math.min(loadoutIdx, currentAircraft.loadouts.length - 1);
    const lo = currentAircraft.loadouts[idx];
    return {
      ...lo,
      weapons: lo.weapons.map(
        (w) =>
          resolveWeaponForRig(
            w,
            userProfile.rigPreset,
            userProfile.slotOverrides,
            currentAircraft.sensors
          ) ?? w
      ),
    };
  }, [currentAircraft, loadoutIdx, userProfile.rigPreset, userProfile.slotOverrides]);

  // Resolve armory rig diagrams ONLY when Armory view is actually active
  const filteredArmory = useMemo(() => {
    if (viewMode !== 'armory' || overlayState.overlayMode) return EMPTY_WEAPONS;
    const armory = (currentAircraft?.armory ?? []).map(
      (w) =>
        resolveWeaponForRig(
          w,
          userProfile.rigPreset,
          userProfile.slotOverrides,
          currentAircraft?.sensors
        ) ?? w
    );
    if (armoryCategory === 'All') return armory;
    return armory.filter((w) => w.category === armoryCategory);
  }, [
    viewMode,
    overlayState.overlayMode,
    currentAircraft,
    armoryCategory,
    userProfile.rigPreset,
    userProfile.slotOverrides,
  ]);

  const activeWeapon = useMemo(() => {
    if (viewMode === 'armory' && !overlayState.overlayMode) {
      if (!filteredArmory.length) return null;
      const idx = Math.min(armoryWeaponIdx, filteredArmory.length - 1);
      return filteredArmory[idx];
    }
    if (!currentLoadout?.weapons?.length) return null;
    const idx = Math.min(weaponIdx, currentLoadout.weapons.length - 1);
    return currentLoadout.weapons[idx];
  }, [
    viewMode,
    overlayState.overlayMode,
    filteredArmory,
    armoryWeaponIdx,
    currentLoadout,
    weaponIdx,
  ]);

  // Keep latest reactive state in a ref so callbacks remain identity-stable across telemetry ticks
  const liveRef = useRef({
    userProfile,
    telemetry,
    overlayState,
    allAircraft,
    aircraftById,
    currentAircraft,
    currentLoadout,
    loadoutIdx,
    viewMode,
    filteredArmoryLength: filteredArmory.length,
  });
  liveRef.current = {
    userProfile,
    telemetry,
    overlayState,
    allAircraft,
    aircraftById,
    currentAircraft,
    currentLoadout,
    loadoutIdx,
    viewMode,
    filteredArmoryLength: filteredArmory.length,
  };

  // Persist ONLY lightweight user_overrides.json (never 406-jet catalog), debounced 500ms
  const persistOverridesNow = useCallback(async (profileToSave: UserProfile) => {
    const sanitized = sanitizeUserOverrides(profileToSave);
    const json = JSON.stringify(sanitized, null, 2);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, json);
    } catch {
      // ignore storage quota errors
    }
    if (isTauriRuntime()) {
      try {
        const savedPath = await saveUserProfileDisk(json);
        if (savedPath) setProfilePath(savedPath);
      } catch (err) {
        console.error('Native disk save failed:', err);
      }
    }
  }, []);

  useEffect(() => {
    if (!persistDirtyRef.current) return;
    persistDirtyRef.current = false;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    const snapshot = userProfile;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistOverridesNow(snapshot);
    }, AUTO_SAVE_DEBOUNCE_MS);
  }, [userProfile, persistOverridesNow]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const updateUserProfile = useCallback(
    (updater: (prev: UserProfile) => UserProfile) => {
      persistDirtyRef.current = true;
      setUserProfile(updater);
    },
    []
  );

  // Sync body classes for Hangar vs HUD Overlay mode
  useEffect(() => {
    document.body.classList.toggle('overlay-mode', overlayState.overlayMode);
    document.body.classList.toggle('hangar-mode', !overlayState.overlayMode);
    document.documentElement.style.setProperty(
      '--overlay-alpha',
      String(userProfile.overlayOpacity ?? 0.88)
    );
  }, [overlayState.overlayMode, userProfile.overlayOpacity]);

  const applyOverlayMode = useCallback(
    async (overlay: boolean, preset?: OverlayPreset, silent = false) => {
      const { overlayState: curOverlay, userProfile: curProfile } = liveRef.current;
      const targetPreset = preset ?? curProfile.overlayPreset ?? 'mini-hud';
      if (isTauriRuntime()) {
        const updated = await bridgeSetOverlayWindowMode({
          overlay,
          clickThrough: overlay ? curOverlay.clickThrough : false,
          preset: targetPreset,
        });
        if (updated) {
          setOverlayState(updated);
          const pos = updated.overlayPos;
          if (
            pos &&
            (curProfile.overlayPos?.[0] !== pos[0] || curProfile.overlayPos?.[1] !== pos[1])
          ) {
            updateUserProfile((prev) => {
              if (prev.overlayPos?.[0] === pos[0] && prev.overlayPos?.[1] === pos[1]) return prev;
              return { ...prev, overlayPos: pos };
            });
          }
        }
      } else {
        setOverlayState((prev) => ({
          ...prev,
          overlayMode: overlay,
          overlayPreset: targetPreset,
          clickThrough: overlay ? prev.clickThrough : false,
        }));
      }
      if (!silent) {
        pushToast(
          overlay ? `HUD OVERLAY (${targetPreset.toUpperCase()})` : 'FULL HANGAR MODE',
          'cyan'
        );
      }
    },
    [updateUserProfile, pushToast]
  );

  // Initial load from native disk + initial telemetry/overlay state + shortcuts
  useEffect(() => {
    let mounted = true;
    (async () => {
      if (isTauriRuntime()) {
        try {
          const p = await getUserProfilePath();
          if (mounted && p) setProfilePath(p);
          const diskJson = await loadUserProfileDisk();
          if (mounted && diskJson) {
            const parsed = JSON.parse(diskJson) as Partial<UserProfile>;
            const merged = sanitizeUserOverrides(parsed);
            // Hydration must NOT mark persistDirtyRef dirty.
            setUserProfile(merged);
            if (merged.overlayPos) {
              await bridgeSetSavedOverlayPos(merged.overlayPos[0], merged.overlayPos[1]).catch(
                () => {}
              );
            }
            await registerGlobalShortcuts(merged.shortcuts).catch(() => {});
            await bridgeSetTelemetryConfig({
              pollingEnabled: true,
              manualOverride: false,
              pollIntervalMs: 1500,
              telemetryHost: merged.telemetryHost,
            }).catch(() => {});
          } else {
            await registerGlobalShortcuts(liveRef.current.userProfile.shortcuts).catch(() => {});
          }
          const tState = await getTelemetryState();
          if (mounted && tState) setTelemetry(tState);
          const oState = await getOverlayState();
          if (mounted && oState) setOverlayState(oState);
        } catch (err) {
          console.error('Tauri init error:', err);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Actions
  const selectAircraft = useCallback((id: string) => {
    const { aircraftById: byId, userProfile: curProfile } = liveRef.current;
    const target = byId.get(id);
    const rememberedIdx = curProfile.lastLoadoutByAircraft?.[id] ?? 0;
    const clampedIdx =
      target && target.loadouts.length > 0
        ? Math.min(rememberedIdx, target.loadouts.length - 1)
        : 0;
    setSelectedAircraftId(id);
    setLoadoutIdx(clampedIdx);
    setWeaponIdx(0);
    setArmoryCategory('All');
    setArmoryWeaponIdx(0);
  }, []);

  const selectLoadoutIndex = useCallback(
    (idx: number) => {
      setLoadoutIdx(idx);
      setWeaponIdx(0);
      const curAc = liveRef.current.currentAircraft;
      if (curAc) {
        updateUserProfile((prev) => {
          if (prev.lastLoadoutByAircraft?.[curAc.id] === idx) return prev;
          return {
            ...prev,
            lastLoadoutByAircraft: {
              ...(prev.lastLoadoutByAircraft ?? {}),
              [curAc.id]: idx,
            },
          };
        });
      }
    },
    [updateUserProfile]
  );

  // Telemetry auto-detection + auto-overlay spawn lifecycle + audio chimes (never triggers disk writes)
  const handleTelemetryUpdate = useCallback(
    (next: TelemetryState) => {
      setTelemetry(next);

      const {
        allAircraft: jets,
        userProfile: curProfile,
        overlayState: curOverlay,
      } = liveRef.current;

      if (next.inMatch && next.rawType && !next.manualOverride) {
        const matched = matchTelemetryAircraftId(next.rawType, jets);
        if (matched && matched.id !== lastMatchedTelemetryType.current) {
          lastMatchedTelemetryType.current = matched.id;
          const rememberedIdx = curProfile.lastLoadoutByAircraft?.[matched.id] ?? 0;
          const clampedIdx =
            matched.loadouts.length > 0
              ? Math.min(rememberedIdx, matched.loadouts.length - 1)
              : 0;
          setSelectedAircraftId(matched.id);
          setLoadoutIdx(clampedIdx);
          setWeaponIdx(0);
          setArmoryCategory('All');
          setArmoryWeaponIdx(0);
          pushToast(`TELEMETRY LOCK // ${matched.name}`, 'cyan');
          if (curProfile.audioCuesEnabled) {
            playTelemetryLockChime();
          }
        }
      } else if (!next.inMatch) {
        lastMatchedTelemetryType.current = null;
      }

      if (!prevBingoFuel.current && next.bingoFuel && curProfile.audioCuesEnabled) {
        playBingoFuelAlert();
      }
      prevBingoFuel.current = next.bingoFuel;

      // Auto-switch to Overlay on spawn, and return to Hangar on match end
      if (curProfile.autoOverlayOnSpawn && !next.manualOverride) {
        if (!prevInMatch.current && next.inMatch && !curOverlay.overlayMode) {
          autoEnteredOverlay.current = true;
          void applyOverlayMode(true, curProfile.overlayPreset, true);
        } else if (prevInMatch.current && !next.inMatch && autoEnteredOverlay.current) {
          autoEnteredOverlay.current = false;
          if (curOverlay.overlayMode) {
            void applyOverlayMode(false, curProfile.overlayPreset, true);
          }
        }
      }
      prevInMatch.current = next.inMatch;
    },
    [applyOverlayMode, pushToast]
  );

  const toggleOverlayMode = useCallback(async () => {
    autoEnteredOverlay.current = false;
    await applyOverlayMode(!liveRef.current.overlayState.overlayMode);
  }, [applyOverlayMode]);

  const changeOverlayPreset = useCallback(
    async (preset: OverlayPreset) => {
      updateUserProfile((prev) => ({ ...prev, overlayPreset: preset }));
      if (liveRef.current.overlayState.overlayMode) {
        await applyOverlayMode(true, preset, false);
      } else {
        setOverlayState((prev) => ({ ...prev, overlayPreset: preset }));
      }
    },
    [updateUserProfile, applyOverlayMode]
  );

  const snapOverlay = useCallback(
    async (corner: OverlayCorner) => {
      if (isTauriRuntime()) {
        const updated = await bridgeSnapOverlayCorner(corner);
        if (updated) {
          setOverlayState(updated);
          const pos = updated.overlayPos;
          if (pos) {
            updateUserProfile((prev) => {
              if (prev.overlayPos?.[0] === pos[0] && prev.overlayPos?.[1] === pos[1]) return prev;
              return { ...prev, overlayPos: pos };
            });
          }
        }
      }
      pushToast(`HUD SNAPPED // ${corner.toUpperCase()}`, 'cyan');
    },
    [updateUserProfile, pushToast]
  );

  const toggleClickThrough = useCallback(async () => {
    const next = !liveRef.current.overlayState.clickThrough;
    if (isTauriRuntime()) {
      const updated = await bridgeSetClickThrough(next);
      if (updated) setOverlayState(updated);
    } else {
      setOverlayState((prev) => ({ ...prev, clickThrough: next }));
    }
    pushToast(next ? 'CLICK-THROUGH LOCKED (Ctrl+Shift+C to unlock)' : 'HUD INTERACTIVE', 'amber');
  }, [pushToast]);

  const toggleManualOverride = useCallback(async () => {
    const { telemetry: curTel, userProfile: curProfile } = liveRef.current;
    const nextManual = !curTel.manualOverride;
    if (isTauriRuntime()) {
      const updated = await bridgeSetTelemetryConfig({
        pollingEnabled: curTel.pollingEnabled,
        manualOverride: nextManual,
        pollIntervalMs: curTel.pollIntervalMs,
        telemetryHost: curProfile.telemetryHost,
      });
      if (updated) setTelemetry(updated);
    } else {
      setTelemetry((prev) => ({ ...prev, manualOverride: nextManual }));
    }
    pushToast(
      nextManual ? 'MANUAL OVERRIDE LOCKED (Hangar Browse)' : 'AUTO-DETECT ARMED (8111)',
      nextManual ? 'amber' : 'cyan'
    );
  }, [pushToast]);

  const setMockSpawn = useCallback(
    async (mockEnabled: boolean, mockAircraftId: string | null, mockBingo?: boolean) => {
      const curTel = liveRef.current.telemetry;
      const nextBingo = mockBingo ?? curTel.mockBingo;
      if (isTauriRuntime()) {
        // Rust emits `telemetry-update`, which calls handleTelemetryUpdate once.
        await bridgeSetMockTelemetry({
          mockEnabled,
          mockAircraftId,
          mockBingo: nextBingo,
        });
      } else {
        const hasMockAc = mockEnabled && Boolean(mockAircraftId);
        const pct = nextBingo ? 14 : 78;
        const synthetic: TelemetryState = {
          ...curTel,
          mockEnabled,
          mockAircraftId,
          mockBingo: nextBingo,
          connected: mockEnabled,
          inMatch: hasMockAc,
          rawType: hasMockAc ? mockAircraftId : null,
          army: hasMockAc ? 'air' : null,
          mach: hasMockAc ? 0.94 : null,
          speedIas: hasMockAc ? 985 : null,
          altitude: hasMockAc ? 4250 : null,
          fuelKg: hasMockAc ? 3000 * (pct / 100) : null,
          fuelMaxKg: hasMockAc ? 3000 : null,
          fuelPct: hasMockAc ? pct : null,
          bingoFuel: hasMockAc && nextBingo,
          lastUpdatedMs: Date.now(),
        };
        handleTelemetryUpdate(synthetic);
      }
    },
    [handleTelemetryUpdate]
  );

  // Register Tauri event listeners ONCE on mount with cancellation guard
  const latestListenersRef = useRef({
    handleTelemetryUpdate,
    toggleOverlayMode,
    selectLoadoutIndex,
    updateUserProfile,
  });
  latestListenersRef.current = {
    handleTelemetryUpdate,
    toggleOverlayMode,
    selectLoadoutIndex,
    updateUserProfile,
  };

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    const register = (promise: Promise<() => void>) => {
      promise.then((unsub) => {
        if (cancelled) unsub();
        else unsubs.push(unsub);
      });
    };

    register(subscribeTelemetry((t) => latestListenersRef.current.handleTelemetryUpdate(t)));
    register(subscribeOverlayState((o) => setOverlayState(o)));
    register(
      subscribeOverlayPosMoved((pos) => {
        if (posSaveTimer.current !== null) window.clearTimeout(posSaveTimer.current);
        posSaveTimer.current = window.setTimeout(() => {
          latestListenersRef.current.updateUserProfile((prev) => {
            if (prev.overlayPos?.[0] === pos.x && prev.overlayPos?.[1] === pos.y) return prev;
            return { ...prev, overlayPos: [pos.x, pos.y] };
          });
        }, 400);
      })
    );
    register(
      subscribeGlobalShortcutActions((action) => {
        const s = liveRef.current;
        const l = latestListenersRef.current;
        if (action.startsWith('loadout-')) {
          const idx = parseInt(action.replace('loadout-', ''), 10) - 1;
          if (s.currentAircraft && idx >= 0 && idx < s.currentAircraft.loadouts.length) {
            if (!s.overlayState.overlayMode) setViewMode('loadouts');
            l.selectLoadoutIndex(idx);
          }
        } else if (action === 'weapon-prev' || action === 'weapon-next') {
          const dir = action === 'weapon-next' ? 1 : -1;
          if (
            (s.viewMode === 'loadouts' || s.overlayState.overlayMode) &&
            s.currentLoadout &&
            s.currentLoadout.weapons.length > 1
          ) {
            const len = s.currentLoadout.weapons.length;
            setWeaponIdx((i) => (i + dir + len) % len);
          } else if (s.viewMode === 'armory' && !s.overlayState.overlayMode && s.filteredArmoryLength > 1) {
            const len = s.filteredArmoryLength;
            setArmoryWeaponIdx((i) => (i + dir + len) % len);
          }
        } else if (action === 'toggle-overlay') {
          void l.toggleOverlayMode();
        }
      })
    );

    return () => {
      cancelled = true;
      if (posSaveTimer.current !== null) window.clearTimeout(posSaveTimer.current);
      for (const u of unsubs) u();
    };
  }, []);

  const toggleFavorite = useCallback(
    (id: string) => {
      updateUserProfile((prev) => {
        const exists = prev.favorites.includes(id);
        return {
          ...prev,
          favorites: exists ? prev.favorites.filter((x) => x !== id) : [...prev.favorites, id],
        };
      });
    },
    [updateUserProfile]
  );

  const saveCustomAircraft = useCallback(
    (profile: AircraftProfile) => {
      updateUserProfile((prev) => {
        const isBase = baseAircraftProfiles.some((a) => a.id === profile.id);
        if (isBase) {
          return {
            ...prev,
            customAircrafts: { ...prev.customAircrafts, [profile.id]: profile },
          };
        }
        const existsExtra = prev.extraAircrafts.some((a) => a.id === profile.id);
        return {
          ...prev,
          extraAircrafts: existsExtra
            ? prev.extraAircrafts.map((a) => (a.id === profile.id ? profile : a))
            : [...prev.extraAircrafts, profile],
        };
      });
    },
    [baseAircraftProfiles, updateUserProfile]
  );

  const addWeaponToActiveLoadout = useCallback(
    (weapon: Weapon) => {
      const { currentAircraft: curAc, loadoutIdx: targetIdx } = liveRef.current;
      if (!curAc || !curAc.loadouts.length) return;
      const targetLoIdx = Math.min(targetIdx, curAc.loadouts.length - 1);
      const copy: AircraftProfile = JSON.parse(JSON.stringify(curAc));
      const lo = copy.loadouts[targetLoIdx];
      if (lo.weapons.some((w) => w.id === weapon.id)) {
        pushToast(`${weapon.name} already in Card 0${targetLoIdx + 1}`, 'amber');
        return;
      }
      lo.weapons.push(JSON.parse(JSON.stringify(weapon)));
      if (!lo.pylons.includes(weapon.name)) {
        lo.pylons.push(weapon.name);
      }
      copy.isCustom = true;
      saveCustomAircraft(copy);
      pushToast(`Added ${weapon.name} to Card 0${targetLoIdx + 1}`, 'cyan');
    },
    [saveCustomAircraft, pushToast]
  );

  const deleteAircraftProfile = useCallback(
    (id: string) => {
      updateUserProfile((prev) => ({
        ...prev,
        deletedAircraftIds: prev.deletedAircraftIds.includes(id)
          ? prev.deletedAircraftIds
          : [...prev.deletedAircraftIds, id],
        extraAircrafts: prev.extraAircrafts.filter((a) => a.id !== id),
      }));
    },
    [updateUserProfile]
  );

  const updateShortcuts = useCallback(
    async (bindings: ShortcutBindings) => {
      if (isTauriRuntime()) {
        await registerGlobalShortcuts(bindings);
      }
      updateUserProfile((prev) => ({ ...prev, shortcuts: bindings }));
      pushToast('Global shortcuts updated', 'cyan');
    },
    [updateUserProfile, pushToast]
  );

  const updateRigAndTelemetrySettings = useCallback(
    async (patch: {
      rigPreset: RigPresetId;
      slotOverrides: Partial<Record<SemanticSlotId, string>>;
      telemetryHost: string;
      autoOverlayOnSpawn: boolean;
      showFlightStrip: boolean;
      audioCuesEnabled: boolean;
    }) => {
      updateUserProfile((prev) => ({
        ...prev,
        ...patch,
      }));
      const curTel = liveRef.current.telemetry;
      if (isTauriRuntime()) {
        const updated = await bridgeSetTelemetryConfig({
          pollingEnabled: curTel.pollingEnabled,
          manualOverride: curTel.manualOverride,
          pollIntervalMs: curTel.pollIntervalMs,
          telemetryHost: patch.telemetryHost,
        });
        if (updated) setTelemetry(updated);
      } else {
        setTelemetry((prev) => ({ ...prev, telemetryHost: patch.telemetryHost }));
      }
      pushToast('Rig & Telemetry settings saved', 'cyan');
    },
    [updateUserProfile, pushToast]
  );

  const selectQuickRigPreset = useCallback(
    (rigPreset: RigPresetId) => {
      updateUserProfile((prev) => ({
        ...prev,
        rigPreset,
        slotOverrides: {},
        onboardingDismissed: true,
      }));
      pushToast('Hardware Rig preset applied', 'cyan');
    },
    [updateUserProfile, pushToast]
  );

  const dismissOnboarding = useCallback(() => {
    updateUserProfile((prev) => ({ ...prev, onboardingDismissed: true }));
  }, [updateUserProfile]);

  const setOverlayOpacity = useCallback(
    (opacity: number) => {
      updateUserProfile((prev) => ({
        ...prev,
        overlayOpacity: Math.min(0.98, Math.max(0.45, opacity)),
      }));
    },
    [updateUserProfile]
  );

  const toggleFavoritesOnly = useCallback(() => {
    setFavoritesOnly((v) => !v);
  }, []);

  const importProfileJson = useCallback(
    (rawJson: string) => {
      const parsed = JSON.parse(rawJson) as Partial<UserProfile>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid profile JSON');
      }
      const next = sanitizeUserOverrides(parsed);
      setUserProfile(next);
      persistDirtyRef.current = false;
      void persistOverridesNow(next);
      if (isTauriRuntime()) {
        void registerGlobalShortcuts(next.shortcuts).catch(() => {});
      }
      pushToast('Overrides JSON imported & saved to disk', 'cyan');
    },
    [persistOverridesNow, pushToast]
  );

  const resetProfileToDefaults = useCallback(() => {
    const fresh = defaultUserProfile();
    setUserProfile(fresh);
    persistDirtyRef.current = false;
    void persistOverridesNow(fresh);
    if (isTauriRuntime()) {
      void registerGlobalShortcuts(fresh.shortcuts).catch(() => {});
    }
    pushToast('Reset overrides to TAC-DECK defaults', 'amber');
  }, [persistOverridesNow, pushToast]);

  return {
    allAircraft,
    filteredAircraft,
    currentAircraft,
    currentLoadout,
    filteredArmory,
    activeWeapon,
    userProfile,
    favoritesSet,
    profilePath,
    telemetry,
    overlayState,
    toasts,
    loadoutIdx,
    setLoadoutIdx: selectLoadoutIndex,
    weaponIdx,
    setWeaponIdx,
    viewMode,
    setViewMode,
    armoryCategory,
    setArmoryCategory,
    armoryWeaponIdx,
    setArmoryWeaponIdx,
    nationFilter,
    setNationFilter,
    rankFilter,
    setRankFilter,
    eraFilter,
    setEraFilter,
    roleFilter,
    setRoleFilter,
    favoritesOnly,
    setFavoritesOnly,
    toggleFavoritesOnly,
    searchQuery,
    setSearchQuery,
    selectAircraft,
    toggleOverlayMode,
    changeOverlayPreset,
    snapOverlay,
    toggleClickThrough,
    toggleManualOverride,
    setMockSpawn,
    toggleFavorite,
    saveCustomAircraft,
    addWeaponToActiveLoadout,
    deleteAircraftProfile,
    updateShortcuts,
    updateRigAndTelemetrySettings,
    selectQuickRigPreset,
    dismissOnboarding,
    setOverlayOpacity,
    importProfileJson,
    resetProfileToDefaults,
    pushToast,
  };
}
