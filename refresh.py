#!/usr/bin/env python3
"""Refresh official Econt and Speedy office lists into data/offices.json.

Econt: public POST to Nomenclatures/getOffices (no account needed).
Speedy: official public map https://services.speedy.bg/officesmap_v2/
        plus POST getOfficeDetails.php for each office (no account needed).

Optional fallback, if the public map changes:
  SPEEDY_USERNAME and SPEEDY_PASSWORD for POST https://api.speedy.bg/v1/location/office
  (same login as services.speedy.bg; request access from api@speedy.bg).

Does not invent offices. Skips Econt logistics centers (ЛЛЦ/НЛЦ) and mobile stations.
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
UA = "Mozilla/5.0 (compatible; bg-courier-locator/1.0)"
SOFIA = timezone(timedelta(hours=2), name="Europe/Sofia")

ECONT_URL = "https://ee.econt.com/services/Nomenclatures/NomenclaturesService.getOffices.json"
SPEEDY_MAP = "https://services.speedy.bg/officesmap_v2/?lang=bg"
SPEEDY_DETAILS = "https://services.speedy.bg/officesmap_v2/getOfficeDetails.php"
SPEEDY_API = "https://api.speedy.bg/v1/location/office"


def dashfix(s: str) -> str:
    return (s or "").replace("\u2013", "-").replace("\u2014", "-").replace("\u2212", "-").strip()


def http_json(url: str, payload=None, method: str | None = None) -> dict | str:
    data = None
    headers = {"User-Agent": UA, "Accept": "*/*"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
        method = method or "POST"
    req = urllib.request.Request(url, data=data, headers=headers, method=method or "GET")
    with urllib.request.urlopen(req, timeout=90) as r:
        body = r.read()
    if not body:
        return {}
    text = body.decode("utf-8", "replace")
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return text


def fetch_econt() -> list[dict]:
    raw = http_json(ECONT_URL, {"countryCode": "BGR"})
    offices = raw.get("offices") if isinstance(raw, dict) else None
    if not offices:
        raise SystemExit("Econt getOffices returned no offices")
    rows = []
    skipped = Counter()
    for o in offices:
        name = dashfix(o.get("name") or "")
        if re.search(r"\b(ЛЛЦ|НЛЦ)\b", name) or name.lower().startswith("test"):
            skipped["econt_lc"] += 1
            continue
        if o.get("isMPS"):
            skipped["econt_mps"] += 1
            continue
        addr = o.get("address") or {}
        city = addr.get("city") or {}
        rec = {
            "id": str(o.get("code") or o.get("id")),
            "courier": "econt",
            "type": "box" if o.get("isAPS") else "office",
            "name": name,
            "city": dashfix(city.get("name") or ""),
            "zip": (city.get("postCode") or addr.get("zip") or "").strip(),
            "address": dashfix(addr.get("fullAddress") or ""),
        }
        if city.get("nameEn"):
            rec["cityEn"] = city["nameEn"].strip()
        if o.get("nameEn"):
            rec["nameEn"] = dashfix(o["nameEn"])
        rows.append(rec)
    return rows, skipped


def parse_speedy_map(html: str) -> list[dict]:
    i = html.find("var speedy_offices = ")
    if i < 0:
        raise SystemExit("Could not find speedy_offices in the official map HTML")
    recs = []
    for m in re.finditer(
        r"oID:\s*(\d+),\s*officeName:\s*'((?:\\'|[^'])*)'.*?officeType:\s*'([^']+)'",
        html[i:],
        re.S,
    ):
        recs.append({"id": m.group(1), "name": m.group(2).replace("\\'", "'"), "type": m.group(3)})
    if not recs:
        raise SystemExit("speedy_offices parsed empty")
    return recs


def fetch_speedy_details(oid: str) -> dict:
    data = http_json(SPEEDY_DETAILS, {"officeId": int(oid)})
    if not isinstance(data, dict) or not data.get("office"):
        raise RuntimeError(f"no details for {oid}")
    return data["office"]


def fetch_speedy_public() -> list[dict]:
    html = http_json(SPEEDY_MAP)
    if not isinstance(html, str):
        html = json.dumps(html)
    recs = parse_speedy_map(html)
    skipped = Counter()
    rows = []
    errors = []

    def one(rec):
        return rec, fetch_speedy_details(rec["id"])

    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(one, rec) for rec in recs]
        for fut in as_completed(futs):
            try:
                rec, o = fut.result()
            except Exception as e:
                errors.append(str(e))
                continue
            typ = rec["type"]
            typ = "box" if typ == "APT" or "АВТОМАТ" in (o.get("name") or "") else "office"
            if not o.get("pickUpAllowed", True):
                skipped["speedy_nopickup"] += 1
                continue
            addr = o.get("address") or {}
            item = {
                "id": str(o.get("id") or rec["id"]),
                "courier": "speedy",
                "type": typ,
                "name": dashfix(o.get("name") or rec["name"]),
                "city": dashfix(addr.get("siteName") or ""),
                "zip": (addr.get("postCode") or "").strip(),
                "address": dashfix(addr.get("fullAddressString") or addr.get("localAddressString") or ""),
            }
            if o.get("nameEn"):
                item["nameEn"] = dashfix(o["nameEn"])
            rows.append(item)
    if errors and not rows:
        raise SystemExit("Speedy details failed: " + errors[0])
    skipped["speedy_detail_errors"] = len(errors)
    return rows, skipped


def fetch_speedy_api() -> list[dict]:
    user = os.environ.get("SPEEDY_USERNAME", "").strip()
    password = os.environ.get("SPEEDY_PASSWORD", "").strip()
    if not user or not password:
        raise SystemExit("Set SPEEDY_USERNAME and SPEEDY_PASSWORD for the official API fallback")
    data = http_json(SPEEDY_API, {"userName": user, "password": password, "language": "BG", "countryId": 100})
    offices = data.get("offices") if isinstance(data, dict) else None
    if not offices:
        raise SystemExit("Speedy API returned no offices: " + json.dumps(data, ensure_ascii=False)[:400])
    rows = []
    skipped = Counter()
    for o in offices:
        typ = o.get("type") or ""
        typ = "box" if typ == "APT" else "office"
        if not o.get("pickUpAllowed", True):
            skipped["speedy_nopickup"] += 1
            continue
        addr = o.get("address") or {}
        rec = {
            "id": str(o.get("id")),
            "courier": "speedy",
            "type": typ,
            "name": dashfix(o.get("name") or ""),
            "city": dashfix(addr.get("siteName") or ""),
            "zip": (addr.get("postCode") or "").strip(),
            "address": dashfix(addr.get("fullAddressString") or ""),
        }
        if o.get("nameEn"):
            rec["nameEn"] = dashfix(o["nameEn"])
        rows.append(rec)
    return rows, skipped


def count(rows, **kw):
    return sum(1 for r in rows if all(r.get(k) == v for k, v in kw.items()))


def main() -> int:
    DATA.mkdir(parents=True, exist_ok=True)
    econt, skip_e = fetch_econt()
    print("Econt", len(econt), dict(skip_e))
    use_api = "--speedy-api" in sys.argv or os.environ.get("SPEEDY_USE_API") == "1"
    if use_api:
        speedy, skip_s = fetch_speedy_api()
        speedy_source = SPEEDY_API
    else:
        try:
            speedy, skip_s = fetch_speedy_public()
            speedy_source = SPEEDY_DETAILS
        except Exception as e:
            print("Public Speedy map failed:", e)
            if os.environ.get("SPEEDY_USERNAME"):
                print("Trying official Speedy API with provided credentials...")
                speedy, skip_s = fetch_speedy_api()
                speedy_source = SPEEDY_API
            else:
                raise
    print("Speedy", len(speedy), dict(skip_s))
    offices = econt + speedy
    offices.sort(key=lambda r: (r["courier"], r["type"], r["city"].lower(), r["name"].lower(), r["id"]))
    now = datetime.now(SOFIA).strftime("%Y-%m-%d")
    skip = Counter(skip_e) + Counter(skip_s)
    payload = {
        "updated": now,
        "timezone": "Europe/Sofia",
        "sources": {
            "econt": ECONT_URL,
            "speedy": speedy_source,
            "speedy_map": SPEEDY_MAP,
        },
        "counts": {
            "total": len(offices),
            "econt_office": count(econt, type="office"),
            "econt_box": count(econt, type="box"),
            "speedy_office": count(speedy, type="office"),
            "speedy_box": count(speedy, type="box"),
        },
        "skipped": dict(skip),
        "offices": offices,
    }
    out = DATA / "offices.json"
    out.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("Wrote", out, "bytes", out.stat().st_size, payload["counts"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
