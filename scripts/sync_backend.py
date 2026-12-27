"""Sync everything the backend OCR server needs, from frontend public/Data/ and Encore.

Single source of truth for the backend's Data/ directory, doing two things.

First, transform the frontend JSONs into the simpler shapes the backend matches OCR names against,
and copy the stat files across.

Second, fetch every SIFT template the backend matches against, keyed by CDN id and saved as WebP:

  Elements   -> backend/Data/Elements/<id>.webp     (Encore FetterGroup icons)
  Characters -> backend/Data/Characters/<id>.webp   (Encore FormationRoleCard splash)
  Weapons    -> backend/Data/Weapons/<id>.webp      (Encore weapon Icon)
  Echoes     -> backend/Data/Echoes/<id>.webp       (public/Data icon URL, re-encoded)

Character and weapon templates load .webp only (backend card.py _load_asset_features), and echo and
element load either, so everything standardizes on WebP.
Character and weapon icons come from Encore because the live SIFT templates were validated on those exact
images, while echo icons follow whatever source synced public/Data.
When Encore's image host is down, element, character and weapon templates fall back to the same game path
in our public/assets mirror or on Nanoka (_with_fallbacks).

Run after the data syncs, or through sync_all.py which calls this.
The --skip-*-icons and --force-*-icons flags gate each template set.
"""

from pathlib import Path
import json
import os
import argparse
import urllib.request
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor

from cdn_config import (
    CDN_BASE,
    encore_request_json,
    request_json_with_retry,
    write_bytes_atomic,
    write_json_atomic,
)

try:
    import requests
except ImportError:
    requests = None

try:
    import cv2
    import numpy as np
except ImportError:
    cv2 = None
    np = None

SCRIPTS_DIR = Path(__file__).resolve().parent
FRONTEND_PUBLIC = SCRIPTS_DIR.parent / "public"
FRONTEND_DATA = FRONTEND_PUBLIC / "Data"
BACKEND_DATA = SCRIPTS_DIR.parent.parent / "backend" / "Data"
BACKEND_ELEMENTS = BACKEND_DATA / "Elements"
BACKEND_CHARACTERS = BACKEND_DATA / "Characters"
BACKEND_WEAPONS = BACKEND_DATA / "Weapons"
BACKEND_ECHOES = BACKEND_DATA / "Echoes"

UA = {"User-Agent": "wuwabuilds-backend-sync/1.0"}
ICON_WORKERS = 16
WEBP_QUALITY = 95
NANOKA_ASSETS = "https://static.nanoka.cc/assets/ww/"
# Nanoka converts uncached files on first request, which can take most of a minute
NANOKA_TIMEOUT = 120

def _encore_json(route: str):
    """Fetch an Encore English route, failing over between Encore hosts."""
    if requests is None:
        raise RuntimeError("requests is required to fetch Encore data")
    return encore_request_json(requests, "en", route, headers=UA)


def _frontend_fetter_ids() -> frozenset[int]:
    path = FRONTEND_DATA / "Fetters.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise ValueError(f"Expected a JSON array in {path}")
    ids = {
        int(row["id"])
        for row in payload
        if isinstance(row, dict) and row.get("id") is not None
    }
    if not ids:
        raise ValueError(f"No fetter IDs found in {path}")
    return frozenset(ids)


def _encore_rows(payload) -> list:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for value in payload.values():
            if isinstance(value, list):
                return value
    return []


