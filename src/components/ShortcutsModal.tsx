import React, { useState } from 'react';
import { DEFAULT_SHORTCUTS } from '../constants/hardwareKeys';
import type { ShortcutBindings } from '../types/tacDeck';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  shortcuts: ShortcutBindings;
  onSaveShortcuts: (bindings: ShortcutBindings) => Promise<void>;
}

const FIELDS: Array<{ key: keyof ShortcutBindings; label: string; desc: string }> = [
  { key: 'toggleVisibility', label: 'Show / Hide Kneeboard', desc: 'Works while War Thunder stays focused' },
  { key: 'toggleOverlay', label: 'Toggle HUD Overlay Mode', desc: 'Switch Full Hangar vs Minimal HUD' },
  { key: 'toggleClickThrough', label: 'Toggle Click-Through Lock', desc: 'Safety unlock from click-through mode' },
  { key: 'loadout1', label: 'Loadout Card 1', desc: 'Switch active loadout slot 1' },
  { key: 'loadout2', label: 'Loadout Card 2', desc: 'Switch active loadout slot 2' },
  { key: 'loadout3', label: 'Loadout Card 3', desc: 'Switch active loadout slot 3' },
  { key: 'loadout4', label: 'Loadout Card 4', desc: 'Switch active loadout slot 4' },
  { key: 'weaponPrev', label: 'Previous Weapon', desc: 'Cycle weapon selection backward' },
  { key: 'weaponNext', label: 'Next Weapon', desc: 'Cycle weapon selection forward' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({
  open,
  onClose,
  shortcuts,
  onSaveShortcuts,
}) => {
  const [draft, setDraft] = useState<ShortcutBindings>(shortcuts);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setDraft(shortcuts);
      setError(null);
    }
  }, [open, shortcuts]);

  if (!open) return null;

  const handleSave = async () => {
    setError(null);
    try {
      await onSaveShortcuts(draft);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6">
      <div className="hud-panel rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden border border-cyanHud/40">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderhud bg-panel2">
          <h3 className="font-display font-bold text-lg text-white tracking-wide">
            GLOBAL HOTKEYS (IN-FLIGHT // NO ALT-TAB)
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slatebg transition"
          >
            ✕
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
          <p className="text-xs text-slate-300">
            Use Tauri global accelerator format (e.g.{' '}
            <code className="text-cyanHud font-mono">CommandOrControl+Shift+K</code>).{' '}
            <code className="text-amberHud font-mono">CommandOrControl</code> maps to{' '}
            <code className="font-mono">Cmd</code> on macOS and{' '}
            <code className="font-mono">Ctrl</code> on Windows.
          </p>

          {error && (
            <div className="p-2.5 rounded-lg bg-crimsonHud/15 border border-crimsonHud/50 text-xs font-mono text-crimsonHud">
              {error}
            </div>
          )}

          <div className="space-y-2">
            {FIELDS.map((f) => (
              <div
                key={f.key}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slatebg/60 border border-borderhud rounded-lg p-2.5"
              >
                <div className="sm:col-span-6">
                  <div className="text-xs font-mono font-bold text-white">{f.label}</div>
                  <div className="text-[11px] text-slate-400">{f.desc}</div>
                </div>
                <input
                  type="text"
                  value={draft[f.key]}
                  onChange={(e) => setDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                  className="sm:col-span-6 bg-panel border border-borderhud rounded-md px-2.5 py-1.5 text-xs font-mono text-cyanHud focus:outline-none focus:border-cyanHud"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-borderhud bg-panel2">
          <button
            onClick={() => setDraft({ ...DEFAULT_SHORTCUTS })}
            className="px-3 py-1.5 rounded-lg bg-panel border border-borderhud text-amberHud text-xs font-mono hover:border-amberHud"
          >
            Reset Default Combos
          </button>
          <button
            onClick={() => void handleSave()}
            className="px-4 py-1.5 rounded-lg bg-cyanHud text-slatebg font-mono font-bold text-xs hover:bg-cyan-300 transition"
          >
            Save & Register Hotkeys
          </button>
        </div>
      </div>
    </div>
  );
};
