import { useEffect, useState } from 'react';
import { TopCommandBar } from './components/TopCommandBar';
import { HangarBrowserBar } from './components/HangarBrowserBar';
import { FirstLaunchBanner } from './components/FirstLaunchBanner';
import { ArmoryPanel, LoadoutNavAndHeader } from './components/LoadoutAndArmory';
import { renderStepTokens, WeaponProcedureCard } from './components/WeaponProcedureCard';
import { HardwareVisualizer } from './components/HardwareVisualizer';
import { TemplateEditorModal } from './components/TemplateEditorModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { JsonPersistenceModal } from './components/JsonPersistenceModal';
import { RigAndControlsModal } from './components/RigAndControlsModal';
import { useTacDeckStore } from './hooks/useTacDeckStore';
import { getKeyToken } from './constants/rigPresets';
import { getEffectiveWeaponBinds } from './utils/tacDeckData';

export function App() {
  const store = useTacDeckStore();
  const [editorOpen, setEditorOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [rigOpen, setRigOpen] = useState(false);

  const [hoveredStepKeys, setHoveredStepKeys] = useState<string[] | null>(null);
  const [hoveredKeyId, setHoveredKeyId] = useState<string | null>(null);

  const modalOpen = editorOpen || shortcutsOpen || jsonOpen || rigOpen;

  // In-window keyboard flicking hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName ?? '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || modalOpen) return;

      const list = store.userProfile.favorites.length
        ? store.allAircraft.filter((a) => store.favoritesSet.has(a.id))
        : store.filteredAircraft.length
          ? store.filteredAircraft
          : store.allAircraft;
      const ac = store.currentAircraft;
      const lo = store.currentLoadout;

      if (e.key === '[' || e.key === ']') {
        if (!list.length || !ac) return;
        const dir = e.key === ']' ? 1 : -1;
        const curIdx = Math.max(0, list.findIndex((a) => a.id === ac.id));
        const nextAc = list[(curIdx + dir + list.length) % list.length];
        store.selectAircraft(nextAc.id);
      } else if (e.key.toLowerCase() === 'a' && !e.ctrlKey && !e.metaKey) {
        store.setViewMode((m) => (m === 'loadouts' ? 'armory' : 'loadouts'));
      } else if (e.key.toLowerCase() === 'o' && !e.ctrlKey && !e.metaKey) {
        void store.toggleOverlayMode();
      } else if (
        (store.viewMode === 'loadouts' || store.overlayState.overlayMode) &&
        e.key >= '1' &&
        e.key <= '9'
      ) {
        const idx = parseInt(e.key, 10) - 1;
        if (ac && idx < ac.loadouts.length) {
          store.setLoadoutIdx(idx);
        }
      } else if (
        (store.viewMode === 'loadouts' || store.overlayState.overlayMode) &&
        (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
      ) {
        if (!ac?.loadouts.length) return;
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        store.setLoadoutIdx((store.loadoutIdx + dir + ac.loadouts.length) % ac.loadouts.length);
      } else if (
        ['q', 'e', 'arrowup', 'arrowdown'].includes(e.key.toLowerCase()) &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        const dir = e.key.toLowerCase() === 'e' || e.key === 'ArrowDown' ? 1 : -1;
        if (
          (store.viewMode === 'loadouts' || store.overlayState.overlayMode) &&
          lo &&
          lo.weapons.length > 1
        ) {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
          store.setWeaponIdx((i) => (i + dir + lo.weapons.length) % lo.weapons.length);
        } else if (
          store.viewMode === 'armory' &&
          !store.overlayState.overlayMode &&
          store.filteredArmory.length > 1
        ) {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
          store.setArmoryWeaponIdx(
            (i) => (i + dir + store.filteredArmory.length) % store.filteredArmory.length
          );
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, store]);

  const ac = store.currentAircraft;
  if (!ac) return null;

  const overlayMode = store.overlayState.overlayMode;
  const overlayPreset =
    store.overlayState.overlayPreset ?? store.userProfile.overlayPreset ?? 'mini-hud';
  const isSlimOverlay = overlayMode && overlayPreset === 'slim-strip';
  const isMiniOverlay = overlayMode && overlayPreset === 'mini-hud';

  const slimBinds = getEffectiveWeaponBinds(
    store.activeWeapon?.binds,
    ac.hasRadar !== false && ac.sensors?.hasRadar !== false
  );

  return (
    <div
      className={
        overlayMode ? 'h-screen overflow-hidden flex flex-col' : 'min-h-screen flex flex-col'
      }
    >
      {/* Toast Notifications */}
      <div className="fixed bottom-10 right-3 z-50 flex flex-col gap-1.5 pointer-events-none">
        {store.toasts.map((t) => {
          const styles = {
            cyan: 'border-cyanHud text-cyanHud bg-slatebg/95',
            amber: 'border-amberHud text-amberHud bg-slatebg/95',
            crimson: 'border-crimsonHud text-crimsonHud bg-slatebg/95',
          };
          return (
            <div
              key={t.id}
              className={`pointer-events-auto px-3 py-1.5 rounded-lg border text-xs font-mono shadow-lg ${styles[t.type]}`}
            >
              {t.message}
            </div>
          );
        })}
      </div>

      {/* Top Command Bar (Full Hangar or Micro Overlay Header) */}
      <TopCommandBar
        overlayMode={overlayMode}
        overlayPreset={overlayPreset}
        onChangeOverlayPreset={(p) => void store.changeOverlayPreset(p)}
        onSnapCorner={(c) => void store.snapOverlay(c)}
        clickThrough={store.overlayState.clickThrough}
        viewMode={store.viewMode}
        onChangeViewMode={store.setViewMode}
        onToggleOverlay={() => void store.toggleOverlayMode()}
        onToggleClickThrough={() => void store.toggleClickThrough()}
        onOpenRigSettings={() => setRigOpen(true)}
        onOpenEditor={() => setEditorOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenJson={() => setJsonOpen(true)}
        telemetry={store.telemetry}
        showFlightStrip={store.userProfile.showFlightStrip}
        onToggleManualOverride={() => void store.toggleManualOverride()}
        allAircraft={store.allAircraft}
        favoritesSet={store.favoritesSet}
        currentAircraft={ac}
        onSetMockSpawn={(enabled, id, bingo) => void store.setMockSpawn(enabled, id, bingo)}
        loadoutIdx={store.loadoutIdx}
        onSelectLoadout={(idx) => {
          if (!overlayMode) store.setViewMode('loadouts');
          store.setLoadoutIdx(idx);
        }}
        weaponIdx={store.weaponIdx}
        onCycleWeapon={(dir) => {
          const len = store.currentLoadout?.weapons.length ?? 0;
          if (len > 1) store.setWeaponIdx((i) => (i + dir + len) % len);
        }}
        overlayOpacity={store.userProfile.overlayOpacity ?? 0.88}
        onChangeOverlayOpacity={store.setOverlayOpacity}
      />

      {/* Main Workspace */}
      {isSlimOverlay ? (
        <main className="p-2 space-y-1.5 flex-1 overflow-hidden">
          {store.currentLoadout && (
            <div className="hud-panel rounded-lg px-2.5 py-1 flex items-center justify-between gap-2">
              <div className="text-[11px] font-display font-bold text-white truncate">
                {store.currentLoadout.title}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {store.currentLoadout.weapons.map((w, i) => (
                  <button
                    key={`${w.id}-${i}`}
                    onClick={() => store.setWeaponIdx(i)}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-mono ${
                      i === store.weaponIdx
                        ? 'hud-glow-amber font-bold'
                        : 'bg-slatebg border-borderhud text-slate-400'
                    }`}
                  >
                    {w.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {store.activeWeapon && (
            <div className="hud-panel rounded-lg p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-display font-bold text-cyanHud truncate">
                  {store.activeWeapon.name}
                </span>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                  {store.activeWeapon.envelope}
                </span>
              </div>
              <div className="space-y-1">
                {store.activeWeapon.steps.slice(0, 3).map((step, i) => (
                  <div key={i} className="text-[11px] text-slate-200 leading-tight flex gap-1.5">
                    <span className="text-cyanHud font-mono font-bold">{i + 1}.</span>
                    <span>{renderStepTokens(step)}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 pt-1 border-t border-borderhud/60">
                {slimBinds.slice(0, 6).map((b, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slatebg border border-borderhud text-[9px] font-mono text-slate-200"
                  >
                    <span>{b.label}</span>
                    <kbd className="text-cyanHud font-bold">[{getKeyToken(b.keyId)}]</kbd>
                  </span>
                ))}
              </div>
            </div>
          )}
        </main>
      ) : (
        <main
          className={`max-w-[1640px] w-full mx-auto flex-1 ${
            isMiniOverlay
              ? 'px-2.5 py-1.5 space-y-1.5 overflow-hidden'
              : 'px-3 sm:px-5 py-3 space-y-3.5'
          }`}
        >
          {/* First-Launch Quick Rig Picker (Hangar Mode Only) */}
          {!overlayMode && !store.userProfile.onboardingDismissed && (
            <FirstLaunchBanner
              currentRig={store.userProfile.rigPreset}
              telemetryConnected={store.telemetry.connected}
              onSelectRig={store.selectQuickRigPreset}
              onDismiss={store.dismissOnboarding}
            />
          )}

          {/* Hangar Nation / Rank / Era / Favorites Bar + Collapsible Drawer */}
          {!overlayMode && (
            <HangarBrowserBar
              allAircraft={store.allAircraft}
              filteredAircraft={store.filteredAircraft}
              currentAircraft={ac}
              onSelectAircraft={store.selectAircraft}
              nationFilter={store.nationFilter}
              onChangeNation={store.setNationFilter}
              rankFilter={store.rankFilter}
              onChangeRank={store.setRankFilter}
              eraFilter={store.eraFilter}
              onChangeEra={store.setEraFilter}
              roleFilter={store.roleFilter}
              onChangeRole={store.setRoleFilter}
              favoritesOnly={store.favoritesOnly}
              onToggleFavoritesOnly={() => store.setFavoritesOnly((v) => !v)}
              favoritesSet={store.favoritesSet}
              onToggleFavorite={store.toggleFavorite}
              searchQuery={store.searchQuery}
              onChangeSearch={store.setSearchQuery}
            />
          )}

          {/* Mini-HUD 1-Line Compact Weapon Strip vs Full Hangar Loadout/Armory Header */}
          {isMiniOverlay ? (
            store.currentLoadout && (
              <div className="hud-panel rounded-lg px-2.5 py-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyanHud/15 border border-cyanHud/40 text-cyanHud shrink-0">
                    0{store.loadoutIdx + 1}
                  </span>
                  <span className="font-display font-bold text-xs text-white uppercase truncate">
                    {store.currentLoadout.title.replace(/^\d+\.\s*/, '')}
                  </span>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto">
                  {store.currentLoadout.weapons.map((w, i) => (
                    <button
                      key={`${w.id}-${i}`}
                      onClick={() => store.setWeaponIdx(i)}
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono whitespace-nowrap transition ${
                        i === store.weaponIdx
                          ? 'hud-glow-amber font-bold'
                          : 'bg-slatebg border-borderhud text-slate-400 hover:text-white'
                      }`}
                    >
                      {w.name}
                    </button>
                  ))}
                </div>
              </div>
            )
          ) : store.viewMode === 'loadouts' ? (
            <LoadoutNavAndHeader
              overlayMode={false}
              aircraft={ac}
              loadouts={ac.loadouts}
              loadoutIdx={store.loadoutIdx}
              onSelectLoadout={store.setLoadoutIdx}
              currentLoadout={store.currentLoadout}
              weaponIdx={store.weaponIdx}
              onSelectWeapon={store.setWeaponIdx}
            />
          ) : (
            <ArmoryPanel
              aircraft={ac}
              armoryCategory={store.armoryCategory}
              onSelectCategory={(cat) => {
                store.setArmoryCategory(cat);
                store.setArmoryWeaponIdx(0);
              }}
              filteredArmory={store.filteredArmory}
              armoryWeaponIdx={store.armoryWeaponIdx}
              onSelectWeapon={store.setArmoryWeaponIdx}
              activeLoadoutIdx={store.loadoutIdx}
              onAddToActiveLoadout={store.addWeaponToActiveLoadout}
            />
          )}

          {/* Core 2-Column Tactical Grid (Always 12-col side-by-side in Mini Overlay) */}
          <div
            className={`grid items-start ${
              isMiniOverlay ? 'grid-cols-12 gap-2' : 'grid-cols-1 xl:grid-cols-12 gap-4'
            }`}
          >
            <WeaponProcedureCard
              weapon={store.activeWeapon}
              overlayMode={overlayMode}
              overlayPreset={overlayPreset}
              rigPreset={store.userProfile.rigPreset}
              slotOverrides={store.userProfile.slotOverrides}
              hoveredKeyId={hoveredKeyId}
              onHoverStepKeys={setHoveredStepKeys}
            />
            <HardwareVisualizer
              aircraft={ac}
              weapon={store.activeWeapon}
              overlayMode={overlayMode}
              overlayPreset={overlayPreset}
              rigPreset={store.userProfile.rigPreset}
              hoveredStepKeys={hoveredStepKeys}
              onHoverKeyId={setHoveredKeyId}
            />
          </div>
        </main>
      )}

      {/* Bottom Hotkey Bar (Hangar Mode Only) */}
      {!overlayMode && (
        <footer className="fixed bottom-0 inset-x-0 z-20 border-t border-borderhud bg-slatebg/95 backdrop-blur-md px-4 py-1.5">
          <div className="max-w-[1640px] mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
            <div className="flex items-center gap-3 sm:gap-5 flex-wrap">
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-panel border border-borderhud text-cyanHud">
                  [
                </kbd>
                /
                <kbd className="px-1.5 py-0.5 rounded bg-panel border border-borderhud text-cyanHud">
                  ]
                </kbd>{' '}
                Pinned Favs
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-panel border border-borderhud text-cyanHud">
                  1-4
                </kbd>{' '}
                / Ctrl+Shift+1-4 Loadouts
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-panel border border-borderhud text-amberHud">
                  Q
                </kbd>
                /
                <kbd className="px-1.5 py-0.5 rounded bg-panel border border-borderhud text-amberHud">
                  E
                </kbd>{' '}
                Weapons
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-panel border border-borderhud text-slate-200">
                  A
                </kbd>{' '}
                Armory
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-panel border border-borderhud text-slate-200">
                  Ctrl+Shift+K
                </kbd>{' '}
                Show/Hide
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-panel border border-borderhud text-slate-200">
                  Ctrl+Shift+O
                </kbd>{' '}
                HUD Overlay
              </span>
            </div>
            <div className="hidden sm:block text-slate-500">
              {store.profilePath ? 'LOCAL DISK JSON AUTO-SAVE' : 'LOCALSTORAGE AUTO-SAVE ACTIVE'}
            </div>
          </div>
        </footer>
      )}

      {/* Modals */}
      <RigAndControlsModal
        open={rigOpen}
        onClose={() => setRigOpen(false)}
        rigPreset={store.userProfile.rigPreset}
        slotOverrides={store.userProfile.slotOverrides}
        telemetryHost={store.userProfile.telemetryHost}
        autoOverlayOnSpawn={store.userProfile.autoOverlayOnSpawn}
        showFlightStrip={store.userProfile.showFlightStrip}
        audioCuesEnabled={store.userProfile.audioCuesEnabled}
        onSave={store.updateRigAndTelemetrySettings}
        onNotify={store.pushToast}
      />

      <TemplateEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        allAircraft={store.allAircraft}
        initialAircraftId={ac.id}
        onSaveAircraft={store.saveCustomAircraft}
        onDeleteAircraft={store.deleteAircraftProfile}
        onNotify={store.pushToast}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        shortcuts={store.userProfile.shortcuts}
        onSaveShortcuts={store.updateShortcuts}
      />

      <JsonPersistenceModal
        open={jsonOpen}
        onClose={() => setJsonOpen(false)}
        userProfile={store.userProfile}
        profilePath={store.profilePath}
        onImportJson={store.importProfileJson}
        onResetDefaults={store.resetProfileToDefaults}
        onNotify={store.pushToast}
      />
    </div>
  );
}

export default App;
