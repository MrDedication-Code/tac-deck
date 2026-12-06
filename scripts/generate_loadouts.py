#!/usr/bin/env python3
"""
TAC-DECK Rule-Based Loadout Generator
Reads src/data/aircraft.json, src/data/weapons_db.json, and src/data/custom_overrides.json
to produce src/data/generated_loadouts.json (baseline Nuclear Escalation loadouts per jet,
covering Cold War BR >= 8.7 through Top-Tier).
"""

import json
from pathlib import Path
from typing import Any, Dict, List

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "src" / "data"
AIRCRAFT_PATH = DATA_DIR / "aircraft.json"
WEAPONS_DB_PATH = DATA_DIR / "weapons_db.json"
OVERRIDES_PATH = DATA_DIR / "custom_overrides.json"
OUT_PATH = DATA_DIR / "generated_loadouts.json"


def pick_by_role(weapon_ids: List[str], weapons_db: Dict[str, Any], roles: List[str]) -> List[str]:
    """Collect matching weapon IDs sorted by role priority and descending tierScore."""
    candidates: List[tuple[int, int, str]] = []
    seen = set()
    for r_idx, r in enumerate(roles):
        for wid in weapon_ids:
            if wid in seen:
                continue
            w = weapons_db.get(wid)
            if w and w.get("roleTag") == r:
                seen.add(wid)
                tier = int(w.get("tierScore", 50))
                candidates.append((r_idx, -tier, wid))
    candidates.sort(key=lambda item: (item[0], item[1]))
    return [c[2] for c in candidates]


def make_pylon_label(w: Dict[str, Any]) -> str:
    return w["name"]


def dedupe_keep_order(items: List[str]) -> List[str]:
    out: List[str] = []
    for x in items:
        if x and x not in out:
            out.append(x)
    return out


