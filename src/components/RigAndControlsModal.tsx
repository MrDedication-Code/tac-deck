import React, { useRef, useState } from 'react';
import { HARDWARE_KEYS } from '../constants/hardwareKeys';
import {
  CONTROL_SLOTS,
  getKeyToken,
  resolveSlotKey,
  RIG_PRESETS,
  type RigPresetId,
  type SemanticSlotId,
} from '../constants/rigPresets';
import { parseWarThunderControlsBlk } from '../utils/controlsBlkParser';

interface RigAndControlsModalProps {
  open: boolean;
  onClose: () => void;
  rigPreset: RigPresetId;
  slotOverrides: Partial<Record<SemanticSlotId, string>>;
  telemetryHost: string;
  autoOverlayOnSpawn: boolean;
  showFlightStrip: boolean;
  audioCuesEnabled: boolean;
  onSave: (patch: {
    rigPreset: RigPresetId;
    slotOverrides: Partial<Record<SemanticSlotId, string>>;
    telemetryHost: string;
    autoOverlayOnSpawn: boolean;
    showFlightStrip: boolean;
    audioCuesEnabled: boolean;
  }) => Promise<void>;
  onNotify: (msg: string, type?: 'cyan' | 'amber' | 'crimson') => void;
}

export const RigAndControlsModal: React.FC<RigAndControlsModalProps> = ({
  open,
  onClose,
  rigPreset,
  slotOverrides,
  telemetryHost,
  autoOverlayOnSpawn,
  showFlightStrip,
  audioCuesEnabled,
  onSave,
  onNotify,
}) => {
  const [draftRig, setDraftRig] = useState<RigPresetId>(rigPreset);
  const [draftOverrides, setDraftOverrides] =
    useState<Partial<Record<SemanticSlotId, string>>>(slotOverrides);
  const [draftHost, setDraftHost] = useState(telemetryHost);
  const [draftAutoOverlay, setDraftAutoOverlay] = useState(autoOverlayOnSpawn);
  const [draftFlightStrip, setDraftFlightStrip] = useState(showFlightStrip);
  const [draftAudioCues, setDraftAudioCues] = useState(audioCuesEnabled);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setDraftRig(rigPreset);
      setDraftOverrides({ ...slotOverrides });
      setDraftHost(telemetryHost);
      setDraftAutoOverlay(autoOverlayOnSpawn);
      setDraftFlightStrip(showFlightStrip);
      setDraftAudioCues(audioCuesEnabled);
    }
  }, [
    open,
    rigPreset,
    slotOverrides,
    telemetryHost,
    autoOverlayOnSpawn,
    showFlightStrip,
    audioCuesEnabled,
  ]);

  if (!open) return null;

  const handleImportBlk = async (file: File) => {
    const text = await file.text();
    const res = parseWarThunderControlsBlk(text);
    if (res.matchedCount === 0) {
      onNotify('No matching War Thunder hotkeys found in .blk file', 'amber');
      return;
    }
    setDraftOverrides((prev) => ({ ...prev, ...res.overrides }));
    onNotify(`Imported ${res.matchedCount} War Thunder control binds from ${file.name}`, 'cyan');
  };

  const handleSave = async () => {
    await onSave({
      rigPreset: draftRig,
      slotOverrides: draftOverrides,
      telemetryHost: draftHost.trim() || '127.0.0.1:8111',
      autoOverlayOnSpawn: draftAutoOverlay,
      showFlightStrip: draftFlightStrip,
      audioCuesEnabled: draftAudioCues,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6">
      <div className="hud-panel rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-cyanHud/40">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderhud bg-panel2">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-cyanHud shadow-[0_0_8px_#00e5ff]" />
            <h3 className="font-display font-bold text-lg text-white tracking-wide">
              HARDWARE RIG PRESETS, CONTROL REMAPPER &amp; TELEMETRY
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slatebg transition"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* 1. Hardware Rig Presets */}
          <div className="space-y-2">
            <div className="text-xs font-mono text-cyanHud uppercase tracking-wider">
              1. Hardware Rig Preset (Brand-Neutral)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {(Object.values(RIG_PRESETS) as Array<(typeof RIG_PRESETS)['6btn_full']>).map(
                (preset) => {
                  const active = draftRig === preset.id;
                  return (
                    <button
                      key={preset.id}
                      onClick={() => {
                        setDraftRig(preset.id);
                        setDraftOverrides({});
                      }}
                      className={`text-left p-3 rounded-xl border transition ${
                        active
                          ? 'hud-glow-cyan'
                          : 'bg-slatebg/70 border-borderhud text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="text-xs font-mono font-bold">{preset.name}</div>
                      <div className="text-[11px] text-slate-400 mt-1">{preset.subtitle}</div>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* 2. Telemetry Host, Spawn Automation & Audio Cues */}
          <div className="space-y-2">
            <div className="text-xs font-mono text-amberHud uppercase tracking-wider">
              2. War Thunder 8111 Telemetry, Overlay &amp; Audio
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slatebg/60 p-3.5 rounded-xl border border-borderhud">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Telemetry Host (PC or LAN IP)
                </label>
                <input
                  type="text"
                  value={draftHost}
                  onChange={(e) => setDraftHost(e.target.value)}
                  placeholder="127.0.0.1:8111"
                  className="w-full bg-panel border border-borderhud rounded-lg px-2.5 py-1.5 text-xs font-mono text-cyanHud focus:outline-none focus:border-cyanHud"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer bg-panel border border-borderhud rounded-lg px-3 py-2">
                <input
                  type="checkbox"
                  checked={draftAutoOverlay}
                  onChange={(e) => setDraftAutoOverlay(e.target.checked)}
                  className="accent-cyanHud w-4 h-4 shrink-0"
                />
                <div>
                  <div className="text-xs font-mono text-white">Auto-Overlay on Spawn</div>
                  <div className="text-[10px] text-slate-400">Pop HUD on spawn / return after</div>
                </div>
              </label>

              <label className="flex items-center gap-2 cursor-pointer bg-panel border border-borderhud rounded-lg px-3 py-2">
                <input
                  type="checkbox"
                  checked={draftFlightStrip}
                  onChange={(e) => setDraftFlightStrip(e.target.checked)}
                  className="accent-cyanHud w-4 h-4 shrink-0"
                />
                <div>
                  <div className="text-xs font-mono text-white">Live Flight &amp; BINGO</div>
                  <div className="text-[10px] text-slate-400">IAS, Mach, Alt &amp; 20% Fuel alert</div>
                </div>
              </label>

              <label className="flex items-center gap-2 cursor-pointer bg-panel border border-borderhud rounded-lg px-3 py-2">
                <input
                  type="checkbox"
                  checked={draftAudioCues}
                  onChange={(e) => setDraftAudioCues(e.target.checked)}
                  className="accent-cyanHud w-4 h-4 shrink-0"
                />
                <div>
                  <div className="text-xs font-mono text-white">Tactical Audio Cues</div>
                  <div className="text-[10px] text-slate-400">Chime on spawn lock &amp; BINGO</div>
                </div>
              </label>
            </div>
          </div>

          {/* 3. Semantic Control Slot Remapper + controls.blk Import */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono text-cyanHud uppercase tracking-wider">
                3. Semantic Control Remapper (Updates All 406 Jets &amp; SVG Map)
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".blk,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportBlk(f);
                    e.target.value = '';
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1 rounded bg-cyanHud/15 border border-cyanHud/50 text-[11px] font-mono text-cyanHud hover:bg-cyanHud/25"
                >
                  Import WT controls.blk
                </button>
                <button
                  onClick={() => setDraftOverrides({})}
                  className="px-2.5 py-1 rounded bg-panel border border-borderhud text-[11px] font-mono text-amberHud hover:border-amberHud"
                >
                  Reset to Preset Defaults
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
              {CONTROL_SLOTS.map((slot) => {
                const currentKey = resolveSlotKey(slot.slotId, draftRig, draftOverrides);
                const isOverridden = Boolean(draftOverrides[slot.slotId]);
                return (
                  <div
                    key={slot.slotId}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                      isOverridden
                        ? 'bg-amberHud/10 border-amberHud/50'
                        : 'bg-slatebg/70 border-borderhud'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-slate-200 truncate">{slot.label}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Token: [{getKeyToken(currentKey)}]
                      </div>
                    </div>
                    <select
                      value={currentKey}
                      onChange={(e) =>
                        setDraftOverrides((prev) => ({
                          ...prev,
                          [slot.slotId]: e.target.value,
                        }))
                      }
                      className="bg-panel border border-borderhud rounded px-2 py-1 text-xs font-mono text-cyanHud focus:outline-none focus:border-cyanHud max-w-[165px]"
                    >
                      {HARDWARE_KEYS.map((hk) => (
                        <option key={hk.id} value={hk.id}>
                          {hk.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-borderhud bg-panel2">
          <span className="text-xs font-mono text-slate-400">
            Changes immediately update attack step key chips and diagram highlights.
          </span>
          <button
            onClick={() => void handleSave()}
            className="px-4 py-1.5 rounded-lg bg-cyanHud text-slatebg font-mono font-bold text-xs hover:bg-cyan-300 transition"
          >
            Save Rig &amp; Telemetry Settings
          </button>
        </div>
      </div>
    </div>
  );
};
