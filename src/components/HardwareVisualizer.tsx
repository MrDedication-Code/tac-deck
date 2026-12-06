import React from 'react';
import { HARDWARE_KEYS_BY_ID } from '../constants/hardwareKeys';
import { getKeyToken, RIG_PRESETS, type RigPresetId } from '../constants/rigPresets';
import type { AircraftProfile, BindCategory, OverlayPreset, Weapon } from '../types/tacDeck';
import { getEffectiveWeaponBinds } from '../utils/tacDeckData';

interface HardwareVisualizerProps {
  aircraft: AircraftProfile;
  weapon: Weapon | null;
  overlayMode: boolean;
  overlayPreset?: OverlayPreset;
  rigPreset: RigPresetId;
  hoveredStepKeys?: string[] | null;
  onHoverKeyId?: (keyId: string | null) => void;
}

export const HardwareVisualizer: React.FC<HardwareVisualizerProps> = React.memo(({
  aircraft,
  weapon,
  overlayMode,
  overlayPreset = 'mini-hud',
  rigPreset,
  hoveredStepKeys = null,
  onHoverKeyId,
}) => {
  const rig = RIG_PRESETS[rigPreset] ?? RIG_PRESETS['6btn_full'];
  const hasRadar = aircraft.hasRadar !== false && aircraft.sensors?.hasRadar !== false;
  const effectiveBinds = React.useMemo(
    () => getEffectiveWeaponBinds(weapon?.binds, hasRadar),
    [weapon?.binds, hasRadar]
  );

  const expandedStepKeys = React.useMemo(() => {
    if (!hoveredStepKeys || !hoveredStepKeys.length) return null;
    const set = new Set<string>();
    for (const kId of hoveredStepKeys) {
      set.add(kId);
      const hw = HARDWARE_KEYS_BY_ID[kId];
      if (hw?.keys) {
        for (const sub of hw.keys) set.add(sub);
      }
    }
    return set;
  }, [hoveredStepKeys]);

  const keyClasses = React.useMemo(() => {
    const map: Record<string, BindCategory> = {};
    for (const bind of effectiveBinds) {
      const hw = HARDWARE_KEYS_BY_ID[bind.keyId];
      const targets = hw?.keys ? hw.keys : [bind.keyId];
      for (const kId of targets) {
        if (
          !hasRadar &&
          (kId.startsWith('NUM_') ||
            ['ALT+1', 'ALT+2', 'ALT+3', 'ALT+4', 'ALT+5', 'ALT+R'].includes(kId))
        ) {
          continue;
        }
        map[kId] = bind.category || 'target';
      }
      if (bind.keyId.startsWith('ALT+')) {
        map[bind.keyId] = bind.category || 'target';
      }
    }
    return map;
  }, [effectiveBinds, hasRadar]);

  const keyClass = (keyId: string, base: string) => {
    const cat = keyClasses[keyId];
    if (!cat) return base;
    if (expandedStepKeys && !expandedStepKeys.has(keyId)) {
      return `${base} active-${cat} opacity-35`;
    }
    return `${base} active-${cat}`;
  };

  const hoverHandlers = (keyId: string) =>
    keyClasses[keyId]
      ? {
          onMouseEnter: () => onHoverKeyId?.(keyId),
          onMouseLeave: () => onHoverKeyId?.(null),
        }
      : {};

  const pillColors: Record<BindCategory, string> = {
    target: 'border-cyanHud/50 bg-cyanHud/10 text-cyanHud',
    weapon: 'border-amberHud/50 bg-amberHud/10 text-amberHud',
    fire: 'border-crimsonHud/50 bg-crimsonHud/10 text-crimsonHud',
  };

  const sensorBadges = [
    { label: 'RADAR', on: hasRadar },
    { label: 'TGP', on: aircraft.sensors?.hasTGP },
    { label: 'HMD', on: aircraft.sensors?.hasHMD },
    { label: 'IRST', on: aircraft.sensors?.hasIRST },
    { label: 'MAW', on: aircraft.sensors?.hasMAW },
    { label: 'CCIP', on: aircraft.sensors?.hasCCIP },
  ];
  const noCm = aircraft.sensors?.hasCM === false;

  const compact = overlayMode && overlayPreset === 'mini-hud';
  const keyH = compact ? 'h-6 text-[9px]' : 'h-9 text-[11px]';
  const botH = compact ? 'h-5 text-[8px]' : 'h-8 text-[10px]';

  return (
    <section
      className={`${
        compact ? 'col-span-7 p-2.5 gap-2' : 'xl:col-span-7 p-4 sm:p-5 gap-3.5'
      } hud-panel rounded-xl flex flex-col`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-borderhud/80 ${
          compact ? 'pb-1.5' : 'pb-3'
        }`}
      >
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[9px] font-mono text-cyanHud uppercase tracking-widest">
              Live Hardware Mapping
            </span>
            <div className="flex items-center gap-1">
              {sensorBadges.map((sb) => (
                <span
                  key={sb.label}
                  className={`px-1 py-0.5 rounded text-[8px] font-mono border ${
                    sb.on
                      ? 'bg-cyanHud/15 border-cyanHud/40 text-cyanHud font-bold'
                      : 'bg-slatebg border-borderhud/60 text-slate-600'
                  }`}
                >
                  {sb.label}
                </span>
              ))}
              {noCm && (
                <span className="px-1 py-0.5 rounded text-[8px] font-mono border bg-crimsonHud/15 border-crimsonHud/50 text-crimsonHud font-bold">
                  NO CM
                </span>
              )}
            </div>
          </div>
          {!overlayMode && (
            <h2 className="font-display font-bold text-lg text-white mt-0.5">
              {rig.diagramTitle}
            </h2>
          )}
        </div>

        {/* Color Legend */}
        <div
          className={`flex items-center font-mono flex-wrap ${
            compact ? 'gap-2 text-[9px]' : 'gap-3 text-[11px]'
          }`}
        >
          <span className="flex items-center gap-1 text-cyanHud">
            <span className="w-2 h-2 rounded-sm bg-cyanHud shadow-[0_0_6px_#00e5ff]" />
            Target/Radar
          </span>
          <span className="flex items-center gap-1 text-amberHud">
            <span className="w-2 h-2 rounded-sm bg-amberHud shadow-[0_0_6px_#ffb300]" />
            Weapon/Mode
          </span>
          <span className="flex items-center gap-1 text-crimsonHud">
            <span className="w-2 h-2 rounded-sm bg-crimsonHud shadow-[0_0_6px_#ff3d57]" />
            Lock/Fire
          </span>
        </div>
      </div>

      {/* Hardware Diagrams Container */}
      <div
        className={`grid ${
          compact ? 'grid-cols-12 gap-2' : 'grid-cols-1 md:grid-cols-12 gap-4'
        } items-center`}
      >
        {/* TACTICAL MOUSE SVG (4 cols) */}
        <div
          className={`${
            compact ? 'col-span-4 p-1.5' : 'md:col-span-4 p-3'
          } flex flex-col items-center justify-center bg-slatebg/75 rounded-xl border border-borderhud/70 relative`}
        >
          <div className="text-[9px] font-mono text-slate-500 uppercase tracking-widest mb-0.5 self-start">
            {rig.mouseLabel}
          </div>
          <svg
            viewBox="0 0 220 286"
            className={`w-full h-auto select-none ${compact ? 'max-w-[110px]' : 'max-w-[200px]'}`}
            aria-label="Tactical Mouse Keybind Diagram"
          >
            <path d="M110 2 L110 24" stroke="#243549" strokeWidth="4" strokeLinecap="round" />
            <path
              d="M62 42 C62 24, 158 24, 158 42 L166 135 C170 198, 160 266, 110 270 C62 266, 52 205, 56 142 L40 162 C32 170, 32 195, 44 210 L56 220"
              fill="#0c121b"
              stroke="#1d2c3e"
              strokeWidth="2"
            />
            <path
              d="M56 138 L36 160 C29 169, 30 194, 42 208 L58 220 L58 145 Z"
              fill="#101824"
              stroke="#1d2c3e"
              strokeWidth="1.5"
            />

            {/* LMB */}
            <path
              {...hoverHandlers('LMB')}
              className={keyClass('LMB', 'mouse-region')}
              d="M64 42 C64 28, 102 26, 104 28 L104 114 L58 114 Z"
            />
            <text
              x="80"
              y="78"
              textAnchor="middle"
              className="fill-slate-300 font-mono text-[11px] font-bold pointer-events-none"
            >
              LMB
            </text>

            {/* RMB */}
            <path
              {...hoverHandlers('RMB')}
              className={keyClass('RMB', 'mouse-region')}
              d="M116 28 C118 26, 156 28, 156 42 L162 114 L116 114 Z"
            />
            <text
              x="140"
              y="78"
              textAnchor="middle"
              className="fill-slate-300 font-mono text-[11px] font-bold pointer-events-none"
            >
              RMB
            </text>

            {/* MMB */}
            <rect
              {...hoverHandlers('MMB')}
              className={keyClass('MMB', 'mouse-region')}
              x="103"
              y="44"
              width="14"
              height="38"
              rx="6"
            />
            <text
              x="110"
              y="39"
              textAnchor="middle"
              className="fill-slate-400 font-mono text-[9px] font-bold pointer-events-none"
            >
              MMB
            </text>

            {/* Decorative DPI */}
            <rect
              x="106"
              y="90"
              width="8"
              height="10"
              rx="2"
              fill="#182230"
              stroke="#263649"
              strokeWidth="1"
            />
            <rect
              x="106"
              y="103"
              width="8"
              height="10"
              rx="2"
              fill="#182230"
              stroke="#263649"
              strokeWidth="1"
            />

            {/* M5 Forward Thumb */}
            <path
              {...hoverHandlers('M5')}
              className={keyClass('M5', 'mouse-region')}
              d="M51 98 L61 95 L61 132 L50 132 Z"
            />
            <text
              x="27"
              y="118"
              textAnchor="middle"
              className="fill-slate-400 font-mono text-[10px] font-bold pointer-events-none"
            >
              M5
            </text>
            <line x1="38" y1="115" x2="50" y2="115" stroke="#2a3d52" strokeWidth="1" />

            {/* M4 Back Thumb */}
            <path
              {...hoverHandlers('M4')}
              className={keyClass('M4', 'mouse-region')}
              d="M50 137 L61 137 L61 174 L51 172 Z"
            />
            <text
              x="27"
              y="158"
              textAnchor="middle"
              className="fill-slate-400 font-mono text-[10px] font-bold pointer-events-none"
            >
              M4
            </text>
            <line x1="38" y1="155" x2="50" y2="155" stroke="#2a3d52" strokeWidth="1" />

            {/* Optional 6th Thumb Paddle */}
            {rig.hasMousePaddle && (
              <>
                <path
                  {...hoverHandlers('CLUTCH')}
                  className={keyClass('CLUTCH', 'mouse-region')}
                  d="M40 72 L53 68 L53 93 L40 93 Z"
                />
                <text
                  x="20"
                  y="83"
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-[9px] font-bold pointer-events-none"
                >
                  PDL
                </text>
                <line x1="31" y1="80" x2="40" y2="80" stroke="#2a3d52" strokeWidth="1" />
              </>
            )}

            <path d="M62 122 Q110 132 158 122" fill="none" stroke="#1d2c3e" strokeWidth="1.5" />
            <circle
              cx="110"
              cy="208"
              r="14"
              fill="none"
              stroke="#1d2c3e"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
            <text
              x="110"
              y="211"
              textAnchor="middle"
              className="fill-slate-600 font-mono text-[9px] pointer-events-none"
            >
              {rig.hasMousePaddle ? '6-BTN' : '5-BTN'}
            </text>
          </svg>
        </div>

        {/* KEYBOARD CLUSTERS (8 cols) */}
        <div
          className={`${
            compact ? 'col-span-8 p-2 gap-1.5' : 'md:col-span-8 p-3.5 gap-3'
          } flex flex-col bg-slatebg/75 rounded-xl border border-borderhud/70`}
        >
          {!compact && (
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
                Left-Hand Combat Cluster
              </span>
              <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
                {rig.keyboardMode === 'tkl' ? 'TKL Alt-Radar Layer' : 'Numpad Radar'}
              </span>
            </div>
          )}

          <div
            className={`grid ${
              compact ? 'grid-cols-12 gap-2' : 'grid-cols-1 sm:grid-cols-12 gap-3'
            } items-end`}
          >
            {/* Left Hand Main Block (8 cols) */}
            <div
              className={`${
                compact ? 'col-span-8 space-y-1' : 'sm:col-span-8 space-y-1.5'
              } font-mono font-bold`}
            >
              <div className="grid grid-cols-6 gap-1">
                <div {...hoverHandlers('K_1')} className={keyClass('K_1', `keycap ${keyH} rounded-md flex items-center justify-center`)}>1</div>
                <div {...hoverHandlers('K_2')} className={keyClass('K_2', `keycap ${keyH} rounded-md flex items-center justify-center`)}>2</div>
                <div {...hoverHandlers('K_3')} className={keyClass('K_3', `keycap ${keyH} rounded-md flex items-center justify-center`)}>3</div>
                <div {...hoverHandlers('K_4')} className={keyClass('K_4', `keycap ${keyH} rounded-md flex items-center justify-center`)}>4</div>
                <div {...hoverHandlers('K_5')} className={keyClass('K_5', `keycap ${keyH} rounded-md flex items-center justify-center`)}>5</div>
                <div {...hoverHandlers('K_6')} className={keyClass('K_6', `keycap ${keyH} rounded-md flex items-center justify-center opacity-50`)}>6</div>
              </div>
              <div className="grid grid-cols-6 gap-1">
                <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-45`}>Q</div>
                <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-45`}>W</div>
                <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-45`}>E</div>
                <div {...hoverHandlers('K_R')} className={keyClass('K_R', `keycap ${keyH} rounded-md flex items-center justify-center`)}>R</div>
                <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-35`}>T</div>
                <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-35`}>Y</div>
              </div>
              <div className="grid grid-cols-6 gap-1">
                <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-45`}>A</div>
                <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-45`}>S</div>
                <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-45`}>D</div>
                <div {...hoverHandlers('K_F')} className={keyClass('K_F', `keycap ${keyH} rounded-md flex items-center justify-center opacity-50`)}>F</div>
                <div {...hoverHandlers('K_G')} className={keyClass('K_G', `keycap ${keyH} rounded-md flex items-center justify-center opacity-50`)}>G</div>
                <div {...hoverHandlers('K_L')} className={keyClass('K_L', `keycap ${keyH} rounded-md flex items-center justify-center`)}>L</div>
              </div>
              <div className="grid grid-cols-6 gap-1">
                <div {...hoverHandlers('K_Z')} className={keyClass('K_Z', `keycap ${keyH} rounded-md flex items-center justify-center opacity-50`)}>Z</div>
                <div {...hoverHandlers('K_X')} className={keyClass('K_X', `keycap ${keyH} rounded-md flex items-center justify-center`)}>X</div>
                <div {...hoverHandlers('K_C')} className={keyClass('K_C', `keycap ${keyH} rounded-md flex items-center justify-center opacity-50`)}>C</div>
                <div {...hoverHandlers('K_V')} className={keyClass('K_V', `keycap ${keyH} rounded-md flex items-center justify-center`)}>V</div>
                <div {...hoverHandlers('K_B')} className={keyClass('K_B', `keycap ${keyH} rounded-md flex items-center justify-center`)}>B</div>
                <div {...hoverHandlers('K_N')} className={keyClass('K_N', `keycap ${keyH} rounded-md flex items-center justify-center`)}>N</div>
              </div>
              <div className="grid grid-cols-6 gap-1">
                <div className={`keycap ${botH} rounded-md flex items-center justify-center opacity-35`}>
                  CTRL
                </div>
                <div
                  {...hoverHandlers('K_ALT')}
                  className={keyClass(
                    'K_ALT',
                    `keycap ${botH} rounded-md flex items-center justify-center col-span-2`
                  )}
                >
                  ALT
                </div>
                <div className={`keycap ${botH} rounded-md flex items-center justify-center col-span-3 opacity-35`}>
                  SPACE
                </div>
              </div>
            </div>

            {/* Right Radar Block: Numpad (Full-Size) OR Alt-Layer (TKL) + Radar-Aware Overlay */}
            <div
              className={`${
                compact ? 'col-span-4 pl-1.5 border-l' : 'sm:col-span-4 pl-0 sm:pl-2 sm:border-l'
              } relative border-borderhud/60`}
            >
              {rig.keyboardMode === 'tkl' ? (
                <div
                  className={`space-y-1 font-mono font-bold transition-opacity duration-200 ${
                    hasRadar ? '' : 'opacity-20'
                  }`}
                >
                  <div {...hoverHandlers('ALT+1')} className={keyClass('ALT+1', `keycap ${keyH} rounded-md flex items-center justify-center`)}>
                    ALT+1
                  </div>
                  <div {...hoverHandlers('ALT+2')} className={keyClass('ALT+2', `keycap ${keyH} rounded-md flex items-center justify-center`)}>
                    ALT+2
                  </div>
                  <div {...hoverHandlers('ALT+3')} className={keyClass('ALT+3', `keycap ${keyH} rounded-md flex items-center justify-center`)}>
                    ALT+3
                  </div>
                  <div {...hoverHandlers('ALT+4')} className={keyClass('ALT+4', `keycap ${keyH} rounded-md flex items-center justify-center`)}>
                    ALT+4
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <div {...hoverHandlers('ALT+5')} className={keyClass('ALT+5', `keycap ${botH} rounded-md flex items-center justify-center`)}>
                      A+5
                    </div>
                    <div {...hoverHandlers('ALT+R')} className={keyClass('ALT+R', `keycap ${botH} rounded-md flex items-center justify-center`)}>
                      A+R
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className={`space-y-1 font-mono font-bold transition-opacity duration-200 ${
                    hasRadar ? '' : 'opacity-20'
                  }`}
                >
                  <div className="grid grid-cols-3 gap-1">
                    <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-35`}>7</div>
                    <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-35`}>8</div>
                    <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-35`}>9</div>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <div {...hoverHandlers('NUM_4')} className={keyClass('NUM_4', `keycap ${keyH} rounded-md flex items-center justify-center`)}>4</div>
                    <div {...hoverHandlers('NUM_5')} className={keyClass('NUM_5', `keycap ${keyH} rounded-md flex items-center justify-center`)}>5</div>
                    <div className={`keycap ${keyH} rounded-md flex items-center justify-center opacity-35`}>6</div>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <div {...hoverHandlers('NUM_1')} className={keyClass('NUM_1', `keycap ${keyH} rounded-md flex items-center justify-center`)}>1</div>
                    <div {...hoverHandlers('NUM_2')} className={keyClass('NUM_2', `keycap ${keyH} rounded-md flex items-center justify-center`)}>2</div>
                    <div {...hoverHandlers('NUM_3')} className={keyClass('NUM_3', `keycap ${keyH} rounded-md flex items-center justify-center`)}>3</div>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <div
                      {...hoverHandlers('NUM_0')}
                      className={keyClass(
                        'NUM_0',
                        `keycap ${botH} rounded-md flex items-center justify-center col-span-2`
                      )}
                    >
                      NUM 0
                    </div>
                    <div className={`keycap ${botH} rounded-md flex items-center justify-center opacity-35`}>.</div>
                  </div>
                </div>
              )}

              {!hasRadar && (
                <div className="absolute inset-0 sm:left-1.5 flex items-center justify-center p-1 bg-slatebg/70 backdrop-blur-[1px] rounded-lg">
                  <div className="w-full text-center px-1.5 py-2 rounded-lg bg-amberHud/15 border border-amberHud/70 shadow-[0_0_12px_rgba(255,179,0,0.22)]">
                    <div className="text-[9px] font-mono font-bold text-amberHud tracking-wider leading-tight">
                      NO RADAR
                    </div>
                    <div className="text-[8px] font-mono text-amber-200/90 mt-0.5 leading-tight">
                      {aircraft.sensors?.sensorLabel || 'RWR / VISUAL'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ACTIVE BINDS LEGEND STRIP */}
      <div>
        {!compact && (
          <div className="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-2">
            Active Controls for Selected Weapon (Hover step or key to cross-highlight)
          </div>
        )}
        <div
          className={`grid ${
            compact ? 'grid-cols-3 gap-1' : 'grid-cols-2 sm:grid-cols-3 gap-2'
          }`}
        >
          {effectiveBinds.map((bind, idx) => {
            const cat = bind.category || 'target';
            const displayKey = getKeyToken(bind.keyId);
            const dimmed = expandedStepKeys && !expandedStepKeys.has(bind.keyId);
            return (
              <div
                key={`${bind.keyId}-${idx}`}
                onMouseEnter={() => onHoverKeyId?.(bind.keyId)}
                onMouseLeave={() => onHoverKeyId?.(null)}
                className={`flex items-center justify-between gap-1.5 rounded-lg border bg-slatebg/80 border-borderhud hover:border-cyanHud/50 transition ${
                  compact ? 'px-1.5 py-0.5' : 'px-2.5 py-1.5'
                } ${dimmed ? 'opacity-35' : ''}`}
              >
                <span className={`${compact ? 'text-[10px]' : 'text-xs'} text-slate-200 truncate`}>
                  {bind.label}
                </span>
                <kbd
                  className={`shrink-0 px-1 py-0.5 rounded border font-mono font-bold ${
                    compact ? 'text-[9px]' : 'text-[11px]'
                  } ${pillColors[cat]}`}
                >
                  {displayKey}
                </kbd>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
});
HardwareVisualizer.displayName = 'HardwareVisualizer';
