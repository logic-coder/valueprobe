"""Resolve historical issuer symbols from original SEC ownership filings."""

import argparse
import hashlib
import json
import re
import subprocess
import threading
import time
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import duckdb

from v4_russell_identity import COMMON_TITLE, OTHER_TITLE, share_class
from v4_sec_archive import EVIDENCE, REVISION, archived_shards, entry_filing_digest, file_hash, read_json


ACCESSION = re.compile(r"[0-9]{10}-[0-9]{2}-[0-9]{6}")
TICKER = re.compile(r"[A-Z][A-Z0-9.-]{0,9}")
SEC_ARCHIVES = "https://www.sec.gov/Archives/edgar/data/"
USER_AGENT = "ValueProbe research contact research@valueprobe.dev"


def choose_filings(paths, issuers, observed, decision):
    with duckdb.connect() as connection:
        return connection.execute(
            """
            with ownership as (
                select distinct try_cast(cik as bigint) as issuer, accessionNumber as accession, form,
                       filingDate as filed, primaryDocument as document
                from read_parquet(?) where issuer in (select unnest(?)) and form in ('3', '4', '5')
                    and filingDate >= ? and filingDate < ? and regexp_matches(primaryDocument, '\\.[xX][mM][lL]$')
            ), daily as (
                select * from ownership qualify row_number() over (partition by issuer, filed order by form desc, accession desc) = 1
            )
            select * from daily qualify row_number() over (partition by issuer order by filed desc, accession desc) <= 2
            order by issuer, filed, accession
            """,
            [paths, sorted(issuers), observed, decision],
        ).fetchall()


def parse_record(body, cik, form):
    root = ET.fromstring(body)
    if not root.tag.endswith("ownershipDocument") or root.findtext("documentType") != form:
        raise ValueError("Unexpected ownership filing type")
    if int(root.findtext("issuer/issuerCik") or 0) != cik:
        raise ValueError("Ownership filing issuer differs from the selected CIK")
    raw = (root.findtext("issuer/issuerTradingSymbol") or "").strip()
    ticker = raw.upper()
    if not TICKER.fullmatch(ticker) or ticker in ("NONE", "NA", "N.A."):
        raise ValueError("Invalid filing trading symbol")
    titles = {tag.text.strip() for tag in root.findall(".//nonDerivativeTable//securityTitle/value") if tag.text and tag.text.strip()}
    return {"ticker": ticker, "issuerName": root.findtext("issuer/issuerName"), "reportPeriod": root.findtext("periodOfReport"),
            "securityTitles": sorted(titles)}


def collect_filings(rows, saved, fetch):
    lock = threading.Lock()
    last_request = 0.0

    def collect(row):
        nonlocal last_request
        cik, accn, form, filed, document = row
        name = document.rsplit("/", 1)[-1]
        if not ACCESSION.fullmatch(accn) or not re.fullmatch(r"[A-Za-z0-9_.-]+\.xml", name, re.IGNORECASE):
            raise ValueError("Unexpected form accession or document filename")
        url = f"{SEC_ARCHIVES}{cik}/{accn.replace('-', '')}/{name}"
        path = saved / f"{cik}-{accn}.xml"
        item = {"cik": cik, "accession": accn, "filed": filed, "form": form, "source": url}
        if path.is_file():
            body = path.read_bytes()
        elif fetch:
            with lock:
                time.sleep(max(0, 0.22 - (time.monotonic() - last_request)))
                last_request = time.monotonic()
            reply = subprocess.run(["curl", "-fsSL", "--max-time", "24", "-A", USER_AGENT, url], capture_output=True, check=False)
            if reply.returncode != 0:
                return {**item, "status": "issuer-or-symbol-unverified"}
            body = reply.stdout
        else:
            return {**item, "status": "issuer-or-symbol-unverified"}
        try:
            facts = parse_record(body, cik, form)
        except (ET.ParseError, ValueError):
            return {**item, "status": "issuer-or-symbol-unverified"}
        if not path.is_file() and fetch:
            path.write_bytes(body)
        return {**item, **facts, "status": "issuer-and-symbol-verified", "contentSha256": hashlib.sha256(body).hexdigest()}

    with ThreadPoolExecutor(max_workers=6 if fetch else 1) as pool:
        return list(pool.map(collect, rows))


