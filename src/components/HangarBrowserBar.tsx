import React, { useMemo, useState } from 'react';
import { NATIONS } from '../constants/hardwareKeys';
import type { AircraftProfile, EraId, NationId } from '../types/tacDeck';

interface HangarBrowserBarProps {
  allAircraft: AircraftProfile[];
  filteredAircraft: AircraftProfile[];
  currentAircraft: AircraftProfile;
  onSelectAircraft: (id: string) => void;
  nationFilter: NationId | 'all';
  onChangeNation: (nation: NationId | 'all') => void;
  rankFilter: number | 'all';
  onChangeRank: (rank: number | 'all') => void;
  eraFilter: EraId | 'all';
  onChangeEra: (era: EraId | 'all') => void;
  roleFilter: 'all' | 'fighter' | 'strike';
  onChangeRole: (role: 'all' | 'fighter' | 'strike') => void;
  favoritesOnly: boolean;
  onToggleFavoritesOnly: () => void;
  favoritesSet: Set<string>;
  onToggleFavorite: (id: string) => void;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
}

export const HangarBrowserBar: React.FC<HangarBrowserBarProps> = ({
  allAircraft,
  filteredAircraft,
  currentAircraft,
  onSelectAircraft,
  nationFilter,
  onChangeNation,
  rankFilter,
  onChangeRank,
  eraFilter,
  onChangeEra,
  roleFilter,
  onChangeRole,
  favoritesOnly,
  onToggleFavoritesOnly,
  favoritesSet,
  onToggleFavorite,
  searchQuery,
  onChangeSearch,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const nationCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ac of allAircraft) {
      counts[ac.nation] = (counts[ac.nation] ?? 0) + 1;
    }
    return counts;
  }, [allAircraft]);

  const pinnedFavorites = useMemo(
    () => allAircraft.filter((ac) => favoritesSet.has(ac.id)),
    [allAircraft, favoritesSet]
  );

  const groupedByRank = useMemo(() => {
    const groups: Array<{ rank: number; label: string; items: AircraftProfile[] }> = [
      { rank: 9, label: 'RANK IX // TOP-TIER', items: [] },
      { rank: 8, label: 'RANK VIII // MODERN', items: [] },
      { rank: 7, label: 'RANK VII // LATE COLD WAR', items: [] },
      { rank: 6, label: 'RANK VI // COLD WAR (8.7–11.0)', items: [] },
      { rank: 5, label: 'RANK V // EARLY COLD WAR (8.7–9.0)', items: [] },
    ];
    const other: AircraftProfile[] = [];
    for (const ac of filteredAircraft) {
      const g = groups.find((x) => x.rank === ac.rank);
      if (g) g.items.push(ac);
      else other.push(ac);
    }
    if (other.length) {
      groups.push({ rank: 0, label: 'CUSTOM / OTHER', items: other });
    }
    return groups.filter((g) => g.items.length > 0);
  }, [filteredAircraft]);

  return (
    <section className="hud-panel rounded-xl p-2.5 sm:p-3 space-y-2.5">
      {/* Always-Visible Compact Bar: Active Jet Trigger + Pinned Favorites + Quick Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {/* Active Aircraft Hero Trigger */}
          <button
            onClick={() => setDrawerOpen((o) => !o)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono transition ${
              drawerOpen
                ? 'hud-glow-cyan font-bold'
                : 'bg-panel2 border-cyanHud/50 text-white hover:border-cyanHud'
            }`}
          >
            <span className="px-1.5 py-0.5 rounded bg-cyanHud/15 text-cyanHud font-bold text-[10px]">
              {currentAircraft.nationCode}
            </span>
            <span className="font-bold truncate max-w-[200px] sm:max-w-[260px]">
              {currentAircraft.name}
            </span>
            <span className="text-[10px] text-slate-400">
              R{currentAircraft.rank} · {currentAircraft.br.toFixed(1)}
            </span>
            <span className="text-[10px] text-cyanHud ml-1">
              {drawerOpen ? '▲ CLOSE' : `▾ BROWSE (${allAircraft.length})`}
            </span>
          </button>

          <button
            onClick={() => onToggleFavorite(currentAircraft.id)}
            title={
              favoritesSet.has(currentAircraft.id) ? 'Unpin from Favorites' : 'Pin to Favorites'
            }
            className={`px-2 py-1.5 rounded-lg border text-xs font-mono transition ${
              favoritesSet.has(currentAircraft.id)
                ? 'border-amberHud/60 bg-amberHud/10 text-amberHud'
                : 'border-borderhud bg-panel2 text-slate-500 hover:text-amberHud'
            }`}
          >
            ★
          </button>

          {/* Pinned Favorites Quick-Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full py-0.5">
            <span className="text-[10px] font-mono text-slate-500 uppercase hidden md:inline">
              PINNED [ / ]:
            </span>
            {pinnedFavorites.map((fav) => {
              const active = fav.id === currentAircraft.id;
              return (
                <button
                  key={fav.id}
                  onClick={() => onSelectAircraft(fav.id)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition whitespace-nowrap ${
                    active
                      ? 'hud-glow-cyan font-bold'
                      : 'bg-panel border-borderhud text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span className="text-amberHud mr-1">★</span>
                  <span>{fav.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search Input (opens drawer on focus/input) */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setDrawerOpen(true)}
            onChange={(e) => {
              onChangeSearch(e.target.value);
              if (!drawerOpen) setDrawerOpen(true);
            }}
            placeholder={`Search ${allAircraft.length} jets, BR, or weapon...`}
            className="bg-slatebg border border-borderhud rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyanHud w-52 sm:w-64"
          />
          {searchQuery && (
            <button
              onClick={() => onChangeSearch('')}
              className="px-2 py-1.5 rounded-lg bg-panel border border-borderhud text-xs font-mono text-slate-400 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Aircraft Selector Drawer (Multi-Nation, Rank-Grouped Grid) */}
      {drawerOpen && (
        <div className="pt-2.5 border-t border-borderhud/80 space-y-3">
          {/* Nation, Rank, Role & Fav Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 flex-wrap">
              <button
                onClick={() => onChangeNation('all')}
                className={`px-2 py-1 rounded-md border text-[11px] font-mono transition ${
                  nationFilter === 'all'
                    ? 'hud-glow-cyan font-bold'
                    : 'bg-panel2 border-borderhud text-slate-400 hover:text-slate-100'
                }`}
              >
                ALL ({allAircraft.length})
              </button>
              {NATIONS.map((n) => {
                const count = nationCounts[n.id] ?? 0;
                const active = nationFilter === n.id;
                return (
                  <button
                    key={n.id}
                    onClick={() => onChangeNation(n.id)}
                    title={`${n.label} (${count} Rank VII+ jets)`}
                    className={`px-2 py-1 rounded-md border text-[11px] font-mono transition ${
                      active
                        ? 'hud-glow-cyan font-bold'
                        : 'bg-panel2 border-borderhud text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {n.code} <span className="text-[10px] opacity-70">({count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Nuclear Escalation Era Bracket Pills */}
              <div className="flex items-center bg-panel2 rounded-md border border-borderhud p-0.5">
                {(
                  [
                    ['all', 'ALL 8.7+'],
                    ['cold_war', 'COLD WAR (8.7–10.3)'],
                    ['gen4', 'GEN-4 (10.7–12.7)'],
                    ['top_tier', 'TOP-TIER (13.0+)'],
                  ] as Array<[EraId | 'all', string]>
                ).map(([eraId, label]) => (
                  <button
                    key={eraId}
                    onClick={() => onChangeEra(eraId)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono transition ${
                      eraFilter === eraId
                        ? 'bg-cyanHud/20 text-cyanHud font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center bg-panel2 rounded-md border border-borderhud p-0.5">
                {(['all', 9, 8, 7, 6, 5] as const).map((r) => (
                  <button
                    key={String(r)}
                    onClick={() => onChangeRank(r)}
                    className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition ${
                      rankFilter === r
                        ? 'bg-cyanHud/20 text-cyanHud font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {r === 'all'
                      ? 'ALL'
                      : r === 9
                        ? 'IX'
                        : r === 8
                          ? 'VIII'
                          : r === 7
                            ? 'VII'
                            : r === 6
                              ? 'VI'
                              : 'V'}
                  </button>
                ))}
              </div>

              <div className="flex items-center bg-panel2 rounded-md border border-borderhud p-0.5">
                {(['all', 'fighter', 'strike'] as const).map((role) => (
                  <button
                    key={role}
                    onClick={() => onChangeRole(role)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono uppercase transition ${
                      roleFilter === role
                        ? 'bg-amberHud/20 text-amberHud font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>

              <button
                onClick={onToggleFavoritesOnly}
                className={`px-2 py-1 rounded-md border text-[11px] font-mono transition ${
                  favoritesOnly
                    ? 'hud-glow-amber font-bold'
                    : 'bg-panel2 border-borderhud text-slate-300 hover:border-amberHud'
                }`}
              >
                ★ FAVS ({favoritesSet.size})
              </button>
            </div>
          </div>

          {/* Rank-Grouped Grid */}
          <div className="max-h-[48vh] overflow-y-auto pr-1 space-y-3">
            {groupedByRank.length === 0 ? (
              <div className="text-xs font-mono text-slate-500 py-4 text-center">
                No aircraft match the current filters.
              </div>
            ) : (
              groupedByRank.map((group) => (
                <div key={group.rank} className="space-y-1.5">
                  <div className="text-[10px] font-mono text-cyanHud/80 uppercase tracking-widest flex items-center justify-between border-b border-borderhud/50 pb-1">
                    <span>{group.label}</span>
                    <span>{group.items.length} JETS</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-1.5">
                    {group.items.map((ac) => {
                      const active = ac.id === currentAircraft.id;
                      const isFav = favoritesSet.has(ac.id);
                      return (
                        <div
                          key={ac.id}
                          className={`flex items-center justify-between gap-1.5 p-2 rounded-lg border transition ${
                            active
                              ? 'hud-glow-cyan'
                              : 'bg-slatebg/80 border-borderhud hover:border-slate-500 text-slate-200'
                          }`}
                        >
                          <button
                            onClick={() => {
                              onSelectAircraft(ac.id);
                              setDrawerOpen(false);
                            }}
                            className="flex-1 text-left min-w-0"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-mono px-1 rounded bg-panel2 border border-borderhud text-slate-300 shrink-0">
                                {ac.nationCode}
                              </span>
                              <span className="text-xs font-mono font-bold truncate">
                                {ac.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 text-[9px] font-mono text-slate-400">
                              <span className="text-amberHud">BR {ac.br.toFixed(1)}</span>
                              {ac.sensors.hasRadar ? (
                                <span className="text-cyanHud">RDR</span>
                              ) : (
                                <span className="text-amberHud/80">NO-RDR</span>
                              )}
                              {ac.sensors.hasTGP && <span>TGP</span>}
                              {ac.sensors.hasHMD && <span>HMD</span>}
                              {ac.sensors.hasMAW && <span>MAW</span>}
                              {ac.sensors.hasCM === false && (
                                <span className="text-crimsonHud font-bold">NO-CM</span>
                              )}
                            </div>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(ac.id);
                            }}
                            className={`px-1 py-0.5 text-xs shrink-0 ${
                              isFav ? 'text-amberHud' : 'text-slate-600 hover:text-amberHud'
                            }`}
                            title="Toggle Favorite"
                          >
                            ★
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
};
