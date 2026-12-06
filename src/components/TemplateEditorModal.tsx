import React, { useState } from 'react';
import { HARDWARE_KEYS } from '../constants/hardwareKeys';
import type { AircraftProfile, BindCategory, Weapon } from '../types/tacDeck';

interface TemplateEditorModalProps {
  open: boolean;
  onClose: () => void;
  allAircraft: AircraftProfile[];
  initialAircraftId: string;
  onSaveAircraft: (profile: AircraftProfile) => void;
  onDeleteAircraft: (id: string) => void;
  onNotify: (msg: string, type?: 'cyan' | 'amber' | 'crimson') => void;
}

function cloneProfile(ac: AircraftProfile): AircraftProfile {
  return JSON.parse(JSON.stringify(ac)) as AircraftProfile;
}

function makeSampleWeapon(): Weapon {
  return {
    id: `wp-${Date.now()}`,
    name: 'New Weapon',
    category: 'Missiles',
    mass: '100 kg',
    guidance: 'Guided',
    envelope: 'Standard',
    steps: ['Press [1] to select weapon.', 'Press [M5] to lock and [M4] to fire.'],
    note: '',
    binds: [
      { keyId: 'K_1', label: 'Select', category: 'weapon' },
      { keyId: 'M5', label: 'Lock', category: 'fire' },
      { keyId: 'M4', label: 'Fire', category: 'fire' },
    ],
  };
}

