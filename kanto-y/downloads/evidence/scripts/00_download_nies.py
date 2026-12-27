"""Fetch the NIES catalog and the six-prefecture KANTO-Y snapshot.

Run from the project root with Python 3.11+ and curl. Downloads use the publicly
documented site flow reflected by https://tenbou.nies.go.jp/download/download.js.
The site accepts bulk selection; file-by-file HTTP Range transfers preserve
progress on slow or interrupted connections.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
import csv
import hashlib
import json
from pathlib import Path
import re
import subprocess
from time import sleep
from urllib.parse import urljoin
from zipfile import BadZipFile, ZipFile


BASE_URL = "https://tenbou.nies.go.jp"
PAGE_URL = BASE_URL + "/download/"
API_URL = PAGE_URL + "api/"
RAW_DIR = Path("01_Raw_Data/NIES")
OUTPUT_DIR = Path("02_Processed_Data")
PREFECTURES = ["08", "09", "10", "11", "13", "14"]
YEARS = ["2022", "2023", "2024"]
JST = timezone(timedelta(hours=9), "JST")


def curl(url, *args, timeout=20):
    return subprocess.run(
        ["curl", "-4", "-fsSL", "--connect-timeout", "10", "--max-time", str(timeout),
         "--referer", PAGE_URL, *args, url],
        capture_output=True, check=False,
    )


def request_json(endpoint, **form):
    args = [argument for key, value in form.items() for argument in
            ("--data-urlencode", f"{key}={value if isinstance(value, str) else json.dumps(value)}")]
    for attempt in range(16):
        reply = curl(API_URL + endpoint, *args)
        if reply.returncode == 0:
            result = json.loads(reply.stdout)
            if result.get("status") != "":
                raise ValueError(f"NIES endpoint {endpoint} returned {result}")
            return result
        sleep(min(1 + attempt, 5))
    raise OSError(f"NIES endpoint {endpoint} failed: {reply.stderr.decode(errors='replace')}")


def get_catalog(kind):
    path = RAW_DIR / f"catalog-{kind}.json"
    if path.exists():
        result = json.loads(path.read_text(encoding="utf-8"))
    else:
        result = request_json("searchfile.php", type=kind, prefs=PREFECTURES, years=YEARS, materials=[])
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    pattern = re.compile(r"j(\d{2})_(\d{4})[.]zip" if kind == "tj" else r"TM(\d{4})00(\d{2})[.]zip")
    observed = []
    for entry in result["files"]:
        match = pattern.fullmatch(entry["name"])
        if not match:
            raise ValueError(f"Unexpected name in official catalog: {entry}")
        pref, year = match.groups() if kind == "tj" else match.groups()[::-1]
        observed.append((pref, year))
    expected = {(pref, year) for pref in PREFECTURES for year in YEARS}
    if set(observed) != expected or len(observed) != len(expected):
        raise ValueError(f"Catalog coverage differs from project scope: {observed}")
    return result["files"]


def zip_matches_catalog(path, size):
    if not path.exists() or path.stat().st_size != size:
        return False
    try:
        with ZipFile(path) as archive:
            return archive.testzip() is None
    except (BadZipFile, OSError):
        return False


def artifact(kind, entry):
    name, size = entry["name"], entry["size"]
    path = RAW_DIR / name
    source_url = API_URL + "archivedownload.php"
    if not zip_matches_catalog(path, size):
        resume_path = path.with_suffix(".resume")
        if resume_path.exists() and resume_path.stat().st_size >= size and not zip_matches_catalog(resume_path, size):
            resume_path.unlink()
        if kind == "tm":
            for attempt in range(20):
                reply = curl(source_url, "--data-urlencode", f"type={kind}", "--data-urlencode", f"file={name}",
                             "--output", str(resume_path))
                if reply.returncode == 0 and resume_path.stat().st_size == size:
                    break
                sleep(min(1 + attempt, 5))
        else:
            result = request_json("archivefile.php", type=kind, files=[name])
            source_url = urljoin(BASE_URL, result["download"])
            if not source_url.startswith(BASE_URL + "/zip/") or result["size"] != size:
                raise ValueError(f"Archive route does not match catalog: {name}")
            for attempt in range(36):
                if resume_path.exists() and resume_path.stat().st_size == size:
                    break
                reply = curl(source_url, "--continue-at", "-", "--output", str(resume_path), timeout=52)
                if resume_path.exists() and resume_path.stat().st_size == size:
                    break
                if b"404" in reply.stderr or b"403" in reply.stderr:
                    result = request_json("archivefile.php", type=kind, files=[name])
                    source_url = urljoin(BASE_URL, result["download"])
                sleep(min(1 + attempt, 5))
        if not resume_path.exists() or resume_path.stat().st_size != size:
            raise OSError(f"Incomplete download of {name}; local partial is kept for resumption")
        if not zip_matches_catalog(resume_path, size):
            raise OSError(f"CRC verification failed: {name}")
        resume_path.replace(path)
    print(f"Verified {name} ({size:,} bytes)", flush=True)
    with path.open("rb") as raw_file:
        sha256 = hashlib.file_digest(raw_file, "sha256").hexdigest()
    return {
        "source": "National Institute for Environmental Studies / Environmental Observatory",
        "product": "confirmed hourly observations" if kind == "tj" else "monitoring station attributes",
        "fiscal_year": name[4:8] if kind == "tj" else name[2:6],
        "prefecture_code": name[1:3] if kind == "tj" else name[8:10],
        "file": path.as_posix(), "nies_archive": name, "bytes": size,
        "sha256": sha256,
        "source_url": PAGE_URL,
        "download_url": source_url,
        "download_transport": f"POST type={kind}&file={name} or GET /zip path from official archive builder",
        "local_file_timestamp_jst": datetime.fromtimestamp(path.stat().st_mtime, JST).isoformat(timespec="seconds"),
        "release": "NIES catalog as downloaded; FY2024 released 2026-10-20",
        "license": "NIES download page permits use and requires credit when publishing results",
    }


def main():
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    entries = [(kind, entry) for kind in ("tm", "tj") for entry in reversed(get_catalog(kind))]
    with ThreadPoolExecutor(max_workers=14) as pool:
        records = list(pool.map(lambda pair: artifact(*pair), entries))
    records.sort(key=lambda row: (row["product"], row["fiscal_year"], row["prefecture_code"]))
    target = OUTPUT_DIR / "nies_data_manifest.csv"
    with target.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=records[0])
        writer.writeheader()
        writer.writerows(records)


if __name__ == "__main__":
    main()
