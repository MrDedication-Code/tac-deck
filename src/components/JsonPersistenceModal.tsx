import React, { useState } from 'react';
import type { UserProfile } from '../types/tacDeck';
import { sanitizeUserOverrides } from '../utils/tacDeckData';

interface JsonPersistenceModalProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  profilePath: string | null;
  onImportJson: (raw: string) => void;
  onResetDefaults: () => void;
  onNotify: (msg: string, type?: 'cyan' | 'amber' | 'crimson') => void;
}

export const JsonPersistenceModal: React.FC<JsonPersistenceModalProps> = ({
  open,
  onClose,
  userProfile,
  profilePath,
  onImportJson,
  onResetDefaults,
  onNotify,
}) => {
  const [text, setText] = useState('');
  const [resetArmed, setResetArmed] = useState(false);

  React.useEffect(() => {
    if (open) {
      setText(JSON.stringify(sanitizeUserOverrides(userProfile), null, 2));
      setResetArmed(false);
    }
  }, [open, userProfile]);

  if (!open) return null;

  const handleDownload = () => {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tac-deck-user-overrides.json';
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Exported tac-deck-user-overrides.json');
  };

  const handleImport = () => {
    try {
      onImportJson(text);
      onClose();
    } catch (e) {
      onNotify('Invalid JSON: ' + (e instanceof Error ? e.message : String(e)), 'crimson');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Copied profile JSON to clipboard');
    } catch {
      onNotify('Select text and press Ctrl/Cmd+C', 'amber');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6">
      <div className="hud-panel rounded-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden border border-cyanHud/40">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-borderhud bg-panel2">
          <h3 className="font-display font-bold text-lg text-white tracking-wide">
            LOCAL DISK PERSISTENCE // IMPORT & EXPORT JSON
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slatebg transition"
          >
            ✕
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
          <div className="rounded-lg bg-slatebg/80 border border-borderhud px-3 py-2 text-xs font-mono text-slate-300">
            <span className="text-cyanHud">Local Profile Path:</span>{' '}
            <span>{profilePath ?? 'Browser localStorage fallback (run via Tauri for native disk file)'}</span>
          </div>
          <p className="text-xs text-slate-300">
            Backup or share your favorites, custom aircraft loadouts, and keybind profile. Paste valid
            JSON below to import.
          </p>
          <textarea
            rows={14}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full bg-slatebg border border-borderhud rounded-lg p-3 text-xs font-mono text-cyanHud/90 focus:outline-none focus:border-cyanHud"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => void handleCopy()}
                className="px-3 py-1.5 rounded-lg bg-cyanHud/15 border border-cyanHud/50 text-cyanHud hover:bg-cyanHud/25 text-xs font-mono transition"
              >
                Copy JSON
              </button>
              <button
                onClick={handleDownload}
                className="px-3 py-1.5 rounded-lg bg-panel border border-borderhud hover:border-cyanHud text-slate-200 text-xs font-mono transition"
              >
                Export .json
              </button>
              <button
                onClick={handleImport}
                className="px-3 py-1.5 rounded-lg bg-amberHud/15 border border-amberHud/50 text-amberHud hover:bg-amberHud/25 text-xs font-mono transition"
              >
                Import Pasted JSON
              </button>
            </div>
            <button
              onClick={() => {
                if (!resetArmed) {
                  setResetArmed(true);
                  return;
                }
                onResetDefaults();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-panel border border-crimsonHud/50 text-crimsonHud hover:bg-crimsonHud/15 text-xs font-mono transition"
            >
              {resetArmed ? 'Click Again to Confirm Reset' : 'Reset to Defaults'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