export const TemplateEditorModal: React.FC<TemplateEditorModalProps> = ({
  open,
  onClose,
  allAircraft,
  initialAircraftId,
  onSaveAircraft,
  onDeleteAircraft,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState(initialAircraftId);
  const [loIdx, setLoIdx] = useState(0);
  const [wpIdx, setWpIdx] = useState(0);
  const [acSearch, setAcSearch] = useState('');

  React.useEffect(() => {
    if (open) {
      setSelectedId(initialAircraftId);
      setLoIdx(0);
      setWpIdx(0);
      setAcSearch('');
    }
  }, [open, initialAircraftId]);

  if (!open) return null;

  const q = acSearch.trim().toLowerCase();
  const filteredSidebar = q
    ? allAircraft.filter((a) => `${a.name} ${a.id} ${a.nationCode}`.toLowerCase().includes(q))
    : allAircraft;

  const activeAc = allAircraft.find((a) => a.id === selectedId) ?? allAircraft[0];
  if (!activeAc) return null;

  const activeLo = activeAc.loadouts[Math.min(loIdx, Math.max(0, activeAc.loadouts.length - 1))];
  const activeWp = activeLo?.weapons[Math.min(wpIdx, Math.max(0, activeLo.weapons.length - 1))];

  const mutateAc = (fn: (draft: AircraftProfile) => void) => {
    const draft = cloneProfile(activeAc);
    fn(draft);
    draft.isCustom = true;
    onSaveAircraft(draft);
  };

  const handleAddBlank = () => {
    const wp = makeSampleWeapon();
    const id = `custom_${Date.now()}`;
    const newAc: AircraftProfile = {
      id,
      name: 'NEW AIRCRAFT',
      nation: 'britain',
      nationCode: 'UK',
      rank: 8,
      br: 13.0,
      theater: 'NUCLEAR ESCALATION',
      hasRadar: true,
      sensors: {
        hasRadar: true,
        hasTGP: true,
        hasHMD: false,
        hasMAW: false,
        hasIRST: false,
        sensorLabel: 'RADAR / TGP',
      },
      armory: [wp],
      loadouts: [
        {
          id: `lo-${Date.now()}`,
          title: '1. PRIMARY LOADOUT',
          roleBadge: 'MULTI-ROLE',
          pylons: ['Pylon 1', 'Pylon 2'],
          tactic: 'Describe your flight profile and attack tactic.',
          weapons: [wp],
        },
      ],
      isCustom: true,
    };
    onSaveAircraft(newAc);
    setSelectedId(id);
    setLoIdx(0);
    setWpIdx(0);
    onNotify('Added new aircraft template');
  };

  const handleDuplicate = () => {
    const copy = cloneProfile(activeAc);
    copy.id = `${activeAc.id}_copy_${Date.now()}`;
    copy.name = `${copy.name} (COPY)`;
    copy.isCustom = true;
    onSaveAircraft(copy);
    setSelectedId(copy.id);
    setLoIdx(0);
    setWpIdx(0);
    onNotify('Duplicated aircraft profile');
  };

  const handleDelete = () => {
    if (allAircraft.length <= 1) {
      onNotify('Cannot delete last aircraft', 'crimson');
      return;
    }
    onDeleteAircraft(activeAc.id);
    const fallback = allAircraft.find((a) => a.id !== activeAc.id);
    if (fallback) setSelectedId(fallback.id);
    setLoIdx(0);
    setWpIdx(0);
    onNotify('Aircraft deleted', 'amber');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6">
      <div className="hud-panel rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden border border-cyanHud/40">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderhud bg-panel2">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-amberHud shadow-[0_0_8px_#ffb300]" />
            <h3 className="font-display font-bold text-lg text-white tracking-wide">
              REUSABLE AIRCRAFT & LOADOUT TEMPLATE EDITOR
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slatebg transition"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Sidebar: Aircraft Profiles */}
          <div className="lg:col-span-3 space-y-2.5 border-b lg:border-b-0 lg:border-r border-borderhud pb-4 lg:pb-0 lg:pr-4">
            <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">
              Aircraft Profiles ({filteredSidebar.length}/{allAircraft.length})
            </div>
            <input
              type="text"
              value={acSearch}
              onChange={(e) => setAcSearch(e.target.value)}
              placeholder="Filter 406 jets..."
              className="w-full bg-slatebg border border-borderhud rounded-lg px-2.5 py-1 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-cyanHud"
            />
            <div className="space-y-1.5 max-h-64 lg:max-h-80 overflow-y-auto pr-1">
              {filteredSidebar.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    setSelectedId(a.id);
                    setLoIdx(0);
                    setWpIdx(0);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-mono transition ${
                    a.id === activeAc.id
                      ? 'hud-glow-cyan font-bold'
                      : 'bg-slatebg border-borderhud text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="truncate">{a.name}</div>
                  <div className="text-[10px] opacity-60 truncate">{a.id}</div>
                </button>
              ))}
            </div>
            <div className="pt-2 flex flex-col gap-1.5">
              <button
                onClick={handleAddBlank}
                className="w-full py-1.5 px-3 rounded-lg bg-cyanHud/15 border border-cyanHud/50 text-cyanHud hover:bg-cyanHud/25 text-xs font-mono transition"
              >
                + New Blank Aircraft
              </button>
              <button
                onClick={handleDuplicate}
                className="w-full py-1.5 px-3 rounded-lg bg-panel border border-borderhud text-slate-200 hover:border-amberHud hover:text-amberHud text-xs font-mono transition"
              >
                Duplicate Selected
              </button>
              <button
                onClick={handleDelete}
                className="w-full py-1.5 px-3 rounded-lg bg-panel border border-borderhud text-crimsonHud/80 hover:border-crimsonHud hover:text-crimsonHud text-xs font-mono transition"
              >
                Delete Selected
              </button>
            </div>
          </div>

          {/* Main Editor Form */}
          <div className="lg:col-span-9 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slatebg/60 p-3.5 rounded-lg border border-borderhud">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Aircraft Name
                </label>
                <input
                  type="text"
                  value={activeAc.name}
                  onChange={(e) => mutateAc((d) => { d.name = e.target.value; })}
                  className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:outline-none focus:border-cyanHud"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Mode / Theater Tag
                </label>
                <input
                  type="text"
                  value={activeAc.theater}
                  onChange={(e) => mutateAc((d) => { d.theater = e.target.value; })}
                  className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:outline-none focus:border-cyanHud"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 cursor-pointer bg-panel border border-borderhud rounded-lg px-3 py-1.5 w-full">
                  <input
                    type="checkbox"
                    checked={activeAc.hasRadar}
                    onChange={(e) =>
                      mutateAc((d) => {
                        d.hasRadar = e.target.checked;
                        d.sensors = { ...d.sensors, hasRadar: e.target.checked };
                      })
                    }
                    className="accent-cyanHud w-4 h-4"
                  />
                  <span className="text-xs font-mono text-slate-200">Has Airborne Radar</span>
                </label>
              </div>
            </div>

            {/* Loadout Controls */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeAc.loadouts.map((l, i) => (
                    <button
                      key={l.id}
                      onClick={() => {
                        setLoIdx(i);
                        setWpIdx(0);
                      }}
                      className={`px-2.5 py-1 rounded border text-xs font-mono transition ${
                        i === loIdx
                          ? 'hud-glow-cyan font-bold'
                          : 'bg-slatebg border-borderhud text-slate-400'
                      }`}
                    >
                      {l.title.slice(0, 22)}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      mutateAc((d) => {
                        d.loadouts.push({
                          id: `lo-${Date.now()}`,
                          title: `${d.loadouts.length + 1}. NEW LOADOUT`,
                          roleBadge: 'CUSTOM',
                          pylons: ['Pylon 1', 'Pylon 2'],
                          tactic: 'Custom flight profile.',
                          weapons: [makeSampleWeapon()],
                        });
                      });
                      setLoIdx(activeAc.loadouts.length);
                      setWpIdx(0);
                    }}
                    className="px-2.5 py-1 rounded bg-cyanHud/15 border border-cyanHud/50 text-cyanHud text-xs font-mono hover:bg-cyanHud/25"
                  >
                    + Loadout
                  </button>
                  <button
                    onClick={() => {
                      if (activeAc.loadouts.length <= 1) {
                        onNotify('Need at least 1 loadout', 'crimson');
                        return;
                      }
                      mutateAc((d) => {
                        d.loadouts.splice(loIdx, 1);
                      });
                      setLoIdx(0);
                      setWpIdx(0);
                    }}
                    className="px-2.5 py-1 rounded bg-panel border border-borderhud text-crimsonHud text-xs font-mono hover:border-crimsonHud"
                  >
                    Delete Loadout
                  </button>
                </div>
              </div>

              {activeLo && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slatebg/60 p-3.5 rounded-lg border border-borderhud">
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">
                      Loadout Card Title
                    </label>
                    <input
                      type="text"
                      value={activeLo.title}
                      onChange={(e) =>
                        mutateAc((d) => {
                          d.loadouts[loIdx].title = e.target.value;
                        })
                      }
                      className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:outline-none focus:border-cyanHud"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">
                      Role Badge
                    </label>
                    <input
                      type="text"
                      value={activeLo.roleBadge}
                      onChange={(e) =>
                        mutateAc((d) => {
                          d.loadouts[loIdx].roleBadge = e.target.value;
                        })
                      }
                      className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-sm text-amberHud font-mono focus:outline-none focus:border-amberHud"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">
                      Pylons (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={activeLo.pylons.join(', ')}
                      onChange={(e) =>
                        mutateAc((d) => {
                          d.loadouts[loIdx].pylons = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                        })
                      }
                      className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyanHud"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-mono text-slate-400 mb-1">
                      Loadout Tactic Summary
                    </label>
                    <input
                      type="text"
                      value={activeLo.tactic}
                      onChange={(e) =>
                        mutateAc((d) => {
                          d.loadouts[loIdx].tactic = e.target.value;
                        })
                      }
                      className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-xs text-slate-200 font-sans focus:outline-none focus:border-cyanHud"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Weapon Editor */}
            {activeLo && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeLo.weapons.map((w, i) => (
                      <button
                        key={`${w.id}-${i}`}
                        onClick={() => setWpIdx(i)}
                        className={`px-2.5 py-1 rounded border text-xs font-mono transition ${
                          i === wpIdx
                            ? 'hud-glow-amber font-bold'
                            : 'bg-slatebg border-borderhud text-slate-400'
                        }`}
                      >
                        {w.name}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        mutateAc((d) => {
                          d.loadouts[loIdx].weapons.push(makeSampleWeapon());
                        });
                        setWpIdx(activeLo.weapons.length);
                      }}
                      className="px-2.5 py-1 rounded bg-amberHud/15 border border-amberHud/50 text-amberHud text-xs font-mono hover:bg-amberHud/25"
                    >
                      + Weapon
                    </button>
                    <button
                      onClick={() => {
                        if (activeLo.weapons.length <= 1) {
                          onNotify('Need at least 1 weapon', 'crimson');
                          return;
                        }
                        mutateAc((d) => {
                          d.loadouts[loIdx].weapons.splice(wpIdx, 1);
                        });
                        setWpIdx(0);
                      }}
                      className="px-2.5 py-1 rounded bg-panel border border-borderhud text-crimsonHud text-xs font-mono hover:border-crimsonHud"
                    >
                      Delete Weapon
                    </button>
                  </div>
                </div>

                {activeWp && (
                  <div className="space-y-3 bg-slatebg/60 p-3.5 rounded-lg border border-borderhud">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-mono text-slate-400 mb-1">
                          Weapon Name
                        </label>
                        <input
                          type="text"
                          value={activeWp.name}
                          onChange={(e) =>
                            mutateAc((d) => {
                              d.loadouts[loIdx].weapons[wpIdx].name = e.target.value;
                            })
                          }
                          className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-sm text-white font-mono focus:outline-none focus:border-cyanHud"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono text-slate-400 mb-1">
                          Envelope / Range
                        </label>
                        <input
                          type="text"
                          value={activeWp.envelope}
                          onChange={(e) =>
                            mutateAc((d) => {
                              d.loadouts[loIdx].weapons[wpIdx].envelope = e.target.value;
                            })
                          }
                          className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-sm text-cyanHud font-mono focus:outline-none focus:border-cyanHud"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono text-slate-400 mb-1">
                          Mass / Guidance
                        </label>
                        <input
                          type="text"
                          value={activeWp.mass}
                          onChange={(e) =>
                            mutateAc((d) => {
                              d.loadouts[loIdx].weapons[wpIdx].mass = e.target.value;
                            })
                          }
                          className="w-full bg-panel border border-borderhud rounded-lg px-3 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyanHud"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">
                        Steps (one per line; wrap keys in [brackets] e.g. [M4], [MMB], [Num 2])
                      </label>
                      <textarea
                        rows={4}
                        value={activeWp.steps.join('\n')}
                        onChange={(e) =>
                          mutateAc((d) => {
                            d.loadouts[loIdx].weapons[wpIdx].steps = e.target.value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean);
                          })
                        }
                        className="w-full bg-panel border border-borderhud rounded-lg px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyanHud"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-mono text-slate-400 mb-1">
                        Nuclear Escalation Note
                      </label>
                      <textarea
                        rows={2}
                        value={activeWp.note}
                        onChange={(e) =>
                          mutateAc((d) => {
                            d.loadouts[loIdx].weapons[wpIdx].note = e.target.value;
                          })
                        }
                        className="w-full bg-panel border border-borderhud rounded-lg px-3 py-2 text-xs text-slate-200 font-sans focus:outline-none focus:border-amberHud"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                          Active Keybinds for this Weapon
                        </label>
                        <button
                          onClick={() =>
                            mutateAc((d) => {
                              d.loadouts[loIdx].weapons[wpIdx].binds.push({
                                keyId: 'K_1',
                                label: 'New Action',
                                category: 'target',
                              });
                            })
                          }
                          className="px-2 py-1 rounded bg-panel border border-borderhud hover:border-cyanHud text-cyanHud text-[11px] font-mono"
                        >
                          + Add Bind
                        </button>
                      </div>
                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                        {activeWp.binds.map((b, bIdx) => (
                          <div key={bIdx} className="grid grid-cols-12 gap-2 items-center">
                            <select
                              value={b.keyId}
                              onChange={(e) =>
                                mutateAc((d) => {
                                  d.loadouts[loIdx].weapons[wpIdx].binds[bIdx].keyId =
                                    e.target.value;
                                })
                              }
                              className="col-span-4 bg-panel border border-borderhud rounded px-2 py-1 text-xs font-mono text-white"
                            >
                              {HARDWARE_KEYS.map((hk) => (
                                <option key={hk.id} value={hk.id}>
                                  {hk.label}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={b.label}
                              onChange={(e) =>
                                mutateAc((d) => {
                                  d.loadouts[loIdx].weapons[wpIdx].binds[bIdx].label =
                                    e.target.value;
                                })
                              }
                              className="col-span-4 bg-panel border border-borderhud rounded px-2 py-1 text-xs font-mono text-slate-200"
                            />
                            <select
                              value={b.category}
                              onChange={(e) =>
                                mutateAc((d) => {
                                  d.loadouts[loIdx].weapons[wpIdx].binds[bIdx].category =
                                    e.target.value as BindCategory;
                                })
                              }
                              className="col-span-3 bg-panel border border-borderhud rounded px-2 py-1 text-xs font-mono text-slate-200"
                            >
                              <option value="target">Cyan (Target)</option>
                              <option value="weapon">Amber (Mode)</option>
                              <option value="fire">Crimson (Fire)</option>
                            </select>
                            <button
                              onClick={() =>
                                mutateAc((d) => {
                                  d.loadouts[loIdx].weapons[wpIdx].binds.splice(bIdx, 1);
                                })
                              }
                              className="col-span-1 text-crimsonHud hover:bg-crimsonHud/15 rounded py-1 text-xs font-mono"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-borderhud bg-panel2">
          <span className="text-xs font-mono text-slate-400">
            All edits auto-save to local profile JSON on disk.
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-cyanHud text-slatebg font-mono font-bold text-xs hover:bg-cyan-300 transition"
          >
            Done & Apply
          </button>
        </div>
      </div>
    </div>
  );
};