def generate_for_aircraft(
    ac: Dict[str, Any], weapons_db: Dict[str, Any], overrides: Dict[str, Any]
) -> Dict[str, Any]:
    uid = ac["id"]
    if uid in overrides:
        ov = overrides[uid]
        return {
            "source": "custom_override",
            "displayName": ov.get("displayName", ac["displayName"]),
            "theater": ov.get("theater", f"NUCLEAR ESCALATION // {ac['nationCode']}"),
            "sensorLabel": ov.get("sensorLabel"),
            "loadouts": ov.get("loadouts", []),
        }

    wids: List[str] = ac.get("weaponIds", [])
    sensors = ac.get("sensors", {})
    has_radar = sensors.get("hasRadar", False)
    has_tgp = sensors.get("hasTGP", False)
    has_ccip = sensors.get("hasCCIP", False)
    has_ccrp = sensors.get("hasCCRP", False)
    has_cm = sensors.get("hasCM", True)

    sead_arms = pick_by_role(wids, weapons_db, ["arm_sead"])
    sead_glide = pick_by_role(wids, weapons_db, ["sead_glide", "standoff_gps", "dual_mode_bomb", "gps_bomb"])
    agms = pick_by_role(wids, weapons_db, ["agm_iir", "agm_radar", "agm_tv", "agm_laser", "agm_saclos", "agm_mclos"])
    lgbs = pick_by_role(wids, weapons_db, ["lgb", "dual_mode_bomb"])
    asms = pick_by_role(wids, weapons_db, ["asm"])
    retarded = pick_by_role(wids, weapons_db, ["retarded_bomb", "dumb_bomb"])
    rockets = pick_by_role(wids, weapons_db, ["rocket_pod"])
    bvr_aams = pick_by_role(wids, weapons_db, ["aam_fox3", "aam_fox1", "aam_saclos"])
    ir_aams = pick_by_role(wids, weapons_db, ["aam_ir_irccm", "aam_ir", "aam_ir_rear"])
    tgps = pick_by_role(wids, weapons_db, ["tgp"])
    cms = pick_by_role(wids, weapons_db, ["cm_pod"])
    tanks = pick_by_role(wids, weapons_db, ["drop_tank"])
    gunpods = pick_by_role(wids, weapons_db, ["gunpod"])

    best_aam = (bvr_aams[:1] + ir_aams[:1]) or ir_aams[:2]
    best_ir = ir_aams[:1]
    best_tgp = tgps[:1]
    best_cm = cms[:1]
    best_tank = tanks[:1]
    best_gun = gunpods[:1]

    has_precision_a2g = bool(sead_arms or sead_glide or agms or lgbs or asms)
    has_unguided_only = not has_precision_a2g and bool(retarded or rockets)
    is_fighter = ac.get("unitClass") == "exp_fighter" or (bool(bvr_aams or ir_aams) and not has_precision_a2g)

    loadouts: List[Dict[str, Any]] = []

    def add_card(lo_id: str, title: str, role_badge: str, weapon_ids: List[str], tactic: str) -> None:
        cleaned = [w for w in dedupe_keep_order(weapon_ids) if w in weapons_db]
        if not cleaned:
            cleaned = [w for w in dedupe_keep_order(wids[:4]) if w in weapons_db]
        if not cleaned:
            return
        loadouts.append({
            "id": lo_id,
            "title": title,
            "roleBadge": role_badge,
            "pylons": [make_pylon_label(weapons_db[w]) for w in cleaned],
            "tactic": tactic,
            "weaponIds": cleaned,
        })

    low_alt_bomb_tactic = (
        "Clear SPI (Alt+MMB) for CCIP, fly tree-top down armor columns with S-Series ripple."
        if (has_ccip or has_ccrp)
        else "Dive 20–30° with a 1.5s fuse delay onto depots or columns (no CCIP computer)."
    )

    cm_note = (
        "Keep countermeasures ready and notch radar threats."
        if has_cm
        else "No flares/chaff—rely on speed, terrain masking, and early energy breaks."
    )

    if not has_precision_a2g and is_fighter:
        w1 = bvr_aams[:2] + best_ir + best_cm + best_tank
        add_card(
            f"{uid}-lo-1",
            "1. BVR / AIR SUPERIORITY" if bvr_aams else "1. INTERCEPT / CAP",
            "AIR SUPERIORITY",
            w1,
            (
                "Climb fast with external fuel, scan in TWS/PD, fire radar AAMs and crank 60°."
                if (has_radar and bvr_aams)
                else f"Climb for speed advantage, slot behind distracted targets inside 2.5 km. {cm_note}"
            ),
        )

        w2 = (bvr_aams[:1] if has_radar else []) + ir_aams[:2] + best_cm + best_gun
        add_card(
            f"{uid}-lo-2",
            "2. TERRAIN-MASK AMBUSH",
            "INTERCEPTOR",
            w2,
            f"Hug terrain to mask RWR signature and ambush distracted strikers or nuke carriers. {cm_note}",
        )

        w3 = ir_aams[:2] + best_cm + best_gun + best_tank
        add_card(
            f"{uid}-lo-3",
            "3. HIGH-CM MERGE / DOGFIGHT" if has_cm else "3. GUN / ENERGY DOGFIGHT",
            "CLOSE COMBAT",
            w3,
            (
                "Dump tank on merge, keep periodic countermeasures ready, and look for IR shots."
                if has_cm
                else "Jettison drop tank before merging; use cannon and energy retention (no flares/chaff)."
            ),
        )

        if has_unguided_only:
            w4 = retarded[:2] + rockets[:1] + best_ir + best_cm + best_gun
            add_card(
                f"{uid}-lo-4",
                "4. SECONDARY DECK STRIKE",
                "LOW-ALT CAS",
                w4,
                low_alt_bomb_tactic,
            )
    else:
        strike_primary = (sead_arms[:1] + sead_glide[:2]) or lgbs[:1] or agms[:1] or retarded[:1]
        w1 = strike_primary + best_ir + best_tgp + best_tank + best_cm
        if sead_arms:
            tactic1 = "Launch anti-radiation missiles at active SAM radars and ripple standoff bombs before breaking cold."
        elif sead_glide or lgbs:
            tactic1 = (
                "Set SPI via Pod/CCRP and ripple standoff ordnance to saturate active SAMs before breaking cold."
                if has_tgp
                else "Toss or dive-bomb static depots via CCRP/CCIP and break low behind terrain."
            )
        elif agms:
            tactic1 = (
                "Pop up outside SHORAD range, lock SAMs in Pod/seeker and break cold."
                if has_tgp
                else "Line up nose outside gun-AA range, fire MCLOS/SACLOS AGM visually and steer booster flare onto target."
            )
        else:
            tactic1 = low_alt_bomb_tactic

        add_card(f"{uid}-lo-1", "1. SEAD & DEPOT SATURATION" if has_precision_a2g else "1. LOW-ALT STRIKE", "PRIMARY STRIKE", w1, tactic1)

        hunter_primary = agms[:2] or sead_arms[:1] or lgbs[:2] or sead_glide[:1] or rockets[:1]
        w2 = hunter_primary + best_ir + best_tgp + best_cm
        tactic2 = (
            "Pop up outside SHORAD range, lock active SPAAs in thermals, double-tap and terrain-mask."
            if has_tgp
            else "Fly low pop-up passes against radar/AA trucks using manual command AGMs or CCIP rockets."
        )
        add_card(f"{uid}-lo-2", "2. MULTI-ROLE / SPAA HUNTER", "FLEX CAS", w2, tactic2)

        w3 = best_aam + best_cm + best_tank + best_gun
        if w3:
            add_card(
                f"{uid}-lo-3",
                "3. PURE CAP / NUKE INTERCEPTOR" if has_radar else "3. DEFENSIVE CAP / AMBUSH",
                "AIR SUPERIORITY" if has_radar else "AMBUSH / SURVIVABILITY",
                w3,
                (
                    f"Drop heavy A2G ordnance, scan in TWS/PD, and intercept enemy strikers or nuke carriers. {cm_note}"
                    if has_radar
                    else f"Stay low and ambush distracted strikers with IR missiles or cannons. {cm_note}"
                ),
            )

        if asms:
            w4 = asms[:1] + sead_glide[:1] + best_ir + best_cm
            add_card(
                f"{uid}-lo-4",
                "4. ANTI-SHIP / HEAVY STRIKE",
                "NAVAL / STANDOFF",
                w4,
                "Skim below radar horizon to 15–25 km, pop up to lock surface targets, ripple ASMs and dive cold.",
            )
        elif retarded or rockets:
            w4 = retarded[:2] + rockets[:1] + best_gun + best_ir + best_cm
            add_card(
                f"{uid}-lo-4",
                "4. DECK-LEVEL COLUMN BUSTER",
                "LOW-ALT CAS",
                w4,
                low_alt_bomb_tactic,
            )

    # Guarantee at least 1 card even for pure-gun Cold War jets without pylons
    if not loadouts:
        fallback_w = best_tank + best_gun + wids[:2]
        if fallback_w:
            add_card(
                f"{uid}-lo-1",
                "1. PURE GUNFIGHTER / INTERCEPT",
                "ENERGY FIGHTER",
                fallback_w,
                f"Pure cannon dogfighter—use altitude/speed advantage and jettison drop tank before merging. {cm_note}",
            )
        else:
            loadouts.append({
                "id": f"{uid}-lo-1",
                "title": "1. PURE GUNFIGHTER / INTERCEPT",
                "roleBadge": "CANNON ONLY",
                "pylons": ["Internal Cannons"],
                "tactic": f"Clean airframe without external ordnance—use energy tactics and cannons. {cm_note}",
                "weaponIds": ["internal_cannons"] if "internal_cannons" in weapons_db else [],
            })

    return {
        "source": "generated",
        "displayName": ac["displayName"],
        "theater": f"NUCLEAR ESCALATION // {ac['nationCode']}",
        "sensorLabel": None,
        "loadouts": loadouts,
    }


def main() -> None:
    aircraft = json.loads(AIRCRAFT_PATH.read_text(encoding="utf-8"))
    weapons_db = json.loads(WEAPONS_DB_PATH.read_text(encoding="utf-8"))
    overrides = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8")) if OVERRIDES_PATH.exists() else {}

    out: Dict[str, Any] = {}
    override_count = 0
    for ac in aircraft:
        entry = generate_for_aircraft(ac, weapons_db, overrides)
        if entry["source"] == "custom_override":
            override_count += 1
        out[ac["id"]] = entry

    OUT_PATH.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[generate_loadouts] Generated loadouts for {len(out)} aircraft ({override_count} custom overrides) -> {OUT_PATH.relative_to(ROOT_DIR)}")


if __name__ == "__main__":
    main()