def _source_bytes(src: str | Path) -> bytes:
    """src is either a URL or a local file mirrored into frontend public/assets/."""
    if isinstance(src, Path):
        return src.read_bytes()
    timeout = NANOKA_TIMEOUT if src.startswith(NANOKA_ASSETS) else 30
    req = urllib.request.Request(src, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _with_fallbacks(encore_url: str, nanoka_first: bool = False) -> list[str | Path]:
    """Encore URL, then the same game path from our mirror and from Nanoka, for when Encore's image host is down

    Mirrored character splashes and set icons are pixel-identical to Encore's, weapon icons differ slightly
    and Nanoka's are closer, so weapons try Nanoka before the mirror
    """
    path = urlparse(encore_url).path
    idx = path.find("/UIResources/")
    if idx < 0:
        return [encore_url]
    rel = path[idx + 1:]
    mirror = FRONTEND_PUBLIC / "assets" / rel
    nanoka = NANOKA_ASSETS + rel
    fallbacks: list[str | Path] = [nanoka, mirror] if nanoka_first else [mirror, nanoka]
    return [encore_url] + [f for f in fallbacks if not isinstance(f, Path) or f.exists()]


def _needs_reencode(src: str | Path) -> bool:
    """True when a source has to be decoded and re-encoded, as a Wuthery PNG fallback does.

    Encore URLs and mirrored /assets/ files are already WebP and pass straight through
    """
    suffix = src.suffix if isinstance(src, Path) else Path(urlparse(src).path).suffix
    return suffix.lower() != ".webp"


def _save_webp(raw: bytes, dest: Path, reencode: bool) -> None:
    """Write image bytes to dest as WebP.

    Encore icons are already WebP, so reencode=False writes the bytes straight through
    A non-WebP source needs reencode=True, which decodes and re-encodes through OpenCV
    """
    if not reencode:
        write_bytes_atomic(dest, raw)
        return
    if cv2 is None or np is None:
        raise RuntimeError("cv2 + numpy required to re-encode non-WebP source to WebP")
    # Alpha kept because the backend draws echo templates over the card's colour, and without it leftover colours become art
    img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)
    if img is None:
        raise RuntimeError("could not decode downloaded image")
    temp_path = dest.with_name(f".{dest.stem}.{os.getpid()}.tmp.webp")
    try:
        if not cv2.imwrite(str(temp_path), img, [cv2.IMWRITE_WEBP_QUALITY, WEBP_QUALITY]):
            raise RuntimeError("could not write WebP")
        os.replace(temp_path, dest)
    finally:
        temp_path.unlink(missing_ok=True)


def _download_icons(tasks: list[tuple[str, str | Path, Path]], force: bool, reencode, label: str) -> int:
    """Fetch the missing icons, or all of them under force, and return how many were fetched.

    tasks entries are (id, src, dest) where src is a URL, a mirrored local file, or a list of them tried in order
    reencode is True, False, or "auto" to decide per source by suffix
    "auto" lets echo icons take Encore or mirrored WebP for free while still handling a Wuthery PNG
    """
    todo = [t for t in tasks if force or not t[2].exists()]
    skipped = len(tasks) - len(todo)
    if not todo:
        print(f"  {label}: all {len(tasks)} present, nothing to fetch")
        return 0

    def work(item):
        tid, srcs, dest = item
        srcs = srcs if isinstance(srcs, list) else [srcs]
        errs = []
        for i, src in enumerate(srcs):
            re = _needs_reencode(src) if reencode == "auto" else reencode
            try:
                _save_webp(_source_bytes(src), dest, re)
                if i:
                    print(f"    ~ {tid}: fell back to {src}")
                return tid, None
            except Exception as exc:  # noqa: BLE001
                errs.append(str(exc))
        return tid, "; ".join(errs)

    downloaded = errors = 0
    with ThreadPoolExecutor(max_workers=ICON_WORKERS) as pool:
        for tid, err in pool.map(work, todo):
            if err:
                errors += 1
                print(f"    x {tid}: {err}")
            else:
                downloaded += 1
    print(f"  {label}: {downloaded} downloaded, {skipped} skipped, {errors} errors")
    if errors:
        raise RuntimeError(f"{label}: {errors} download(s) failed")
    return downloaded


def _encore_fetter_groups() -> dict[int, dict]:
    data = _encore_json("echo")
    rows = data.get("Echo") if isinstance(data, dict) else data
    groups: dict[int, dict] = {}
    for echo in rows or []:
        for group in echo.get("FetterGroups") or []:
            group_id = group.get("Id")
            icon = group.get("Icon")
            if isinstance(group_id, int) and isinstance(icon, str) and icon:
                groups.setdefault(group_id, group)
    return groups


def sync_element_templates(dry_run: bool, force: bool) -> int:
    groups = _encore_fetter_groups()
    tasks: list[tuple[str, list[str | Path], Path]] = []
    missing: list[int] = []
    for group_id in sorted(_frontend_fetter_ids()):
        group = groups.get(group_id)
        if not group:
            missing.append(group_id)
            continue
        url = group.get("Icon")
        suffix = Path(urlparse(url).path).suffix or ".webp"
        tasks.append((str(group_id), _with_fallbacks(url), BACKEND_ELEMENTS / f"{group_id}{suffix}"))
    if missing:
        raise RuntimeError(f"Encore did not return fetter group IDs: {missing}")
    if dry_run:
        n = sum(1 for _, _, d in tasks if force or not d.exists())
        print(f"  Element icons: {n}/{len(tasks)} to refresh -> {BACKEND_ELEMENTS}")
        return n
    BACKEND_ELEMENTS.mkdir(parents=True, exist_ok=True)
    # Element sources may not be WebP, so they pass through in their native suffix, which the loader accepts
    # Skipping the re-encode keeps cv2 from becoming a hard dependency here
    return _download_icons(tasks, force, reencode=False, label="Element icons")


