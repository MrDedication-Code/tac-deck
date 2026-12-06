# TAC-DECK // War Thunder Tactical Kneeboard

A native cross-platform **Tauri v2** tactical kneeboard for **War Thunder** covering **406 playable Nuclear Escalation aircraft (Ranks V–IX, BR ≥ 8.7)** across all 10 nations.

## Key Features
- **Live Telemetry Auto-Detection**: Polls War Thunder's local telemetry (`http://127.0.0.1:8111/indicators` & `/state`) to auto-switch to the spawned aircraft, track IAS/Mach/Altitude/Fuel, and trigger **BINGO** fuel alerts (`<= 20%`).
- **In-Flight HUD Overlay Mode**: Frameless, always-on-top, semi-transparent kneeboard (`Mini HUD` & `Slim Strip`) with click-through toggle and corner snapping.
- **Global Hotkeys**: Control kneeboard visibility (`Ctrl/Cmd+Shift+K`), overlay mode (`Ctrl/Cmd+Shift+O`), click-through (`Ctrl/Cmd+Shift+C`), loadouts (`1–4`), and active weapons (`Q/E`) without Alt-Tabbing.
- **Dynamic Hardware Rig Visualizer & `controls.blk` Importer**: Highlights exact mouse/keyboard keybinds for the active weapon step, adapts to radar-less aircraft (e.g. Harrier GR.7, A-10, Su-25), and imports your exported War Thunder `controls.blk`.
- **Android Second-Screen Sync**: Point your phone/tablet at your PC's LAN IP (`<PC_IP>:8111`) inside **Rig & Controls** for a dedicated kneeboard display over Wi-Fi.

---

## Installing from GitHub Releases

Download the latest installers from your repository's **Releases** page:

### Windows (`.exe` / `.msi`)
1. Download `TAC-DECK_<version>_x64-setup.exe` (or `.msi`).
2. Run the installer. If Windows SmartScreen flags the unsigned binary, click **More info → Run anyway**.

### macOS (Universal `.dmg`)
1. Download `TAC-DECK_<version>_universal.dmg` and drag **TAC-DECK.app** into **Applications**.
2. Because the build is unsigned, remove the Gatekeeper quarantine flag once before first launch:
   ```bash
   xattr -cr /Applications/TAC-DECK.app
   ```

### Android (`.apk`)
1. Download `TAC-DECK_<version>_android-arm64.apk` on your Android device and allow installation from your browser/file manager if prompted.
2. Open **Rig & Controls** in TAC-DECK and set the telemetry host to your gaming PC's LAN IP (for example `192.168.1.50:8111`).

---

## Publishing a Release (GitHub Actions)

The release workflow in [`.github/workflows/release.yml`](.github/workflows/release.yml) automatically builds **Windows**, **macOS Universal**, and **Android** installers and attaches them to a GitHub Release whenever a `v*` tag is pushed (or triggered manually via **Actions → Release → Run workflow**).

To publish `v0.1.0` from this folder:

```bash
# 1. Authenticate GitHub CLI
gh auth login

# 2. Create the GitHub repo and push main
gh repo create tac-deck --public --source=. --remote=origin --push

# 3. Tag and push v0.1.0 to start the multi-platform release build
git tag v0.1.0 && git push origin v0.1.0
```

Once the workflow finishes (~5–10 minutes), your shareable download page will be live at `https://github.com/<your-username>/tac-deck/releases`.

---

## Local Development

```bash
# Run in desktop dev mode
npm run tauri dev

# Build a local desktop bundle (.dmg/.app on macOS)
npm run tauri build

# Run frontend tests & typecheck/build
npm run test && npm run build

# Refresh aircraft & weapon data from gszabi99/War-Thunder-Datamine
npm run sync:all
```
