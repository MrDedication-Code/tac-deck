#!/usr/bin/env python3
"""
TAC-DECK Datamine Sync Pipeline
Pulls Rank VII+ aircraft and ordnance metadata from gszabi99/War-Thunder-Datamine
and generates src/data/aircraft.json + updates src/data/weapons_db.json.

Usage:
  python3 scripts/sync_datamine.py --nation britain
  python3 scripts/sync_datamine.py --nation britain,sweden
  python3 scripts/sync_datamine.py --all
"""

import argparse
import csv
import io
import json
import re
import threading
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

BASE_URL = "https://raw.githubusercontent.com/gszabi99/War-Thunder-Datamine/master"
ROOT_DIR = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT_DIR / "scripts" / ".cache"
DATA_DIR = ROOT_DIR / "src" / "data"
AIRCRAFT_OUT = DATA_DIR / "aircraft.json"
WEAPONS_DB_PATH = DATA_DIR / "weapons_db.json"

ALL_NATIONS = [
    "usa",
    "germany",
    "ussr",
    "britain",
    "japan",
    "china",
    "italy",
    "france",
    "sweden",
    "israel",
]

NATION_META = {
    "usa": {"code": "US", "label": "USA"},
    "germany": {"code": "DE", "label": "Germany"},
    "ussr": {"code": "SU", "label": "USSR"},
    "britain": {"code": "UK", "label": "Great Britain"},
    "japan": {"code": "JP", "label": "Japan"},
    "china": {"code": "CN", "label": "China"},
    "italy": {"code": "IT", "label": "Italy"},
    "france": {"code": "FR", "label": "France"},
    "sweden": {"code": "SE", "label": "Sweden"},
    "israel": {"code": "IL", "label": "Israel"},
}

LEADING_SYMBOL_RE = re.compile(r"^[\u2400-\u27ff\u2b00-\u2bff\u200b\ue000-\uf8ff▄◔␗◊⋠\s]+")

_CACHE_LOCK = threading.Lock()


