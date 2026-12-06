import React, { useMemo, useState } from 'react';
import type {
  AircraftProfile,
  OverlayCorner,
  OverlayPreset,
  TelemetryState,
} from '../types/tacDeck';

interface TopCommandBarProps {
  overlayMode: boolean;
  overlayPreset: OverlayPreset;
  onChangeOverlayPreset: (preset: OverlayPreset) => void;
  onSnapCorner: (corner: OverlayCorner) => void;
  clickThrough: boolean;
  viewMode: 'loadouts' | 'armory';
  onChangeViewMode: (mode: 'loadouts' | 'armory') => void;
  onToggleOverlay: () => void;
  onToggleClickThrough: () => void;
  onOpenRigSettings: () => void;
  onOpenEditor: () => void;
  onOpenShortcuts: () => void;
  onOpenJson: () => void;
  telemetry: TelemetryState;
  showFlightStrip: boolean;
  onToggleManualOverride: () => void;
  allAircraft: AircraftProfile[];
  favoritesSet: Set<string>;
  currentAircraft: AircraftProfile | undefined;
  onSetMockSpawn: (enabled: boolean, aircraftId: string | null, mockBingo?: boolean) => void;
  loadoutIdx: number;
  onSelectLoadout: (idx: number) => void;
  weaponIdx: number;
  onCycleWeapon: (dir: -1 | 1) => void;
  overlayOpacity: number;
  onChangeOverlayOpacity: (val: number) => void;
}