def russell_symbol_reconciliation(data_dir, *, fetch, check):
    registry = EVIDENCE.parent / "v4-release-roster-registration-2015.json"
    registration = read_json(registry)
    identity_path = EVIDENCE / "spdr-russell-1000-identity-leads-2015.json"
    listing_path = EVIDENCE / "spdr-russell-1000-entry-covers-2015.json"
    identity, listings = read_json(identity_path), read_json(listing_path)
    observed = registration["filings"][0]["observedAt"]
    decision = registration["decisionAt"]
    if (listings["inputSha256"][identity_path.name] != file_hash(identity_path)
            or identity["registrationSha256"] != file_hash(registry)
            or decision != listings["decisionAt"] or listings["scoredIssuers"] != 0):
        raise ValueError("Russell ownership filings require the locked, unscored roster")
    timing = read_json(EVIDENCE / "select-sector-precise-filing-dates-2015.json.gz")
    paths, hashes = archived_shards(data_dir, "submissions", "sec/submissions/filings", 92)
    if hashes != timing["submissionsShardSha256"]:
        raise ValueError("Russell ownership filings require the locked SEC filing index")
    expected = {row["cik"]: row for row in listings["securities"]}
    if len(expected) != len(listings["securities"]):
        raise ValueError("Russell ownership filings must preserve distinct issuers")
    chosen = choose_filings(paths, expected, observed, decision)
    saved = data_dir / "ownership-russell-2015"
    if fetch:
        saved.mkdir(exist_ok=True)
    by_cik = defaultdict(list)
    for row in collect_filings(chosen, saved, fetch):
        # Owner identity and transaction amounts are outside this public evidence extract.
        by_cik[row["cik"]].append({key: value for key, value in row.items() if key not in ("issuerName", "cik")})
    if not any(row["status"] == "issuer-and-symbol-verified" for filings in by_cik.values() for row in filings):
        raise ValueError("No original Russell ownership filings were available")
    rows = []
    for cik, listing in expected.items():
        filings = by_cik[cik]
        timely = [row for row in filings if row["status"] == "issuer-and-symbol-verified"
                  and observed <= (row["reportPeriod"] or "") <= row["filed"] < decision]
        ticker, expected_class = listing["ticker"], listing["expectedShareClass"]
        common_match = any(share_class(title) == expected_class and COMMON_TITLE.match(title) and not OTHER_TITLE.search(title)
                           for row in timely for title in row["securityTitles"])
        last = max((row["reportPeriod"] for row in timely), default=None)
        status = ("post-roster-symbol-conflict" if any(row["ticker"] != ticker for row in timely) else
                  "two-filing-symbol-and-class-corroborated" if len({row["filed"] for row in timely}) >= 2 and common_match else
                  "post-roster-symbol-only" if timely else "post-roster-ownership-unverified")
        rows.append({"cik": cik, "rosterLine": listing["rosterLine"], "ticker": ticker, "status": status,
                     "lastReportPeriod": last, "filings": filings})
    counts = dict(sorted(Counter(row["status"] for row in rows).items()))
    report = {"schemaVersion": 1, "role": "post-roster-primary-ownership-evidence-before-outcomes",
              "observedAt": observed, "decisionAt": decision, "scoredIssuers": 0,
              "inputSha256": {**{path.name: file_hash(path) for path in (registry, identity_path, listing_path)},
                              "entryFilingIndex": entry_filing_digest(timing)},
              "counts": counts, "rows": rows}
    target = EVIDENCE / "spdr-russell-1000-post-roster-ownership-2015.json"
    body = (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if check:
        if target.read_bytes() != body:
            raise ValueError("Russell ownership evidence differs from the archived extract")
    else:
        temporary = target.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(target)
    print(json.dumps(counts))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--fetch", action="store_true")
    parser.add_argument("--russell", action="store_true")
    args = parser.parse_args()
    if (args.data_dir / "revision.txt").read_text(encoding="utf-8").strip() != REVISION:
        raise ValueError("Unexpected SEC index revision")
    if args.russell:
        russell_symbol_reconciliation(args.data_dir, fetch=args.fetch, check=args.check)
        return
    registration_file = EVIDENCE.parent / "v4-continuation-preregistration-2015.json"
    annual_file = EVIDENCE / "select-sector-fsds-annual-map-2015.json"
    lineage_file = EVIDENCE / "select-sector-security-lineage-2015.json"
    timing_file = EVIDENCE / "select-sector-precise-filing-dates-2015.json.gz"
    universe = read_json(registration_file)["universe"]
    annual, lineage, timing = (read_json(path) for path in (annual_file, lineage_file, timing_file))
    decision = universe["decisionAt"]
    if any(item["decisionAt"] != decision for item in (annual, lineage, timing)):
        raise ValueError("Ownership filings and identity controls disagree on the decision date")
    issuers = {row["cik"] for row in annual["issuers"] if not (row["priorResearch"] or row["relatedToPriorIssuer"])}
    paths, hashes = archived_shards(args.data_dir, "submissions", "sec/submissions/filings", 92)
    if hashes != timing["submissionsShardSha256"]:
        raise ValueError("SEC filing index differs from the verified source")
    chosen = choose_filings(paths, issuers, universe["observedAt"], decision)
    saved = args.data_dir / "ownership-forms-2015"
    if args.fetch:
        saved.mkdir(exist_ok=True)
    filings = collect_filings(chosen, saved, args.fetch)
    controls = {row["cik"]: row["ticker"] for row in lineage["securities"]}
    by_cik = defaultdict(list)
    for filing in filings:
        by_cik[filing["cik"]].append(filing)
    rows = []
    for cik in sorted(issuers):
        current = by_cik[cik]
        tickers = Counter(row["ticker"] for row in current if row["status"] == "issuer-and-symbol-verified")
        repeated = len(tickers) == 1 and sum(tickers.values()) >= 2
        status = "conflicting-symbols" if len(tickers) > 1 else "repeated-symbol" if repeated else "single-filing-symbol" if tickers else "symbol-pending"
        control = controls.get(cik)
        rows.append({"cik": cik, "status": status, "tickers": dict(sorted(tickers.items())), "filings": current,
                     "knownHistoricalTicker": control, "knownHistoricalTickerAttested": control in tickers if control else None})
    counts = dict(Counter(row["status"] for row in rows))
    counts["verifiedOriginalFilings"] = sum(row["status"] == "issuer-and-symbol-verified" for row in filings)
    counts["matchedExistingSecurityControls"] = sum(row["knownHistoricalTickerAttested"] is True for row in rows)
    counts["newRepeatedHistoricalSymbolLeads"] = sum(row["status"] == "repeated-symbol" and not row["knownHistoricalTicker"] for row in rows)
    report = {"schemaVersion": 1, "role": "historical-symbol-and-share-class-leads-awaiting-exchange-verification",
              "decisionAt": decision, "indexRevision": REVISION, "inputSha256": {
                  **{path.name: file_hash(path) for path in (annual_file, lineage_file, registration_file)},
                  "entryFilingIndex": entry_filing_digest(timing)},
              "counts": counts, "issuers": rows, "scoredIssuers": 0}
    output = EVIDENCE / "select-sector-insider-symbols-2015.json"
    body = (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if args.check:
        if output.read_bytes() != body:
            raise ValueError("Historical symbol inventory differs from the archived output")
    else:
        temporary = output.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(output)
    print(json.dumps(counts, indent=2))


if __name__ == "__main__":
    main()