def sync_character_icons(dry_run: bool, force: bool) -> int:
    ids = [str(c.get("Id", "")).strip() for c in _encore_rows(_encore_json("character"))]
    ids = [i for i in ids if i]
    # Each splash URL costs a per-character detail call, so resolve only the ids we need
    needed = [i for i in ids if force or not (BACKEND_CHARACTERS / f"{i}.webp").exists()]
    if dry_run:
        print(f"  Character icons: {len(needed)}/{len(ids)} to fetch -> {BACKEND_CHARACTERS}")
        return len(needed)
    BACKEND_CHARACTERS.mkdir(parents=True, exist_ok=True)
    if not needed:
        print(f"  Character icons: all {len(ids)} present")
        return 0
    print(f"  Character icons: resolving {len(needed)} splash URLs from Encore...")

    def resolve(cid: str) -> tuple[str, str | None]:
        try:
            detail = _encore_json(f"character/{cid}")
            url = detail.get("FormationRoleCard") if isinstance(detail, dict) else None
            return cid, (url if isinstance(url, str) and url else None)
        except Exception:  # noqa: BLE001
            return cid, None

    tasks: list[tuple[str, list[str | Path], Path]] = []
    missing_url: list[str] = []
    with ThreadPoolExecutor(max_workers=ICON_WORKERS) as pool:
        for cid, url in pool.map(resolve, needed):
            if url:
                tasks.append((cid, _with_fallbacks(url), BACKEND_CHARACTERS / f"{cid}.webp"))
            else:
                missing_url.append(cid)
    if missing_url:
        raise RuntimeError(f"No character splash URL for ids: {missing_url}")
    return _download_icons(tasks, force, reencode=False, label="Character icons")


def sync_weapon_icons(dry_run: bool, force: bool) -> int:
    rows = _encore_rows(_encore_json("weapon"))
    tasks: list[tuple[str, list[str | Path], Path]] = []
    for weapon in rows:
        wid = str(weapon.get("Id", "")).strip()
        url = weapon.get("Icon")
        if wid and isinstance(url, str) and url:
            tasks.append((wid, _with_fallbacks(url, nanoka_first=True), BACKEND_WEAPONS / f"{wid}.webp"))
    if dry_run:
        n = sum(1 for _, _, d in tasks if force or not d.exists())
        print(f"  Weapon icons: {n}/{len(tasks)} to fetch -> {BACKEND_WEAPONS}")
        return n
    BACKEND_WEAPONS.mkdir(parents=True, exist_ok=True)
    return _download_icons(tasks, force, reencode=False, label="Weapon icons")


def _echo_icon_source(raw: str) -> str | Path:
    """Echoes.json icons are local /assets/ paths once mirror_images_to_public.py
    has run (it runs before this script in sync_all.py), so the mirrored file on
    disk is the source. CDN URLs still work as-is for pre-mirror snapshots."""
    if raw.startswith("/assets/"):
        return FRONTEND_PUBLIC / raw.lstrip("/")
    return raw if raw.startswith(("http://", "https://")) else CDN_BASE + raw


def sync_echo_icons(dry_run: bool, force: bool) -> int:
    echoes = json.loads((FRONTEND_DATA / "Echoes.json").read_text(encoding="utf-8"))
    tasks: list[tuple[str, str, Path]] = []
    for echo in echoes:
        eid = str(echo.get("id", "")).strip()
        raw = echo.get("icon")
        if eid and isinstance(raw, str) and raw:
            tasks.append((eid, _echo_icon_source(raw), BACKEND_ECHOES / f"{eid}.webp"))
    if dry_run:
        n = sum(1 for _, _, d in tasks if force or not d.exists())
        print(f"  Echo icons: {n}/{len(tasks)} to fetch -> {BACKEND_ECHOES}")
        return n
    BACKEND_ECHOES.mkdir(parents=True, exist_ok=True)
    # Encore icon URLs are WebP and pass through, so only a Wuthery fallback needs cv2
    return _download_icons(tasks, force, reencode="auto", label="Echo icons")


def sync_characters(dry_run: bool) -> int:
    data = json.loads((FRONTEND_DATA / "Characters.json").read_text(encoding="utf-8"))
    out = []
    for char in data:
        out.append({
            "name": char["name"]["en"],
            # CDN character id is the canonical backend and runtime id
            "id": str(char["id"]),
            "element": char["element"]["name"]["en"],
            "weaponType": char["weapon"]["name"]["en"],
        })
    if not dry_run:
        write_json_atomic(
            BACKEND_DATA / "Characters.json",
            out,
            ensure_ascii=False,
        )
    print(f"  Characters: {len(out)} entries")
    return len(out)