def fetch_cached_text(rel_path: str, refresh: bool = False) -> Optional[str]:
    """Fetch a file from War-Thunder-Datamine with local disk caching."""
    cache_path = CACHE_DIR / rel_path
    if cache_path.exists() and not refresh:
        return cache_path.read_text(encoding="utf-8", errors="replace")

    url = f"{BASE_URL}/{rel_path}"
    req = urllib.request.Request(url, headers={"User-Agent": "TAC-DECK-Sync/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            text = resp.read().decode("utf-8", errors="replace")
        with _CACHE_LOCK:
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            cache_path.write_text(text, encoding="utf-8")
        return text
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return None
        raise


def fetch_cached_json(rel_path: str, refresh: bool = False) -> Optional[Dict[str, Any]]:
    text = fetch_cached_text(rel_path, refresh=refresh)
    if text is None:
        return None
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return None


def economic_rank_to_br(er: int) -> float:
    return round(1.0 + (er // 3) + (0.0, 0.3, 0.7)[er % 3], 1)


def parse_lang_csv(csv_text: str) -> Dict[str, str]:
    out: Dict[str, str] = {}
    reader = csv.reader(io.StringIO(csv_text), delimiter=";", quotechar='"')
    for row in reader:
        if len(row) >= 2:
            out[row[0]] = row[1]
    return out


def clean_display_name(raw: str) -> str:
    cleaned = raw.replace("\u200b", "").strip()
    # Strip any leading Gaijin nation/subtree Unicode glyphs without dropping ASCII digits/letters
    idx = 0
    while idx < len(cleaned) and (ord(cleaned[idx]) > 127 or cleaned[idx].isspace()):
        idx += 1
    cleaned = cleaned[idx:].strip()
    return cleaned or raw.strip()


def format_fallback_weapon_name(wid: str) -> str:
    """Turn raw datamine weapon IDs like su_490l_mig_21_bison or cannonaden_mk4 into clean titles."""
    w = wid.lower()
    if "drop_tank" in w or "gal_" in w or "baydoor_tank" in w or re.search(r"^\w+_\d+l_", w) or w.endswith("_tank"):
        if "baydoor" in w:
            return "Baydoor Drop Tank"
        m = re.search(r"(\d+)\s*(l|gal)", w)
        if m:
            unit = "L" if m.group(2) == "l" else " gal"
            return f"{m.group(1)}{unit} Drop Tank"
        return "External Drop Tank"
    if w.startswith("cannon"):
        rest = re.sub(r"^cannon_?", "", w).replace("_", " ").upper()
        return f"{rest} Gunpod"
    # Clean common container / rocket pod / launcher tokens
    stripped = re.sub(r"^(us|uk|su|swd|sw|fr|de|jp|cn|it|il|ca|gr)_", "", w)
    stripped = stripped.replace("wafar_", "").replace("matra_type_155_", "Matra 155 ")
    parts = [p for p in stripped.split("_") if p]
    formatted = " ".join(
        p.upper() if re.search(r"\d", p) or len(p) <= 3 else p.capitalize()
        for p in parts
    )
    return formatted


def compute_tier_score(wid: str, role_tag: str, name: str) -> int:
    """Deterministic modernity/effectiveness score for sorting candidate weapons within a role."""
    w = wid.lower()
    n = name.lower()
    score = 50
    # High-priority modern AAMs
    if any(t in w for t in ("aim_120d", "aim-120d", "r_77_1", "r_77m", "meteor", "mica", "aam_4b", "pl_15", "pl_12", "derby_er", "python_5")):
        score += 45
    elif any(t in w for t in ("aim_120c", "aim_9x", "r_77", "r_73", "r_74", "asraam", "iris_t", "magic_2", "pl_8", "pl_10", "aam_3", "aam_5", "rb_99", "python_4", "aim9m")):
        score += 35
    elif any(t in w for t in ("aim_120b", "aim_120a", "r_darter", "derby", "r_27er", "r_27et", "aim_7m", "aim_7p", "supertemp")):
        score += 25
    elif any(t in w for t in ("aim_9l", "r_60m", "r_27t", "r_27r", "aim_7f", "skyflash")):
        score += 15
    elif any(t in w for t in ("aim_9e", "aim_9b", "aim_9j", "r_60", "r_3s", "r_13m")):
        score += 5

    # High-priority A2G precision
    if role_tag == "sead_glide" or "gbu_39" in w or "gbu_53" in w or "spice" in w:
        score += 45
    elif role_tag == "arm_sead" or any(t in w for t in ("alarm", "agm_88", "kh_31p")):
        score += 42
    elif any(t in w for t in ("kh_38mt", "kh_38ml", "brimstone", "aasm", "jdam_er", "paveway_4", "epaveway", "agm_65g", "gbu_64", "gbu_62", "gbu_54")):
        score += 38
    elif any(t in w for t in ("agm_65d", "pgm_", "kab_500kr", "kab_1500", "kh_29te", "kh_29t", "gbu_49", "gbu_32", "gbu_31")):
        score += 26
    elif any(t in w for t in ("gbu_24", "gbu_16", "gbu_12", "gbu_10", "agm_65b", "agm_65e")):
        score += 16

    elif role_tag in ("agm_mclos", "agm_saclos", "aam_saclos"):
        score += 12
    elif role_tag == "aam_ir_rear":
        score -= 5

    # Prefer thermal/IIR over TV/optical, and larger caliber retarded bombs
    if "iir" in n or "thermal" in n:
        score += 8
    if "1000" in n or "fab_500" in w or "mk_83" in w:
        score += 6
    if "bol" in w:
        score += 10
    return score


def collect_shop_units(node: Any, out: Set[str]) -> None:
    if isinstance(node, dict):
        for k, v in node.items():
            if isinstance(v, dict) and (
                "rank" in v
                or "reqAir" in v
                or "gift" in v
                or "event" in v
                or "marketplaceItemdefId" in v
                or "showOnlyWhenBought" in v
            ):
                if k not in ("range", "image") and not k.endswith("_group"):
                    out.add(k)
            collect_shop_units(v, out)
    elif isinstance(node, list):
        for item in node:
            collect_shop_units(item, out)


def normalize_list(val: Any) -> List[Any]:
    if val is None:
        return []
    if isinstance(val, list):
        return val
    return [val]


def to_datamine_blkx_path(blk_ref: str) -> str:
    """Convert internal gamedata/*.blk references into lowercase datamine .blkx paths."""
    p = blk_ref.strip().replace("\\", "/").lower()
    if p.endswith(".blk"):
        p = p[:-4] + ".blkx"
    elif not p.endswith(".blkx"):
        p = p + ".blkx"
    if not p.startswith("aces.vromfs.bin_u/"):
        p = f"aces.vromfs.bin_u/{p}"
    return p


def extract_weapon_blks(node: Any, out: Set[str]) -> None:
    if isinstance(node, dict):
        blk = node.get("blk")
        if isinstance(blk, str) and "weapons/" in blk.lower():
            if not node.get("dummy", False):
                out.add(blk)
        for v in node.values():
            extract_weapon_blks(v, out)
    elif isinstance(node, list):
        for item in node:
            extract_weapon_blks(item, out)


def canonicalize_weapon_id(blk_path: str) -> Tuple[str, bool]:
    """
    Returns (canonical_weapon_id, has_bol_rack).
    Strips _default, _bol_pod, _left_wing, _right_wing, _fuse suffixes to avoid duplicates.
    """
    name = blk_path.replace("\\", "/").split("/")[-1].lower()
    if name.endswith(".blkx"):
        name = name[:-5]
    elif name.endswith(".blk"):
        name = name[:-4]

    has_bol = "_bol_pod" in name
    for suffix in ("_default", "_bol_pod", "_left_wing", "_right_wing", "_left", "_right", "_fuse"):
        if name.endswith(suffix):
            name = name[: -len(suffix)]
    return name, has_bol


def infer_sensors(fm: Dict[str, Any], raw_weapon_blks: Set[str]) -> Dict[str, Any]:
    has_radar = False
    has_irst = False
    has_maw = False

    sensors_block = fm.get("sensors", {})
    sensor_entries = normalize_list(sensors_block.get("sensor") if isinstance(sensors_block, dict) else None)

    has_tgp_tracker = False
    for entry in sensor_entries:
        if not isinstance(entry, dict):
            continue
        blk = entry.get("blk")
        if not isinstance(blk, str):
            continue
        s_lower = blk.lower()
        if "maw" in s_lower or "mlws" in s_lower:
            has_maw = True
        if "irst" in s_lower:
            has_irst = True
        if "ir_tracker_tgp" in s_lower or "tv_tracker_tgp" in s_lower:
            has_tgp_tracker = True
            continue

        s_json = fetch_cached_json(to_datamine_blkx_path(blk))
        if not s_json:
            continue
        stype = str(s_json.get("type", "")).lower()
        sname = str(s_json.get("name", "")).lower()
        if stype == "mlws" or "maw" in sname:
            has_maw = True
        if stype == "radar":
            if s_json.get("showOnHud") is False or sname == "auto tracker" or "esm" in s_lower:
                continue
            # Distinguish RF airborne radar vs standalone IRST-only tracker
            if "irst" in sname and "transivers" not in s_json and "illuminationTransmitter" not in s_json:
                has_irst = True
            else:
                has_radar = True
            trans = s_json.get("transivers")
            if isinstance(trans, dict) and any("irst" in k.lower() for k in trans.keys()):
                has_irst = True

    has_hmd = bool(
        fm.get("hasHelmetDesignator")
        or fm.get("hmdCobraHmd")
        or any("hmd" in k.lower() and fm.get(k) is True for k in fm.keys())
    )

    tgp_tokens = (
        "targeting_pod",
        "litening",
        "lantirn",
        "tiald",
        "sniper",
        "damocles",
        "talios",
        "atlis",
        "pave_spike",
        "pave_tack",
        "mercury",
        "pod_laser",
        "kaira",
        "platan",
        "sapsan",
        "solaris",
    )
    has_tgp = has_tgp_tracker or any(
        tok in b.lower() for b in raw_weapon_blks for tok in tgp_tokens
    )
    if not has_tgp and isinstance(fm.get("gunnerOpticFps"), dict):
        has_tgp = any(
            isinstance(v, dict) and v.get("opticType") == "targeting"
            for v in fm["gunnerOpticFps"].values()
        )

    # Check if any MAW pod exists in weapon blks
    if any("maw" in b.lower() or "terma" in b.lower() or "pvs2000" in b.lower() for b in raw_weapon_blks):
        has_maw = True

    has_ccip = bool(fm.get("haveCCIPForBombs") or fm.get("haveCCIPForRocket"))
    has_ccrp = bool(fm.get("haveCCRPForBombs"))
    has_cm = any(
        tok in b.lower()
        for b in raw_weapon_blks
        for tok in ("countermeasure", "flare", "chaff", "bol", "phimat")
    )

    if has_radar:
        parts = ["RADAR"]
        if has_tgp:
            parts.append("TGP")
        if has_hmd:
            parts.append("HMD")
        if has_irst:
            parts.append("IRST")
        if has_maw:
            parts.append("MAW")
        if not has_cm:
            parts.append("NO CM")
        sensor_label = " / ".join(parts)
    else:
        parts = []
        if has_tgp:
            parts.append("TGP / FLIR")
        if has_maw:
            parts.append("MAW")
        if has_irst:
            parts.append("IRST")
        if not has_tgp and (has_ccip or has_ccrp):
            parts.append("CCIP/CCRP")
        if not parts:
            parts.append("VISUAL")
        if not has_cm:
            parts.append("NO CM")
        sensor_label = " / ".join(parts) + (" EQUIPPED" if has_tgp or has_maw else "")

    return {
        "hasRadar": has_radar,
        "hasTGP": has_tgp,
        "hasHMD": has_hmd,
        "hasMAW": has_maw,
        "hasIRST": has_irst,
        "hasCCIP": has_ccip,
        "hasCCRP": has_ccrp,
        "hasCM": has_cm,
        "sensorLabel": sensor_label,
    }


def synthesize_weapon_entry(
    wid: str,
    blk_path: str,
    weapon_lang: Dict[str, str],
    container_info: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Create a rich, concise TAC-DECK weapons_db entry from a datamine weapon .blkx."""
    raw_name = (
        weapon_lang.get(f"weapons/{wid}/short")
        or weapon_lang.get(f"weapons/{wid}")
    )
    if raw_name:
        display_name = clean_display_name(raw_name)
        if display_name.lower() in ("drop tank", "cannon", "gunpod"):
            display_name = format_fallback_weapon_name(wid)
    else:
        display_name = format_fallback_weapon_name(wid)
    lower = blk_path.lower()

    w_json = fetch_cached_json(to_datamine_blkx_path(blk_path)) or {}
    inner = w_json.get("rocket") or w_json.get("bomb") or w_json.get("gun") or {}

    mass_kg = inner.get("mass") or w_json.get("mass")
    if isinstance(mass_kg, (int, float)) and mass_kg > 0:
        mass_str = f"{round(float(mass_kg), 1)} kg"
    else:
        mass_str = "Pod / Rack"

    if container_info and container_info.get("bullets"):
        mass_str = f"{mass_str} ({container_info['bullets']}x rack)"

    guidance_type = str(inner.get("guidanceType", "")).lower()
    guidance_block = inner.get("guidance") if isinstance(inner.get("guidance"), dict) else {}
    laser_seeker = isinstance(guidance_block.get("laserSeeker"), dict) or bool(inner.get("isHasLaserChannel"))
    optical_seeker = guidance_block.get("opticalSeeker") if isinstance(guidance_block.get("opticalSeeker"), dict) else {}
    radar_seeker = guidance_block.get("radarSeeker") if isinstance(guidance_block.get("radarSeeker"), dict) else {}
    sig_type = str(optical_seeker.get("targetSignatureType", "")).lower()
    ground_target = bool(optical_seeker.get("groundVehiclesAsTarget") or optical_seeker.get("surfaceAsTarget"))

    # Classify weapon into TAC-DECK category, roleTag, attack flow & hardware keybinds
    if "drop_tank" in lower or "tank" in wid or "gal_" in wid:
        return {
            "id": wid,
            "name": display_name,
            "category": "Pods & Utility",
            "roleTag": "drop_tank",
            "mass": mass_str,
            "guidance": "External Fuel Tank",
            "envelope": "Extended Afterburner",
            "steps": [
                "Burn full afterburner early to climb for standoff or BVR positioning.",
                "Press [B] to jettison empty tank before merging.",
            ],
            "note": "Extended fuel range lets you climb fast and flank without running dry.",
            "binds": [{"keyId": "K_B", "label": "Jettison Tank", "category": "weapon"}],
            "curated": False,
        }

    if "equipment/" in lower or any(t in wid for t in ("targeting_pod", "litening", "tiald", "lantirn", "sniper", "damocles", "talios", "atlis", "pave_spike", "pave_tack", "kaira", "platan")):
        return {
            "id": wid,
            "name": display_name,
            "category": "Pods & Utility",
            "roleTag": "tgp",
            "mass": mass_str,
            "guidance": "Thermal / Laser Targeting Pod",
            "envelope": "All-Range Recon",
            "steps": [
                "Press [V] to enter Targeting Pod view.",
                "Press [N] for Thermals and [RMB] to zoom.",
                "Press [MMB] to lock SPI ([Alt+MMB] to clear) and [L] to toggle Laser.",
            ],
            "note": "Essential for spotting SAM sites and setting accurate CCRP SPI locks.",
            "binds": [
                {"keyId": "K_V", "label": "Pod View", "category": "target"},
                {"keyId": "K_N", "label": "Thermals", "category": "target"},
                {"keyId": "RMB", "label": "Zoom", "category": "target"},
                {"keyId": "MMB", "label": "Lock SPI", "category": "target"},
                {"keyId": "ALT+MMB", "label": "Clear SPI", "category": "target"},
                {"keyId": "K_L", "label": "Laser Toggle", "category": "target"},
            ],
            "curated": False,
        }

    if "countermeasure" in wid or "flare" in wid or "chaff" in wid or "phimat" in wid:
        return {
            "id": wid,
            "name": display_name,
            "category": "Pods & Utility",
            "roleTag": "cm_pod",
            "mass": mass_str,
            "guidance": "Countermeasure Dispenser",
            "envelope": "Defensive Survival",
            "steps": [
                "Tap [CLUTCH] for instant flare/chaff dump.",
                "Press [Alt+X] for steady Periodic release in hot SAM zones.",
            ],
            "note": "Run Mixed or Chaff-priority countermeasures when notching radar SAMs and Fox-3s.",
            "binds": [
                {"keyId": "CLUTCH", "label": "Panic Dump", "category": "fire"},
                {"keyId": "ALT+X", "label": "Periodic CM", "category": "weapon"},
            ],
            "curated": False,
        }

    if "cannon" in lower or "gunpod" in wid or "aden" in wid or "gpu" in wid or "upk" in wid:
        return {
            "id": wid,
            "name": display_name,
            "category": "Pods & Utility",
            "roleTag": "gunpod",
            "mass": mass_str,
            "guidance": "External Gunpod",
            "envelope": "0.5–1.5 km Strafe/Head-On",
            "steps": [
                "Aim gun pipper in 3rd-person or cockpit.",
                "Press [LMB] to fire external cannon pod.",
            ],
            "note": "Useful for soft-target cleanup and emergency head-ons.",
            "binds": [
                {"keyId": "LMB", "label": "Fire Cannons", "category": "fire"},
                {"keyId": "RMB", "label": "Zoom Aim", "category": "target"},
            ],
            "curated": False,
        }

    if "bombguns/" in lower or w_json.get("bombGun") or "bomb" in lower:
        is_gps = "sns" in guidance_type or "gps" in wid or "jdam" in wid or "gbu_3" in wid or "gbu_5" in wid or "aasm" in wid
        if is_gps and laser_seeker:
            return {
                "id": wid,
                "name": display_name,
                "category": "Guided Bombs",
                "roleTag": "dual_mode_bomb",
                "mass": mass_str,
                "guidance": "Dual GNSS/GPS + SALH Laser",
                "envelope": "12–25 km Dual-Mode",
                "steps": [
                    f"Press [1] to select {display_name} and [2] for Ripple Qty.",
                    "Set SPI in Pod ([V] -> [N] -> [MMB]).",
                    "HOLD [M4] on CCRP cue for fire-and-forget GPS, or toggle [L] Laser ON for movers.",
                ],
                "note": "Dual-mode guidance lets you drop fire-and-forget against SAMs and dive cold immediately.",
                "binds": [
                    {"keyId": "K_1", "label": "Select Bomb", "category": "weapon"},
                    {"keyId": "K_2", "label": "Ripple Qty", "category": "weapon"},
                    {"keyId": "K_V", "label": "Targeting Pod", "category": "target"},
                    {"keyId": "K_N", "label": "Thermals", "category": "target"},
                    {"keyId": "MMB", "label": "Lock SPI", "category": "target"},
                    {"keyId": "K_L", "label": "Optional Laser", "category": "target"},
                    {"keyId": "M4", "label": "Hold Drop", "category": "fire"},
                ],
                "curated": False,
            }
        if is_gps:
            return {
                "id": wid,
                "name": display_name,
                "category": "Guided Bombs",
                "roleTag": "standoff_gps",
                "mass": mass_str,
                "guidance": "GNSS / INS Guided Bomb",
                "envelope": "12–30 km Standoff",
                "steps": [
                    f"Press [1] to select {display_name} and [2] for Ripple Qty.",
                    "Set SPI in Pod ([V] -> [N] -> [MMB]).",
                    "Align with CCRP cue and HOLD [M4] to release fire-and-forget.",
                ],
                "note": "Fire-and-forget GNSS guidance lets you release outside SHORAD range and break cold.",
                "binds": [
                    {"keyId": "K_1", "label": "Select Bomb", "category": "weapon"},
                    {"keyId": "K_2", "label": "Ripple Qty", "category": "weapon"},
                    {"keyId": "K_V", "label": "Targeting Pod", "category": "target"},
                    {"keyId": "MMB", "label": "Lock SPI", "category": "target"},
                    {"keyId": "M4", "label": "Hold Drop", "category": "fire"},
                ],
                "curated": False,
            }
        if laser_seeker or guidance_type == "laser":
            return {
                "id": wid,
                "name": display_name,
                "category": "Guided Bombs",
                "roleTag": "lgb",
                "mass": mass_str,
                "guidance": "SALH Laser Guided",
                "envelope": "8–16 km (Lase to Impact)",
                "steps": [
                    f"Press [1] to select {display_name}.",
                    "Track target in Pod ([V] -> [N] -> [MMB]) and turn Laser [L] ON.",
                    "HOLD [M4] to release and hold laser steady until impact.",
                ],
                "note": "Requires continuous laser designation—best deployed once long-range SAMs are suppressed.",
                "binds": [
                    {"keyId": "K_1", "label": "Select LGB", "category": "weapon"},
                    {"keyId": "K_V", "label": "Targeting Pod", "category": "target"},
                    {"keyId": "K_N", "label": "Thermals", "category": "target"},
                    {"keyId": "MMB", "label": "Track Target", "category": "target"},
                    {"keyId": "K_L", "label": "Laser On", "category": "target"},
                    {"keyId": "M4", "label": "Drop Bomb", "category": "fire"},
                ],
                "curated": False,
            }
        if guidance_type == "optical":
            return {
                "id": wid,
                "name": display_name,
                "category": "Guided Bombs",
                "roleTag": "agm_tv",
                "mass": mass_str,
                "guidance": "TV / IIR Guided Bomb",
                "envelope": "8–18 km Fire-and-Forget",
                "steps": [
                    f"Press [1] to select {display_name}.",
                    "Set SPI ([V] -> [MMB]), press [M5] to lock optical seeker, [M4] to drop.",
                ],
                "note": "Fire-and-forget optical glide bomb; break cold immediately after release.",
                "binds": [
                    {"keyId": "K_1", "label": "Select Bomb", "category": "weapon"},
                    {"keyId": "K_V", "label": "Targeting Pod", "category": "target"},
                    {"keyId": "MMB", "label": "Lock SPI", "category": "target"},
                    {"keyId": "M5", "label": "Seeker Lock", "category": "fire"},
                    {"keyId": "M4", "label": "Drop Bomb", "category": "fire"},
                ],
                "curated": False,
            }

        is_retarded = any(t in wid for t in ("snakeye", "no117", "no118", "retarded", "drag", "parabrake", "airbrake", "bdu", "matra_25e", "ofab_250sh"))
        return {
            "id": wid,
            "name": display_name,
            "category": "Dumb Bombs & Rockets",
            "roleTag": "retarded_bomb" if is_retarded else "dumb_bomb",
            "mass": mass_str,
            "guidance": "High-Drag Retarded Bomb" if is_retarded else "Unguided (CCIP/CCRP)",
            "envelope": "Deck-Level S-Series" if is_retarded else "Low/Mid Pass",
            "steps": [
                f"Press [1] to select {display_name} and [2] to set Ripple to S-Series.",
                "Clear SPI ([Alt+MMB]) to stay in CCIP.",
                "Fly low over target line and HOLD [M4] to release.",
            ],
            "note": (
                "Retarded drag fins allow tree-top carpet-bombing without self-fragging."
                if is_retarded
                else "Set a 1.5s fuse delay on low passes or ripple via CCRP on static bases."
            ),
            "binds": [
                {"keyId": "K_1", "label": "Select Bomb", "category": "weapon"},
                {"keyId": "K_2", "label": "Ripple S-Series", "category": "weapon"},
                {"keyId": "ALT+MMB", "label": "Clear SPI", "category": "target"},
                {"keyId": "M4", "label": "Hold Drop", "category": "fire"},
            ],
            "curated": False,
        }

    # RocketGuns / Missiles
    if guidance_type == "radar":
        r_sig = str(radar_seeker.get("targetSignatureType", "")).lower()
        r_desig = str(radar_seeker.get("designationSourceType", "")).lower()
        is_arm = (
            r_sig == "radarintercept"
            or r_desig == "esm"
            or any(t in wid for t in ("alarm", "agm_88", "harm", "agm_45", "agm_78", "kh_31p", "kh_58", "kh_25mp", "as_37", "martel"))
        )
        if is_arm:
            return {
                "id": wid,
                "name": display_name,
                "category": "Missiles",
                "roleTag": "arm_sead",
                "mass": mass_str,
                "guidance": "Passive Anti-Radiation (SEAD)",
                "envelope": "15–40+ km Anti-SAM",
                "steps": [
                    f"Press [1] to select {display_name}.",
                    "Point nose toward active SAM emitter on RWR (or loiter mode).",
                    "Wait for ESM/ARM seeker lock [M5], press [M4] to launch, and turn cold.",
                ],
                "note": "Anti-radiation missile homes on enemy SAM search/track radars—fire at active Pantsir/Buk/Roland emitters from standoff.",
                "binds": [
                    {"keyId": "K_1", "label": "Select ARM", "category": "weapon"},
                    {"keyId": "M5", "label": "ESM/ARM Lock", "category": "fire"},
                    {"keyId": "M4", "label": "Fire SEAD", "category": "fire"},
                ],
                "curated": False,
            }

        is_asm = bool(radar_seeker.get("surfaceAsTarget")) or "ship" in wid or any(
            t in wid for t in ("kormoran", "rb_15", "rb_04", "exocet", "harpoon", "sea_eagle", "asm", "kh_35", "kh_31a", "yj_")
        )
        if is_asm:
            return {
                "id": wid,
                "name": display_name,
                "category": "Missiles",
                "roleTag": "asm",
                "mass": mass_str,
                "guidance": "Active Radar Anti-Ship",
                "envelope": "15–30 km Sea-Skim",
                "steps": [
                    "Skim water until 15–25 km out, pop up & press [Num 2] for SEA mode.",
                    "Press [Num 5] to select ship + [R] to Lock.",
                    "Press [M5] to spool + [M4] to fire salvo, then dive cold.",
                ],
                "note": "Fire ASMs in pairs to saturate ship CIWS/SAM defenses.",
                "binds": [
                    {"keyId": "K_1", "label": "Select ASM", "category": "weapon"},
                    {"keyId": "NUM_2", "label": "SEA Radar Mode", "category": "target"},
                    {"keyId": "NUM_5", "label": "Select Ship", "category": "target"},
                    {"keyId": "K_R", "label": "Hard Lock", "category": "fire"},
                    {"keyId": "M5", "label": "Spool ASM", "category": "fire"},
                    {"keyId": "M4", "label": "Fire Salvo", "category": "fire"},
                ],
                "curated": False,
            }

        is_radar_agm = bool(radar_seeker.get("groundVehiclesAsTarget")) and radar_seeker.get("aircraftAsTarget") is False
        if is_radar_agm:
            return {
                "id": wid,
                "name": display_name,
                "category": "Missiles",
                "roleTag": "agm_radar",
                "mass": mass_str,
                "guidance": "Active MMW Radar Ground AGM",
                "envelope": "10–18 km All-Weather",
                "steps": [
                    f"Press [1] to select {display_name}.",
                    "Spot armor/SAM in Pod ([V] -> [N] -> [MMB]) to cue seeker.",
                    "Press [M5] to lock MMW radar seeker, [M4] to fire fire-and-forget, and break cold.",
                ],
                "note": "All-weather millimeter-wave radar seeker punches through smoke and clouds fire-and-forget.",
                "binds": [
                    {"keyId": "K_1", "label": "Select MMW AGM", "category": "weapon"},
                    {"keyId": "K_V", "label": "Targeting Pod", "category": "target"},
                    {"keyId": "K_N", "label": "Thermals", "category": "target"},
                    {"keyId": "MMB", "label": "Lock SPI", "category": "target"},
                    {"keyId": "M5", "label": "Radar AGM Lock", "category": "fire"},
                    {"keyId": "M4", "label": "Fire Salvo", "category": "fire"},
                ],
                "curated": False,
            }

        is_arh = not bool(radar_seeker.get("semiActive", False))
        if is_arh:
            return {
                "id": wid,
                "name": display_name,
                "category": "Missiles",
                "roleTag": "aam_fox3",
                "mass": mass_str,
                "guidance": "ARH Active Radar (Fox-3)",
                "envelope": "12–40 km TWS / BVR",
                "steps": [
                    "Press [Num 2] for TWS mode + [Num 3] for range (or [Num 0] ACM inside 10 km).",
                    "Press [Num 5] to select TWS target + [1] for missile.",
                    "Press [M5] to spool, [M4] to fire, then crank/notch 90°.",
                ],
                "note": "Fire-and-forget Fox-3 once pitbull. Support datalink briefly by cranking before going defensive.",
                "binds": [
                    {"keyId": "K_1", "label": "Select Fox-3", "category": "weapon"},
                    {"keyId": "NUM_2", "label": "TWS Mode", "category": "target"},
                    {"keyId": "NUM_3", "label": "Radar Range", "category": "target"},
                    {"keyId": "NUM_5", "label": "TWS Target", "category": "target"},
                    {"keyId": "NUM_0", "label": "ACM/BVR", "category": "target"},
                    {"keyId": "K_R", "label": "Hard Lock", "category": "fire"},
                    {"keyId": "M5", "label": "Spool Fox-3", "category": "fire"},
                    {"keyId": "M4", "label": "Fire Fox-3", "category": "fire"},
                ],
                "curated": False,
            }
        return {
            "id": wid,
            "name": display_name,
            "category": "Missiles",
            "roleTag": "aam_fox1",
            "mass": mass_str,
            "guidance": "SARH Semi-Active Radar (Fox-1)",
            "envelope": "8–25 km Head-On PD",
            "steps": [
                "Press [Num 2] for PD radar mode (or [Num 0] ACM inside 10 km).",
                "Press [R] to hard-lock target and hold lock until impact.",
                "Press [1] to select missile, [M5] to spool, [M4] to fire.",
            ],
            "note": "Requires continuous radar illumination until impact—crank toward gimbal limit while defending.",
            "binds": [
                {"keyId": "K_1", "label": "Select Fox-1", "category": "weapon"},
                {"keyId": "NUM_2", "label": "PD Mode", "category": "target"},
                {"keyId": "NUM_0", "label": "ACM/BVR", "category": "target"},
                {"keyId": "K_R", "label": "Hold Lock", "category": "fire"},
                {"keyId": "M5", "label": "Spool Fox-1", "category": "fire"},
                {"keyId": "M4", "label": "Fire Fox-1", "category": "fire"},
            ],
            "curated": False,
        }

    if guidance_type == "laser" or laser_seeker:
        return {
            "id": wid,
            "name": display_name,
            "category": "Missiles",
            "roleTag": "agm_laser",
            "mass": mass_str,
            "guidance": "SALH Laser Guided AGM",
            "envelope": "8–15 km (Lase to Impact)",
            "steps": [
                f"Press [1] to select {display_name}.",
                "Spot target in Pod ([V] -> [N] -> [MMB]) and turn Laser [L] ON.",
                "Press [M5] to lock laser spot, [M4] to fire, maintain lase to impact.",
            ],
            "note": "Hold laser steady until impact; stay aware of long-range SAM launch warnings.",
            "binds": [
                {"keyId": "K_1", "label": "Select AGM", "category": "weapon"},
                {"keyId": "K_V", "label": "Targeting Pod", "category": "target"},
                {"keyId": "K_N", "label": "Thermals", "category": "target"},
                {"keyId": "MMB", "label": "Track Target", "category": "target"},
                {"keyId": "K_L", "label": "Laser On", "category": "target"},
                {"keyId": "M5", "label": "Laser Lock", "category": "fire"},
                {"keyId": "M4", "label": "Fire AGM", "category": "fire"},
            ],
            "curated": False,
        }

    if guidance_type == "optical":
        if ground_target or "agm" in wid or "kh_" in wid or "as_30" in wid:
            is_iir = sig_type == "infrared" or "65d" in wid or "65g" in wid or "38mt" in wid or "29t" in wid
            return {
                "id": wid,
                "name": display_name,
                "category": "Missiles",
                "roleTag": "agm_iir" if is_iir else "agm_tv",
                "mass": mass_str,
                "guidance": "IIR Thermal AGM" if is_iir else "TV Optical AGM",
                "envelope": "10–14 km Fire-and-Forget" if is_iir else "6–10 km Daylight",
                "steps": [
                    f"Press [1] to select {display_name}.",
                    "Spot target in Pod ([V] -> [N] -> [RMB] -> [MMB]).",
                    "Press [M5] to lock seeker, [M4] to fire, and break cold.",
                ],
                "note": "Fire-and-forget standoff AGM—double-tap active SPAAs and immediately drop behind cover.",
                "binds": [
                    {"keyId": "K_1", "label": "Select AGM", "category": "weapon"},
                    {"keyId": "K_V", "label": "Targeting Pod", "category": "target"},
                    {"keyId": "K_N", "label": "Thermals", "category": "target"},
                    {"keyId": "MMB", "label": "Lock SPI", "category": "target"},
                    {"keyId": "M5", "label": "Seeker Lock", "category": "fire"},
                    {"keyId": "M4", "label": "Fire AGM", "category": "fire"},
                ],
                "curated": False,
            }

        has_irccm = bool(optical_seeker.get("bandMaskToReject") or optical_seeker.get("fov", 99) <= 2.5)
        is_all_aspect = has_irccm or bool(optical_seeker.get("rangeBand1"))
        if not is_all_aspect:
            return {
                "id": wid,
                "name": display_name,
                "category": "Missiles",
                "roleTag": "aam_ir_rear",
                "mass": mass_str,
                "guidance": "Rear-Aspect IR AAM",
                "envelope": "1.5–2.5 km Tail-Chase",
                "steps": [
                    f"Press [1] to select {display_name}.",
                    "Slot behind enemy tailpipe within 2.5 km and press [M5] to spool IR seeker.",
                    "Press [M4] to fire while target is flying straight (avoid high-G launches).",
                ],
                "note": "Early rear-aspect IR seeker—cannot lock front-aspect targets and easily flared if target has CM.",
                "binds": [
                    {"keyId": "K_1", "label": "Select Rear IR", "category": "weapon"},
                    {"keyId": "M5", "label": "IR Lock", "category": "fire"},
                    {"keyId": "M4", "label": "Fire AAM", "category": "fire"},
                ],
                "curated": False,
            }
        return {
            "id": wid,
            "name": display_name,
            "category": "Missiles",
            "roleTag": "aam_ir_irccm" if has_irccm else "aam_ir",
            "mass": mass_str,
            "guidance": "IRCCM All-Aspect IR AAM" if has_irccm else "All-Aspect IR AAM",
            "envelope": "2.5–4.5 km Dogfight",
            "steps": [
                f"Press [1] to select {display_name} (optional: [Num 4] stealth IRST).",
                "Press [M5] to spool IR seeker onto bandit.",
                "Press [M4] to launch inside 3–4 km; tap [CLUTCH] for CM if merged.",
            ],
            "note": "IRCCM rejects flares effectively in side/rear aspect." if has_irccm else "Fire in side/rear aspect when target is distracted.",
            "binds": [
                {"keyId": "K_1", "label": "Select IR AAM", "category": "weapon"},
                {"keyId": "NUM_4", "label": "Stealth IRST", "category": "target"},
                {"keyId": "M5", "label": "IR Lock", "category": "fire"},
                {"keyId": "M4", "label": "Fire AAM", "category": "fire"},
                {"keyId": "CLUTCH", "label": "Countermeasures", "category": "fire"},
            ],
            "curated": False,
        }

    # Cold War MCLOS Manual-Guided & SACLOS Beam-Riding Missiles
    if guidance_type == "saclos":
        is_aam = any(t in wid for t in ("fireflash", "aa_20", "aa20"))
        return {
            "id": wid,
            "name": display_name,
            "category": "Missiles",
            "roleTag": "aam_saclos" if is_aam else "agm_saclos",
            "mass": mass_str,
            "guidance": "SACLOS Beam-Riding AAM" if is_aam else "SACLOS Beam-Riding AGM",
            "envelope": "2–5 km LOS" if is_aam else "4–8 km Line-of-Sight",
            "steps": [
                f"Press [1] to select {display_name}.",
                "Place nose crosshair directly on target and press [M4] to launch.",
                "Hold crosshair steady on target until impact (beam-riding).",
            ],
            "note": (
                "Early beam-riding AAM—best used in head-on passes or against slow bombers."
                if is_aam
                else "Steers along your nose crosshair—stay smooth and break off immediately after impact."
            ),
            "binds": [
                {"keyId": "K_1", "label": "Select SACLOS", "category": "weapon"},
                {"keyId": "RMB", "label": "Zoom Aim", "category": "target"},
                {"keyId": "M4", "label": "Fire & Hold Aim", "category": "fire"},
            ],
            "curated": False,
        }

    if bool(inner.get("operated")) or any(t in wid for t in ("bullpup", "agm_12", "as_20", "as_30", "rb_05", "kh_23")):
        is_aam = any(t in wid for t in ("aa_20", "aa20"))
        return {
            "id": wid,
            "name": display_name,
            "category": "Missiles",
            "roleTag": "aam_saclos" if is_aam else "agm_mclos",
            "mass": mass_str,
            "guidance": "MCLOS Command AAM" if is_aam else "MCLOS Manual Command AGM",
            "envelope": "3–8 km Visual LOS",
            "steps": [
                f"Press [1] to select {display_name}.",
                "Line up nose directly on SAM/target and press [M4] to launch.",
                "Steer missile flare visually onto target using pitch/yaw guidance keys (no pod required).",
            ],
            "note": "Manual command guidance (MCLOS)—launch straight at SAM/target from outside AA gun range and track the bright booster flare.",
            "binds": [
                {"keyId": "K_1", "label": "Select MCLOS", "category": "weapon"},
                {"keyId": "RMB", "label": "Zoom Aim", "category": "target"},
                {"keyId": "M4", "label": "Fire & Steer", "category": "fire"},
            ],
            "curated": False,
        }

    # Unguided rockets
    return {
        "id": wid,
        "name": display_name,
        "category": "Dumb Bombs & Rockets",
        "roleTag": "rocket_pod",
        "mass": mass_str,
        "guidance": "Unguided Rockets (CCIP)",
        "envelope": "1.5–4 km Strafe",
        "steps": [
            f"Press [1] to select {display_name} and [2] for S-Series ripple.",
            "Place CCIP rocket pipper on target and HOLD [M4].",
        ],
        "note": "Fast CCIP rocket salvo for soft targets and emergency flare decoys.",
        "binds": [
            {"keyId": "K_1", "label": "Select Rockets", "category": "weapon"},
            {"keyId": "K_2", "label": "Ripple S-Series", "category": "weapon"},
            {"keyId": "M4", "label": "Fire Salvo", "category": "fire"},
        ],
        "curated": False,
    }


def process_aircraft(
    unit_id: str,
    nation: str,
    wpcost_entry: Dict[str, Any],
    unit_lang: Dict[str, str],
    weapon_lang: Dict[str, str],
    weapons_db: Dict[str, Any],
    weapons_lock: threading.Lock,
) -> Optional[Dict[str, Any]]:
    fm = fetch_cached_json(f"aces.vromfs.bin_u/gamedata/flightmodels/{unit_id.lower()}.blkx")
    if not fm:
        return None

    raw_weapon_blks: Set[str] = set()
    extract_weapon_blks(fm.get("WeaponSlots", {}), raw_weapon_blks)

    # Support legacy Cold War FMs that store ordnance under weapon_presets.preset[].blk
    wp_presets = fm.get("weapon_presets")
    if isinstance(wp_presets, dict):
        for preset in normalize_list(wp_presets.get("preset")):
            if isinstance(preset, dict) and isinstance(preset.get("blk"), str):
                p_json = fetch_cached_json(to_datamine_blkx_path(preset["blk"]))
                if p_json:
                    extract_weapon_blks(p_json, raw_weapon_blks)

    # Filter out dummy weapons & internal aircraft guns (keep gunpods / bombs / rockets / pods / tanks)
    canon_ids: List[str] = []
    seen_canon: Set[str] = set()
    has_bol_pod = False

    for blk in sorted(raw_weapon_blks):
        b_lower = blk.lower()
        if "dummy_weapon" in b_lower:
            continue
        # Internal guns sit directly under gamedata/weapons/cannon*.blk or gun*.blk; keep external containers/gunpods
        if ("/cannon" in b_lower or "/gun" in b_lower) and "containers/" not in b_lower and "pod" not in b_lower and "aden" not in b_lower:
            continue

        resolved_blk = blk
        container_info = None
        for _ in range(4):
            rb_lower = resolved_blk.lower()
            if "containers/" not in rb_lower and "mer_" not in rb_lower and "ter_" not in rb_lower and "bru_" not in rb_lower and "lau_" not in rb_lower:
                break
            cont_json = fetch_cached_json(to_datamine_blkx_path(resolved_blk))
            if cont_json and isinstance(cont_json.get("blk"), str):
                resolved_blk = cont_json["blk"]
                container_info = cont_json
            else:
                break

        wid, bol_flag = canonicalize_weapon_id(resolved_blk)
        if bol_flag:
            has_bol_pod = True

        if wid not in seen_canon:
            seen_canon.add(wid)
            canon_ids.append(wid)

        with weapons_lock:
            existing_w = weapons_db.get(wid)
            if existing_w is None or not existing_w.get("curated", False):
                entry = synthesize_weapon_entry(wid, resolved_blk, weapon_lang, container_info)
                entry["tierScore"] = compute_tier_score(wid, entry["roleTag"], entry["name"])
                weapons_db[wid] = entry
            elif "tierScore" not in existing_w:
                existing_w["tierScore"] = compute_tier_score(
                    wid, existing_w.get("roleTag", ""), existing_w.get("name", wid)
                )

    if has_bol_pod and "countermeasure_split_launcher_jet_bol" not in seen_canon:
        seen_canon.add("countermeasure_split_launcher_jet_bol")
        canon_ids.append("countermeasure_split_launcher_jet_bol")

    sensors = infer_sensors(fm, raw_weapon_blks)

    raw_display = unit_lang.get(f"{unit_id}_0") or unit_lang.get(f"{unit_id}_shop") or unit_id
    display_name = clean_display_name(raw_display)
    nation_code = NATION_META[nation]["code"]
    if f"({nation_code})" not in display_name and nation == "britain" and ("gripen" in display_name.lower() or "harrier gr.7" in display_name.lower()):
        display_name = f"{display_name} ({nation_code})"

    er = int(wpcost_entry.get("economicRankHistorical", 30))
    br = economic_rank_to_br(er)
    rank = int(wpcost_entry.get("rank", 7))
    era = "cold_war" if br < 10.7 else ("gen4" if br < 13.0 else "top_tier")

    return {
        "id": unit_id,
        "displayName": display_name,
        "nation": nation,
        "nationCode": nation_code,
        "rank": rank,
        "br": br,
        "era": era,
        "unitClass": wpcost_entry.get("unitClass", "exp_fighter"),
        "sensors": sensors,
        "weaponIds": canon_ids,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync Nuclear Escalation (BR >= 8.7) aircraft from War-Thunder-Datamine")
    parser.add_argument("--nation", type=str, help="Comma-separated nations (e.g. britain or britain,usa)")
    parser.add_argument("--all", action="store_true", help="Sync all 10 nations")
    parser.add_argument("--min-rank", type=int, default=5, help="Minimum vehicle rank (default: 5)")
    parser.add_argument("--min-br", type=float, default=8.7, help="Minimum RB Battle Rating (default: 8.7)")
    parser.add_argument("--refresh", action="store_true", help="Bypass cache for index files")
    args = parser.parse_args()

    if args.all:
        target_nations = list(ALL_NATIONS)
    elif args.nation:
        target_nations = [n.strip().lower() for n in args.nation.split(",") if n.strip()]
        for n in target_nations:
            if n not in ALL_NATIONS:
                raise SystemExit(f"Unknown nation '{n}'. Valid: {', '.join(ALL_NATIONS)}")
    else:
        target_nations = ["britain"]

    print(f"[sync_datamine] Fetching index tables (nations={target_nations}, min_rank={args.min_rank}, min_br={args.min_br})...")
    shop = fetch_cached_json("char.vromfs.bin_u/config/shop.blkx", refresh=args.refresh)
    wpcost = fetch_cached_json("char.vromfs.bin_u/config/wpcost.blkx", refresh=args.refresh)
    units_csv = fetch_cached_text("lang.vromfs.bin_u/lang/units.csv", refresh=args.refresh)
    weapons_csv = fetch_cached_text("lang.vromfs.bin_u/lang/units_weaponry.csv", refresh=args.refresh)

    if not shop or not wpcost or not units_csv or not weapons_csv:
        raise SystemExit("Failed to fetch core datamine files.")

    unit_lang = parse_lang_csv(units_csv)
    weapon_lang = parse_lang_csv(weapons_csv)

    weapons_db: Dict[str, Any] = {}
    if WEAPONS_DB_PATH.exists():
        weapons_db = json.loads(WEAPONS_DB_PATH.read_text(encoding="utf-8"))

    existing_aircraft: List[Dict[str, Any]] = []
    if AIRCRAFT_OUT.exists():
        try:
            existing_aircraft = json.loads(AIRCRAFT_OUT.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            existing_aircraft = []

    # Keep aircraft from nations NOT being re-synced in this run
    preserved = [ac for ac in existing_aircraft if ac.get("nation") not in target_nations]

    tasks: List[Tuple[str, str, Dict[str, Any]]] = []
    for nation in target_nations:
        nation_key = f"country_{nation}"
        air_tree = shop.get(nation_key, {}).get("aviation", {})
        unit_ids: Set[str] = set()
        collect_shop_units(air_tree, unit_ids)
        for uid in sorted(unit_ids):
            if uid.endswith("_missile_test") or uid.startswith(("ucav_", "uav_", "nt_")):
                continue
            wp = wpcost.get(uid)
            if not isinstance(wp, dict):
                continue
            rank_ok = int(wp.get("rank", 0)) >= args.min_rank
            er = int(wp.get("economicRankHistorical", 0))
            br_ok = economic_rank_to_br(er) >= args.min_br
            if rank_ok and br_ok:
                tasks.append((uid, nation, wp))

    print(f"[sync_datamine] Processing {len(tasks)} Rank {args.min_rank}+ aircraft flightmodels...")
    weapons_lock = threading.Lock()
    synced: List[Dict[str, Any]] = []

    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = {
            pool.submit(
                process_aircraft,
                uid,
                nation,
                wp,
                unit_lang,
                weapon_lang,
                weapons_db,
                weapons_lock,
            ): uid
            for uid, nation, wp in tasks
        }
        for fut in as_completed(futures):
            res = fut.result()
            if res is not None:
                synced.append(res)

    nation_order = {n: i for i, n in enumerate(ALL_NATIONS)}
    combined = preserved + synced
    combined.sort(key=lambda a: (nation_order.get(a["nation"], 99), -a["br"], a["displayName"]))

    # Disambiguate duplicate displayNames across nations or variants
    from collections import Counter
    name_counts = Counter(a["displayName"] for a in combined)
    for a in combined:
        if name_counts[a["displayName"]] > 1:
            tag = f"({a['nationCode']})"
            if tag not in a["displayName"]:
                a["displayName"] = f"{a['displayName']} {tag}"

    # Second pass if two variants within the same nation still share a name
    name_counts_2 = Counter(a["displayName"] for a in combined)
    for a in combined:
        if name_counts_2[a["displayName"]] > 1:
            suffix_tok = a["id"].split("_")[-1].upper()
            a["displayName"] = f"{a['displayName']} [{suffix_tok}]"

    # Prune unreferenced non-curated weapons on --all
    if args.all:
        referenced: Set[str] = set()
        for a in combined:
            referenced.update(a.get("weaponIds", []))
        overrides_path = DATA_DIR / "custom_overrides.json"
        if overrides_path.exists():
            ov_data = json.loads(overrides_path.read_text(encoding="utf-8"))
            for ov in ov_data.values():
                for lo in ov.get("loadouts", []):
                    referenced.update(lo.get("weaponIds", []))
        weapons_db = {
            wid: w
            for wid, w in weapons_db.items()
            if w.get("curated", False) or wid in referenced
        }

    # Ensure all curated weapons also carry a tierScore
    for wid, w in weapons_db.items():
        if "tierScore" not in w:
            w["tierScore"] = compute_tier_score(wid, w.get("roleTag", ""), w.get("name", wid))

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    AIRCRAFT_OUT.write_text(json.dumps(combined, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    WEAPONS_DB_PATH.write_text(json.dumps(weapons_db, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"[sync_datamine] Done! Wrote {len(combined)} aircraft ({len(synced)} newly synced) to {AIRCRAFT_OUT.relative_to(ROOT_DIR)} "
        f"and {len(weapons_db)} weapons to {WEAPONS_DB_PATH.relative_to(ROOT_DIR)}."
    )


if __name__ == "__main__":
    main()