const FlightStripPill: React.FC<{ telemetry: TelemetryState }> = ({ telemetry }) => {
  if (!telemetry.inMatch) return null;
  const ias = telemetry.speedIas !== null ? `${Math.round(telemetry.speedIas)}` : null;
  const mach = telemetry.mach !== null ? `M${telemetry.mach.toFixed(2)}` : null;
  const alt = telemetry.altitude !== null ? `${Math.round(telemetry.altitude)}m` : null;
  const fuel = telemetry.fuelPct !== null ? `${Math.round(telemetry.fuelPct)}%` : null;

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono ${
        telemetry.bingoFuel
          ? 'bg-crimsonHud/20 border-crimsonHud text-crimsonHud animate-pulse font-bold'
          : 'bg-cyanHud/10 border-cyanHud/40 text-cyanHud'
      }`}
    >
      {ias && <span>IAS {ias}</span>}
      {mach && <span>{mach}</span>}
      {alt && <span>{alt}</span>}
      {fuel && (
        <span>
          {telemetry.bingoFuel ? '⚠ BINGO ' : 'FUEL '}
          {fuel}
        </span>
      )}
    </div>
  );
};

export const TopCommandBar: React.FC<TopCommandBarProps> = React.memo(({
  overlayMode,
  overlayPreset,
  onChangeOverlayPreset,
  onSnapCorner,
  clickThrough,
  viewMode,
  onChangeViewMode,
  onToggleOverlay,
  onToggleClickThrough,
  onOpenRigSettings,
  onOpenEditor,
  onOpenShortcuts,
  onOpenJson,
  telemetry,
  showFlightStrip,
  onToggleManualOverride,
  allAircraft,
  favoritesSet,
  currentAircraft,
  onSetMockSpawn,
  loadoutIdx,
  onSelectLoadout,
  weaponIdx,
  onCycleWeapon,
  overlayOpacity,
  onChangeOverlayOpacity,
}) => {
  const [mockOpen, setMockOpen] = useState(false);
  const [mockSearch, setMockSearch] = useState('');

  const mockCandidates = useMemo(() => {
    if (!mockOpen) return [];
    const q = mockSearch.trim().toLowerCase();
    const list = q
      ? allAircraft.filter((a) =>
          `${a.name} ${a.id} ${a.nationCode} ${a.br}`.toLowerCase().includes(q)
        )
      : allAircraft;
    const favs = list.filter((a) => favoritesSet.has(a.id));
    const rest = list.filter((a) => !favoritesSet.has(a.id));
    return [...favs, ...rest].slice(0, 40);
  }, [mockOpen, allAircraft, favoritesSet, mockSearch]);

  if (overlayMode) {
    const loadouts = currentAircraft?.loadouts ?? [];
    const activeWeapons = loadouts[loadoutIdx]?.weapons ?? [];
    const isSlim = overlayPreset === 'slim-strip';

    return (
      <header
        data-tauri-drag-region
        className="sticky top-0 z-30 border-b border-cyanHud/40 bg-slatebg/90 backdrop-blur-md px-2.5 py-1 select-none"
      >
        <div
          data-tauri-drag-region
          className="flex items-center justify-between gap-1.5 flex-wrap"
        >
          {/* Left: Drag Handle + Active Jet + Flight Strip */}
          <div data-tauri-drag-region className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                telemetry.inMatch
                  ? 'bg-cyanHud shadow-[0_0_8px_#00e5ff]'
                  : 'bg-amberHud shadow-[0_0_6px_#ffb300]'
              }`}
            />
            <span
              data-tauri-drag-region
              className="font-display font-bold text-xs text-white tracking-wider truncate max-w-[165px]"
              title={currentAircraft?.name}
            >
              {currentAircraft?.name ?? 'TAC-DECK'}
            </span>
            {showFlightStrip && <FlightStripPill telemetry={telemetry} />}
          </div>

          {/* Center: Loadout L1-L4 + Weapon Q/E */}
          <div className="flex items-center gap-1">
            {loadouts.map((lo, idx) => (
              <button
                key={lo.id}
                onClick={() => onSelectLoadout(idx)}
                title={lo.title}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono border transition ${
                  idx === loadoutIdx
                    ? 'hud-glow-cyan font-bold'
                    : 'bg-panel/80 border-borderhud text-slate-400 hover:text-white'
                }`}
              >
                L{idx + 1}
              </button>
            ))}
            {activeWeapons.length > 1 && (
              <div className="flex items-center gap-0.5 ml-0.5 pl-1 border-l border-borderhud">
                <button
                  onClick={() => onCycleWeapon(-1)}
                  className="px-1 py-0.5 rounded bg-panel/80 border border-borderhud text-[10px] font-mono text-amberHud hover:border-amberHud"
                  title="Prev Weapon (Ctrl+Shift+Q)"
                >
                  ◀
                </button>
                <span className="text-[10px] font-mono text-slate-300 px-0.5">
                  W{weaponIdx + 1}/{activeWeapons.length}
                </span>
                <button
                  onClick={() => onCycleWeapon(1)}
                  className="px-1 py-0.5 rounded bg-panel/80 border border-borderhud text-[10px] font-mono text-amberHud hover:border-amberHud"
                  title="Next Weapon (Ctrl+Shift+E)"
                >
                  ▶
                </button>
              </div>
            )}
          </div>

          {/* Right: Preset Toggle, Corner Snap, Alpha, Click-Thru, Exit */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => onChangeOverlayPreset(isSlim ? 'mini-hud' : 'slim-strip')}
              title="Toggle Mini HUD + Hardware vs Ultra-Slim Strip"
              className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-panel border border-borderhud text-amberHud hover:border-amberHud transition"
            >
              {isSlim ? 'MINI' : 'SLIM'}
            </button>

            {!isSlim && (
              <>
                <div className="hidden sm:flex items-center bg-panel border border-borderhud rounded px-0.5">
                  {(
                    [
                      ['top-left', '↖'],
                      ['top-center', '↑'],
                      ['top-right', '↗'],
                      ['bottom-right', '↘'],
                    ] as Array<[OverlayCorner, string]>
                  ).map(([c, icon]) => (
                    <button
                      key={c}
                      onClick={() => onSnapCorner(c)}
                      title={`Snap HUD to ${c}`}
                      className="px-1 py-0.5 text-[10px] font-mono text-slate-400 hover:text-cyanHud"
                    >
                      {icon}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={0.45}
                  max={0.98}
                  step={0.05}
                  value={overlayOpacity}
                  onChange={(e) => onChangeOverlayOpacity(parseFloat(e.target.value))}
                  title="Overlay Opacity"
                  className="w-12 accent-cyanHud hidden sm:block"
                />
              </>
            )}

            <button
              onClick={onToggleClickThrough}
              title="Toggle Click-Through (Ctrl+Shift+C)"
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono border transition ${
                clickThrough
                  ? 'hud-glow-crimson font-bold'
                  : 'bg-panel border-borderhud text-slate-300 hover:border-amberHud'
              }`}
            >
              {clickThrough ? 'LOCKED' : 'THRU'}
            </button>
            <button
              onClick={onToggleOverlay}
              title="Return to Full Hangar Mode (Ctrl+Shift+O / O)"
              className="px-1.5 py-0.5 rounded text-[10px] font-mono hud-glow-cyan font-bold border transition"
            >
              EXIT
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-borderhud bg-slatebg/95 backdrop-blur-md">
      <div className="max-w-[1640px] mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* Brand Header */}
        <div className="flex items-center gap-2.5">
          <div className="w-2.5 h-2.5 rounded-full bg-cyanHud shadow-[0_0_10px_#00e5ff]" />
          <span className="font-display font-bold tracking-wider text-sm sm:text-base text-white">
            TAC-DECK{' '}
            <span className="text-cyanHud/80 text-xs font-mono font-normal hidden xl:inline">
              // WAR THUNDER TACTICAL KNEEBOARD
            </span>
          </span>
        </div>

        {/* Telemetry Status + Flight Strip + Manual Override + Searchable Mock Spawn */}
        <div className="flex items-center gap-1.5 flex-wrap bg-panel2 px-2 py-1 rounded-lg border border-borderhud relative">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-1.5 py-0.5 rounded ${
              telemetry.mockEnabled
                ? 'bg-amberHud/15 text-amberHud'
                : telemetry.inMatch
                  ? 'bg-cyanHud/15 text-cyanHud'
                  : telemetry.connected
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'text-slate-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                telemetry.mockEnabled
                  ? 'bg-amberHud animate-pulse'
                  : telemetry.inMatch
                    ? 'bg-cyanHud animate-pulse'
                    : telemetry.connected
                      ? 'bg-emerald-400'
                      : 'bg-slate-600'
              }`}
            />
            {telemetry.mockEnabled
              ? `MOCK: ${telemetry.rawType ?? 'HANGAR'}`
              : telemetry.inMatch
                ? `LIVE: ${telemetry.rawType ?? 'AIR'}`
                : telemetry.connected
                  ? '8111 HANGAR'
                  : '8111 STANDBY'}
          </span>

          {showFlightStrip && <FlightStripPill telemetry={telemetry} />}

          <button
            onClick={onToggleManualOverride}
            title="Lock aircraft selection in Hangar so telemetry won't auto-switch"
            className={`px-2 py-0.5 rounded border text-[11px] font-mono transition ${
              telemetry.manualOverride
                ? 'hud-glow-amber font-bold'
                : 'bg-panel border-borderhud text-slate-300 hover:border-cyanHud'
            }`}
          >
            {telemetry.manualOverride ? 'MANUAL LOCK' : 'AUTO-DETECT'}
          </button>

          <button
            onClick={() => setMockOpen((o) => !o)}
            className={`px-2 py-0.5 rounded border text-[11px] font-mono transition ${
              telemetry.mockEnabled
                ? 'hud-glow-amber font-bold'
                : 'bg-slatebg border-borderhud text-slate-200 hover:border-cyanHud'
            }`}
          >
            {telemetry.mockEnabled ? 'MOCK ACTIVE ▾' : 'TEST MOCK ▾'}
          </button>

          {telemetry.mockEnabled && telemetry.inMatch && (
            <button
              onClick={() =>
                onSetMockSpawn(true, telemetry.mockAircraftId, !telemetry.bingoFuel)
              }
              title="Toggle Mock BINGO Fuel Alert"
              className={`px-1.5 py-0.5 rounded border text-[10px] font-mono transition ${
                telemetry.bingoFuel
                  ? 'hud-glow-crimson font-bold'
                  : 'bg-panel border-borderhud text-slate-300 hover:border-crimsonHud'
              }`}
            >
              {telemetry.bingoFuel ? 'BINGO ON' : 'TEST BINGO'}
            </button>
          )}

          {/* Searchable Mock Popover */}
          {mockOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-40 w-72 hud-panel rounded-xl p-2.5 border border-cyanHud/50 space-y-2 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-cyanHud uppercase tracking-wider">
                  Simulate 8111 Spawn
                </span>
                <button
                  onClick={() => setMockOpen(false)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>
              <input
                type="text"
                autoFocus
                value={mockSearch}
                onChange={(e) => setMockSearch(e.target.value)}
                placeholder="Filter 406 aircraft..."
                className="w-full bg-slatebg border border-borderhud rounded-md px-2 py-1 text-xs font-mono text-white focus:outline-none focus:border-cyanHud"
              />
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    onSetMockSpawn(false, null, false);
                    setMockOpen(false);
                  }}
                  className="flex-1 py-1 rounded bg-panel border border-borderhud text-[10px] font-mono text-slate-300 hover:border-crimsonHud"
                >
                  Turn Mock OFF
                </button>
                <button
                  onClick={() => {
                    onSetMockSpawn(true, null, false);
                    setMockOpen(false);
                  }}
                  className="flex-1 py-1 rounded bg-panel border border-borderhud text-[10px] font-mono text-amberHud hover:border-amberHud"
                >
                  In Hangar (valid:false)
                </button>
              </div>
              <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
                {mockCandidates.map((ac) => (
                  <button
                    key={ac.id}
                    onClick={() => {
                      onSetMockSpawn(true, ac.id, false);
                      setMockOpen(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded bg-slatebg/80 border border-borderhud/70 hover:border-cyanHud text-[11px] font-mono text-slate-200 flex items-center justify-between gap-1.5"
                  >
                    <span className="truncate">
                      {favoritesSet.has(ac.id) ? '★ ' : ''}
                      {ac.name}
                    </span>
                    <span className="text-[10px] text-slate-500 shrink-0">
                      {ac.nationCode} {ac.br.toFixed(1)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* View Mode Switcher (A) */}
        <div className="flex items-center bg-panel2 p-1 rounded-lg border border-borderhud">
          <button
            onClick={() => onChangeViewMode('loadouts')}
            className={`px-2.5 py-1 rounded-md text-xs font-mono transition ${
              viewMode === 'loadouts'
                ? 'font-bold bg-cyanHud/20 text-cyanHud border border-cyanHud/50'
                : 'font-semibold text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            LOADOUTS
          </button>
          <button
            onClick={() => onChangeViewMode('armory')}
            className={`px-2.5 py-1 rounded-md text-xs font-mono transition ${
              viewMode === 'armory'
                ? 'font-bold bg-amberHud/20 text-amberHud border border-amberHud/50'
                : 'font-semibold text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            ARMORY{' '}
            <kbd className="ml-1 px-1 py-0.5 text-[10px] rounded bg-slatebg/80 border border-borderhud text-slate-400">
              A
            </kbd>
          </button>
        </div>

        {/* Utility Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={onToggleOverlay}
            title="Toggle Frameless In-Flight HUD Overlay (O / Ctrl+Shift+O)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-panel border border-borderhud hover:border-cyanHud text-slate-300 hover:text-cyanHud text-xs font-mono transition"
          >
            <span>OVERLAY</span>
            <kbd className="px-1 py-0.5 text-[10px] rounded bg-slatebg border border-borderhud text-slate-400">
              O
            </kbd>
          </button>

          <button
            onClick={onOpenRigSettings}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-panel border border-borderhud hover:border-cyanHud text-slate-200 hover:text-cyanHud text-xs font-mono transition"
          >
            <span>RIG / TELEMETRY</span>
          </button>

          <button
            onClick={onOpenShortcuts}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-panel border border-borderhud hover:border-cyanHud text-slate-200 hover:text-cyanHud text-xs font-mono transition"
          >
            <span>HOTKEYS</span>
          </button>

          <button
            onClick={onOpenEditor}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-panel border border-borderhud hover:border-amberHud text-slate-200 hover:text-amberHud text-xs font-mono transition"
          >
            <span>EDITOR</span>
          </button>

          <button
            onClick={onOpenJson}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-panel border border-borderhud hover:border-cyanHud text-slate-200 hover:text-cyanHud text-xs font-mono transition"
          >
            <span>JSON</span>
          </button>
        </div>
      </div>
    </header>
  );
});
TopCommandBar.displayName = 'TopCommandBar';
