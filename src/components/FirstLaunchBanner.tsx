import React from 'react';
import { RIG_PRESETS, type RigPresetId } from '../constants/rigPresets';

interface FirstLaunchBannerProps {
  currentRig: RigPresetId;
  telemetryConnected: boolean;
  onSelectRig: (rig: RigPresetId) => void;
  onDismiss: () => void;
}

export const FirstLaunchBanner: React.FC<FirstLaunchBannerProps> = React.memo(({
  currentRig,
  telemetryConnected,
  onSelectRig,
  onDismiss,
}) => {
  return (
    <div className="hud-panel rounded-xl px-3.5 py-2.5 border-cyanHud/40 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 flex-wrap">
        <span className="px-2 py-0.5 rounded bg-cyanHud/15 border border-cyanHud/40 text-[10px] font-mono font-bold text-cyanHud uppercase">
          QUICK SETUP
        </span>
        <span className="text-xs text-slate-200">
          Pick your desk hardware preset (updates all 406 jets &amp; diagrams):
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(Object.values(RIG_PRESETS) as Array<(typeof RIG_PRESETS)['6btn_full']>).map((rig) => (
            <button
              key={rig.id}
              onClick={() => onSelectRig(rig.id)}
              className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition ${
                currentRig === rig.id
                  ? 'hud-glow-cyan font-bold'
                  : 'bg-panel2 border-borderhud text-slate-300 hover:border-cyanHud'
              }`}
            >
              {rig.name}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span
          className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
            telemetryConnected
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              : 'border-borderhud bg-panel2 text-slate-400'
          }`}
        >
          {telemetryConnected ? '8111 ONLINE' : '8111 READY'}
        </span>
        <button
          onClick={onDismiss}
          className="px-2 py-1 rounded-md bg-panel2 border border-borderhud text-[11px] font-mono text-slate-400 hover:text-white"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
});
FirstLaunchBanner.displayName = 'FirstLaunchBanner';
