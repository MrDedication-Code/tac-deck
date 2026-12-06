import React from 'react';
import { HARDWARE_KEYS_BY_ID } from '../constants/hardwareKeys';
import {
  extractStepKeyIds,
  type RigPresetId,
  type SemanticSlotId,
} from '../constants/rigPresets';
import type { OverlayPreset, Weapon } from '../types/tacDeck';

export function renderStepTokens(text: string): React.ReactNode[] {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      const key = part.slice(1, -1);
      const k = key.toUpperCase();
      let cls = 'bg-cyanHud/15 border-cyanHud/50 text-cyanHud';
      if (['M4', 'M5', 'R', 'LMB', 'CLUTCH', 'PADDLE'].includes(k)) {
        cls = 'bg-crimsonHud/15 border-crimsonHud/50 text-crimsonHud';
      } else if (['1', '2', '3', 'B', 'ALT+X'].includes(k)) {
        cls = 'bg-amberHud/15 border-amberHud/50 text-amberHud';
      }
      return (
        <kbd
          key={idx}
          className={`inline-block px-1.5 py-0.5 mx-0.5 rounded border font-mono text-[10px] font-bold leading-none ${cls}`}
        >
          {key}
        </kbd>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function stepMatchesHoveredKey(stepKeys: string[], hoveredKeyId: string | null): boolean {
  if (!hoveredKeyId) return false;
  if (stepKeys.includes(hoveredKeyId)) return true;
  return stepKeys.some((sk) => {
    const hw = HARDWARE_KEYS_BY_ID[sk];
    return hw?.keys ? hw.keys.includes(hoveredKeyId) : false;
  });
}

interface WeaponProcedureCardProps {
  weapon: Weapon | null;
  overlayMode: boolean;
  overlayPreset?: OverlayPreset;
  rigPreset: RigPresetId;
  slotOverrides?: Partial<Record<SemanticSlotId, string>>;
  hoveredKeyId?: string | null;
  onHoverStepKeys?: (keys: string[] | null) => void;
}

export const WeaponProcedureCard: React.FC<WeaponProcedureCardProps> = React.memo(({
  weapon,
  overlayMode,
  overlayPreset = 'mini-hud',
  rigPreset,
  slotOverrides,
  hoveredKeyId = null,
  onHoverStepKeys,
}) => {
  if (!weapon) {
    return (
      <section
        className={`${
          overlayMode ? 'col-span-5' : 'xl:col-span-5'
        } hud-panel rounded-xl p-4 text-sm font-mono text-slate-400`}
      >
        No weapon selected for this preset.
      </section>
    );
  }

  const compact = overlayMode && overlayPreset === 'mini-hud';

  return (
    <section
      className={`${
        compact ? 'col-span-5 p-2.5 gap-2' : 'xl:col-span-5 p-4 sm:p-5 gap-3.5'
      } hud-panel rounded-xl flex flex-col`}
    >
      <div
        className={`flex items-start justify-between gap-2 border-b border-borderhud/80 ${
          compact ? 'pb-1.5' : 'pb-3'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyanHud/15 border border-cyanHud/40 text-cyanHud uppercase">
              {weapon.category || 'ORDNANCE'}
            </span>
            <span className="text-[9px] font-mono text-slate-400 uppercase truncate">
              {weapon.guidance}
            </span>
          </div>
          <h2
            className={`font-display font-bold text-white truncate ${
              compact ? 'text-sm mt-0.5' : 'text-lg sm:text-xl mt-1'
            }`}
          >
            {weapon.name}
          </h2>
        </div>
        <div className="text-right shrink-0 space-y-0.5">
          <div
            className={`font-mono rounded bg-slatebg border border-borderhud text-cyanHud ${
              compact ? 'text-[10px] px-1.5 py-0.5' : 'text-xs px-2.5 py-1 rounded-lg'
            }`}
          >
            {weapon.envelope || 'STANDARD'}
          </div>
          {!compact && weapon.mass && (
            <div className="font-mono text-[11px] text-slate-400">Mass: {weapon.mass}</div>
          )}
        </div>
      </div>

      {/* Step-by-Step Employment Flow (Interactive Hover Training) */}
      <div className={compact ? 'space-y-1' : 'space-y-2'}>
        {weapon.steps.map((step, idx) => {
          const stepKeys = extractStepKeyIds(step, rigPreset, slotOverrides);
          const matchedKey = stepMatchesHoveredKey(stepKeys, hoveredKeyId);
          return (
            <div
              key={idx}
              onMouseEnter={() => onHoverStepKeys?.(stepKeys.length ? stepKeys : null)}
              onMouseLeave={() => onHoverStepKeys?.(null)}
              className={`flex items-start rounded-lg border transition ${
                compact ? 'gap-2 p-1.5' : 'gap-3 p-2.5'
              } ${
                matchedKey
                  ? 'bg-cyanHud/15 border-cyanHud shadow-[0_0_12px_rgba(0,229,255,0.28)]'
                  : 'bg-slatebg/70 border-borderhud/70 hover:border-cyanHud/50'
              }`}
            >
              <span
                className={`shrink-0 rounded bg-cyanHud/15 border border-cyanHud/40 text-cyanHud font-mono font-bold flex items-center justify-center ${
                  compact ? 'w-4 h-4 text-[10px]' : 'w-6 h-6 text-xs rounded-md'
                }`}
              >
                {idx + 1}
              </span>
              <p
                className={`text-slate-200 ${
                  compact ? 'text-[11px] leading-snug' : 'text-xs sm:text-sm leading-relaxed pt-0.5'
                }`}
              >
                {renderStepTokens(step)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Tactical Note / Nuclear Escalation Quirk (Hangar Only) */}
      {weapon.note && weapon.note.trim() && !overlayMode && (
        <div className="rounded-lg bg-amberHud/10 border border-amberHud/40 p-3.5 flex gap-3 items-start">
          <div className="mt-0.5 text-amberHud shrink-0">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <div>
            <div className="text-[11px] font-mono font-bold text-amberHud uppercase tracking-wider mb-0.5">
              Nuclear Escalation Note
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {renderStepTokens(weapon.note)}
            </p>
          </div>
        </div>
      )}
    </section>
  );
});
WeaponProcedureCard.displayName = 'WeaponProcedureCard';
