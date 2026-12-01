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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--fetch", action="store_true")
    args = parser.parse_args()
    if (args.data_dir / "revision.txt").read_text(encoding="utf-8").strip() != REVISION:
        raise ValueError("Unexpected SEC index revision")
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