def sync_weapons(dry_run: bool) -> int:
    data = json.loads((FRONTEND_DATA / "Weapons.json").read_text(encoding="utf-8"))
    grouped: dict[str, list] = {}
    for weapon in data:
        type_en = weapon["type"]["name"]["en"]
        # Raw CDN weapon type name, with no legacy plural remapping
        key = type_en
        grouped.setdefault(key, []).append({
            "name": weapon["name"]["en"],
            "id": str(weapon["id"]),
        })
    if not dry_run:
        write_json_atomic(
            BACKEND_DATA / "Weapons.json",
            grouped,
            ensure_ascii=False,
        )
    total = sum(len(v) for v in grouped.values())
    print(f"  Weapons: {total} entries across {len(grouped)} types ({list(grouped.keys())})")
    return total


def sync_echoes(dry_run: bool) -> int:
    data = json.loads((FRONTEND_DATA / "Echoes.json").read_text(encoding="utf-8"))
    out = []
    valid_fetter_ids = _frontend_fetter_ids()
    for echo in data:
        echo_id = str(echo["id"])
        set_ids = [fid for fid in echo.get("fetter", []) if fid in valid_fetter_ids]
        out.append({
            "name": echo["name"].get("en") or echo_id,
            "id": echo_id,  # Always CDN ID, match what _load_from_cdn uses
            "cost": echo["cost"],
            "setIds": set_ids,
        })
    if not dry_run:
        write_json_atomic(
            BACKEND_DATA / "Echoes.json",
            out,
            ensure_ascii=False,
        )
    print(f"  Echoes: {len(out)} entries")
    return len(out)


def copy_unchanged(filename: str, dry_run: bool) -> None:
    src = FRONTEND_DATA / filename
    if not dry_run:
        write_bytes_atomic(BACKEND_DATA / filename, src.read_bytes())
    print(f"  {filename}: copied unchanged")


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync backend Data/ (JSON + all SIFT/template assets)")
    parser.add_argument("--dry-run", action="store_true", help="Preview only, no writes")
    parser.add_argument("--skip-element-icons", action="store_true", help="Skip backend element template refresh")
    parser.add_argument("--force-element-icons", action="store_true", help="Refresh existing backend element templates")
    parser.add_argument("--skip-character-icons", action="store_true", help="Skip backend character splash templates")
    parser.add_argument("--force-character-icons", action="store_true", help="Refresh existing backend character templates")
    parser.add_argument("--skip-weapon-icons", action="store_true", help="Skip backend weapon icon templates")
    parser.add_argument("--force-weapon-icons", action="store_true", help="Refresh existing backend weapon templates")
    parser.add_argument("--skip-echo-icons", action="store_true", help="Skip backend echo icon templates")
    parser.add_argument("--force-echo-icons", action="store_true", help="Refresh existing backend echo templates")
    args = parser.parse_args()

    if not FRONTEND_DATA.exists():
        print(f"ERROR: Frontend data not found: {FRONTEND_DATA}")
        print("Run sync_all.py first to fetch data from CDN.")
        return 1
    if not BACKEND_DATA.exists():
        print(f"ERROR: Backend data directory not found: {BACKEND_DATA}")
        return 1

    print(f"{'[DRY RUN] ' if args.dry_run else ''}Syncing backend Data/ from frontend public/Data/ + Encore")

    try:
        # JSON shapes the backend matches names against
        sync_characters(args.dry_run)
        sync_weapons(args.dry_run)
        sync_echoes(args.dry_run)
        copy_unchanged("EchoStats.json", args.dry_run)
        copy_unchanged("Stats.json", args.dry_run)

        # SIFT template assets, all id-keyed WebP
        if not args.skip_element_icons:
            sync_element_templates(args.dry_run, args.force_element_icons)
        if not args.skip_character_icons:
            sync_character_icons(args.dry_run, args.force_character_icons)
        if not args.skip_weapon_icons:
            sync_weapon_icons(args.dry_run, args.force_weapon_icons)
        if not args.skip_echo_icons:
            sync_echo_icons(args.dry_run, args.force_echo_icons)
    except Exception as error:
        print(f"ERROR: Backend sync failed: {error}")
        return 1

    print("Backend sync complete." if not args.dry_run else "Dry run complete, nothing written.")
    return 0


if __name__ == "__main__":
    exit(main())
