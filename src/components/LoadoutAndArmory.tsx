import React from 'react';
import type { AircraftProfile, Loadout, Weapon } from '../types/tacDeck';

interface LoadoutNavAndHeaderProps {
  overlayMode: boolean;
  aircraft: AircraftProfile;
  loadouts: Loadout[];
  loadoutIdx: number;
  onSelectLoadout: (idx: number) => void;
  currentLoadout: Loadout | null;
  weaponIdx: number;
  onSelectWeapon: (idx: number) => void;
}

export const LoadoutNavAndHeader: React.FC<LoadoutNavAndHeaderProps> = React.memo(({
  overlayMode,
  aircraft,
  loadouts,
  loadoutIdx,
  onSelectLoadout,
  currentLoadout,
  weaponIdx,
  onSelectWeapon,
}) => {
  return (
    <>
      {!overlayMode && (
        <div className="border-b border-borderhud/70 bg-panel2/85 px-3 sm:px-5 py-1.5 -mx-3 sm:-mx-5 mb-3">
          <div className="max-w-[1640px] mx-auto flex items-center justify-between gap-3 flex-wrap">
            <nav
              className="flex items-center gap-1.5 overflow-x-auto max-w-full py-0.5"
              aria-label="Nuclear Escalation Loadouts"
            >
              {loadouts.map((l, i) => {
                const active = i === loadoutIdx;
                const shortTitle = l.title.replace(/^\d+\.\s*/, '');
                return (
                  <button
                    key={l.id}
                    onClick={() => onSelectLoadout(i)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono transition whitespace-nowrap ${
                      active
                        ? 'hud-glow-cyan font-bold'
                        : 'bg-panel border-borderhud text-slate-400 hover:text-slate-100 hover:border-slate-500'
                    }`}
                  >
                    <span
                      className={`px-1 rounded text-[10px] ${
                        active ? 'bg-cyanHud text-slatebg' : 'bg-slatebg text-slate-400'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span>{shortTitle}</span>
                  </button>
                );
              })}
            </nav>
            <div className="text-[11px] font-mono text-cyanHud/80 uppercase tracking-widest">
              {aircraft.theater || aircraft.name}
            </div>
          </div>
        </div>
      )}

      {currentLoadout && (
        <section className="hud-panel rounded-xl p-3 sm:p-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-borderhud/80">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-cyanHud/15 border border-cyanHud/50 text-cyanHud">
                CARD 0{loadoutIdx + 1}
              </span>
              <h1 className="font-display font-bold text-lg sm:text-xl tracking-wide text-white uppercase">
                {currentLoadout.title}
              </h1>
              <span className="font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-amberHud/15 border border-amberHud/50 text-amberHud uppercase tracking-wider">
                {currentLoadout.roleBadge || 'TACTICAL'}
              </span>
            </div>

            {/* Weapon Selector Strip (Q/E) */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Weapon [Q/E]:
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {currentLoadout.weapons.map((w, i) => {
                  const active = i === weaponIdx;
                  return (
                    <button
                      key={`${w.id}-${i}`}
                      onClick={() => onSelectWeapon(i)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition ${
                        active
                          ? 'hud-glow-amber font-bold'
                          : 'bg-slatebg border-borderhud text-slate-400 hover:text-slate-100 hover:border-slate-500'
                      }`}
                    >
                      {w.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {!overlayMode && (
            <div className="pt-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                  Pylons:
                </span>
                {currentLoadout.pylons.map((p, idx) => (
                  <span
                    key={`${p}-${idx}`}
                    className="px-2 py-0.5 rounded-md bg-slatebg border border-borderhud text-xs font-mono text-slate-200"
                  >
                    {p}
                  </span>
                ))}
              </div>
              {currentLoadout.tactic && (
                <div className="text-xs text-slate-300 bg-slatebg/70 border border-borderhud/80 rounded-lg px-3 py-1.5 max-w-xl">
                  {currentLoadout.tactic}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
});
LoadoutNavAndHeader.displayName = 'LoadoutNavAndHeader';

interface ArmoryPanelProps {
  aircraft: AircraftProfile;
  armoryCategory: string;
  onSelectCategory: (cat: string) => void;
  filteredArmory: Weapon[];
  armoryWeaponIdx: number;
  onSelectWeapon: (idx: number) => void;
  activeLoadoutIdx: number;
  onAddToActiveLoadout: (weapon: Weapon) => void;
}

export const ArmoryPanel: React.FC<ArmoryPanelProps> = React.memo(({
  aircraft,
  armoryCategory,
  onSelectCategory,
  filteredArmory,
  armoryWeaponIdx,
  onSelectWeapon,
  activeLoadoutIdx,
  onAddToActiveLoadout,
}) => {
  const categories = React.useMemo(() => {
    const cats = new Set(aircraft.armory.map((w) => w.category).filter(Boolean));
    return ['All', ...Array.from(cats)];
  }, [aircraft.armory]);

  return (
    <section className="hud-panel rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borderhud/80 pb-3">
        <div>
          <div className="text-[10px] font-mono text-cyanHud uppercase tracking-widest">
            Complete Ordnance Database ({aircraft.armory.length} Items)
          </div>
          <h1 className="font-display font-bold text-xl text-white uppercase">
            {aircraft.name} — FULL WEAPONS ARMORY
          </h1>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => onSelectCategory(c)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition ${
                c === armoryCategory
                  ? 'hud-glow-cyan font-bold'
                  : 'bg-slatebg border-borderhud text-slate-400 hover:text-slate-100'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 max-h-48 overflow-y-auto pr-1">
        {filteredArmory.map((w, i) => {
          const active = i === armoryWeaponIdx;
          return (
            <div
              key={w.id}
              className={`rounded-lg border transition flex flex-col justify-between p-2 gap-1.5 ${
                active
                  ? 'hud-glow-amber'
                  : 'bg-slatebg/80 border-borderhud hover:border-slate-500 text-slate-200'
              }`}
            >
              <button onClick={() => onSelectWeapon(i)} className="text-left min-w-0">
                <div className="text-xs font-mono font-bold truncate">{w.name}</div>
                <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                  {w.guidance || w.category}
                </div>
              </button>
              <button
                onClick={() => onAddToActiveLoadout(w)}
                title={`Add ${w.name} to Loadout Card 0${activeLoadoutIdx + 1}`}
                className="w-full py-0.5 px-1.5 rounded bg-cyanHud/10 border border-cyanHud/35 hover:bg-cyanHud/20 text-[10px] font-mono text-cyanHud transition"
              >
                + Add to Card 0{activeLoadoutIdx + 1}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
});
ArmoryPanel.displayName = 'ArmoryPanel';
