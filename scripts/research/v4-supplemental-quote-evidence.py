"""Reconcile entry prices for the frozen supplemental cohort using public archives."""

import argparse
import csv
import io
import json
import re
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from zipfile import ZipFile

from v4_sec_archive import EVIDENCE, file_hash, read_json
from v4_sec_settlement import read_settlement, same_price
from v4_wiki_archive import ARCHIVE_MD5, wiki_bars


OWNERSHIP_SOURCE = "https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/2015q1_form345.zip"
OWNERSHIP_SHA256 = "36698eefccea88e8737868a43eb6dd2e0c726f2d026bce3dd0fcacdef382dfd6"
SETTLEMENT_ROOT = "https://www.sec.gov/files/data/frequently-requested-foia-document-fails-deliver-data/"


def filing_date(value):
    return datetime.strptime(value, "%d-%b-%Y").date().isoformat()


def ownership_filings(path, observed, decision):
    by_accession = {}
    with ZipFile(path) as archive, io.TextIOWrapper(archive.open("SUBMISSION.tsv"), encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, delimiter="\t")
        columns = {"ACCESSION_NUMBER", "ISSUERCIK", "ISSUERTRADINGSYMBOL", "DOCUMENT_TYPE", "FILING_DATE"}
        if not columns <= set(reader.fieldnames or []):
            raise ValueError("Unexpected SEC ownership submission columns")
        for row in reader:
            if row["DOCUMENT_TYPE"] not in {"3", "4", "5"}:
                continue
            date = filing_date(row["FILING_DATE"])
            if not observed <= date < decision:
                continue
            accession, cik = row["ACCESSION_NUMBER"], row["ISSUERCIK"]
            if accession in by_accession or not re.fullmatch(r"\d{10}-\d{2}-\d{6}", accession) or not cik.isdecimal():
                raise ValueError(f"Invalid historical submission identifier: {accession}")
            ticker = row["ISSUERTRADINGSYMBOL"].strip().upper()
            if not re.fullmatch(r"[A-Z][A-Z0-9.-]{0,9}", ticker) or ticker in {"NONE", "NA", "N.A."}:
                continue
            by_accession[accession] = {"cik": int(cik), "ticker": ticker, "accession": accession,
                                       "filed": date, "form": row["DOCUMENT_TYPE"]}
    return by_accession


def read_verified_settlements(cache, reference, tickers):
    session = reference["securitySettlementSession"]
    if session != "20150304":
        raise ValueError("Unverified settlement session for this cohort")
    series = defaultdict(list)
    approved = {row["source"]: row["sha256"] for row in reference["sources"]}
    for name in ("cnsfails201502b.zip", "cnsfails201503a.zip"):
        path = cache / name
        if file_hash(path) != approved.get(SETTLEMENT_ROOT + name):
            raise ValueError(f"Settlement archive hash differs from the original quote audit: {name}")
        for row in read_settlement(path, tickers):
            if row["settlementDate"] <= session:
                series[row["ticker"]].append(row)
    result = {}
    for ticker in tickers:
        rows = series[ticker]
        close = [row for row in rows if row["settlementDate"] == session]
        result[ticker] = close[0] if len(close) == 1 and len({row["cusip"] for row in rows}) == 1 else None
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    roster_path = EVIDENCE / "select-sector-spdr-supplement-2014.json"
    leads_path = EVIDENCE / "select-sector-fsds-supplemental-identities-2015.json"
    xml_controls_path = EVIDENCE / "select-sector-insider-symbols-2015.json"
    settlement_control_path = EVIDENCE / "select-sector-settlement-identity-audit-2015.json"
    roster, leads, controls, settlement_control = map(read_json, (roster_path, leads_path, xml_controls_path, settlement_control_path))
    observed, decision = roster["observedAt"], roster["decisionAt"]
    if any(source["decisionAt"] != decision for source in (leads, controls, settlement_control)) or (
        leads["inputSha256"][roster_path.name] != file_hash(roster_path)
    ):
        raise ValueError("Supplemental quote sources disagree on the registered entry cohort")
    if observed != settlement_control["portfolioAsOf"]:
        raise ValueError("Supplemental holdings cannot use another portfolio anchor date")

    ownership = args.data_dir / "2015q1_form345-complete.zip"
    if file_hash(ownership) != OWNERSHIP_SHA256:
        raise ValueError("SEC ownership archive differs from the reviewed quarter")
    reports = ownership_filings(ownership, observed, decision)
    checked_controls = 0
    for issuer in controls["issuers"]:
        for control in issuer["filings"]:
            report = reports.get(control["accession"])
            if report is None or control["status"] != "issuer-and-symbol-verified":
                continue
            if any(control[field] != report[field] for field in ("cik", "filed", "ticker", "form")):
                raise ValueError(f"Ownership archive differs from original XML: {control['accession']}")
            checked_controls += 1
    if not checked_controls:
        raise ValueError("Ownership archive has no overlap with reviewed original XML")

    targets = [row for row in leads["rows"] if row["status"] == "pending-security-and-succession-verification"]
    if len({row["matches"][0]["cik"] for row in targets}) != len(targets):
        raise ValueError("Supplemental securities must carry distinct issuer leads")
    by_cik, by_ticker = defaultdict(list), defaultdict(set)
    for row in reports.values():
        by_cik[row["cik"]].append(row)
        by_ticker[row["ticker"]].add(row["cik"])
    securities = []
    for holding in targets:
        cik = holding["matches"][0]["cik"]
        dates = defaultdict(set)
        for filing in by_cik[cik]:
            dates[filing["ticker"]].add(filing["filed"])
        ticker = next(iter(dates)) if len(dates) == 1 else None
        selected = sorted(by_cik[cik], key=lambda row: (row["filed"], row["accession"]))
        witnesses = {row["filed"]: row for row in selected if row["ticker"] == ticker}
        row = {"cik": cik, "sourceLine": holding["sourceLine"], "sector": holding["sector"],
               "fundPriceUSD": round(holding["valueUSD"] / holding["shares"], 6),
               "filedSymbolsByDayCount": {symbol: len(days) for symbol, days in sorted(dates.items())}}
        if not ticker or len(witnesses) < 2 or len(by_ticker[ticker]) != 1:
            securities.append({**row, "status": "issuer-symbol-unresolved"})
            continue
        securities.append({**row, "ticker": ticker, "ownershipWitnesses": list(witnesses.values())[-2:]})

    tickers = {row["ticker"] for row in securities if "ticker" in row}
    requests = {ticker.encode("ascii"): {date.encode("ascii") for date in (observed, decision)} for ticker in tickers}
    bars, wiki_digest = wiki_bars(args.data_dir / "quandl-wiki-prices.zip", requests, False)
    # The earlier audit checks the same next-session close semantics and source hashes.
    settlements = read_verified_settlements(args.data_dir, settlement_control, tickers)
    for row in securities:
        if "ticker" not in row:
            continue
        ticker = row["ticker"]
        fund_bar, entry_bar = bars.get((ticker, observed)), bars.get((ticker, decision))
        settled = settlements[ticker]
        status = "entry-quote-evidence-ready"
        if not fund_bar or not same_price(fund_bar["close"], row["fundPriceUSD"]):
            status = "fund-quote-unreconciled"
        elif not entry_bar or not settled or not same_price(entry_bar["close"], settled["previousCloseUSD"]):
            status = "entry-close-unreconciled"
        row.update({"status": status, "wikiFundCloseUSD": fund_bar["close"] if fund_bar else None,
                    "wikiEntryCloseUSD": entry_bar["close"] if entry_bar else None, "settlement": settled})

    counts = dict(sorted(Counter(row["status"] for row in securities).items()))
    report = {"schemaVersion": 1, "role": "supplemental-market-evidence-before-exchange-class-and-claim-verification",
              "decisionAt": decision, "observedAt": observed, "ownershipSource": OWNERSHIP_SOURCE,
              "ownershipSha256": OWNERSHIP_SHA256, "originalXmlControlsMatched": checked_controls,
              "wikiArchive": {"sha256": wiki_digest, "md5": ARCHIVE_MD5, "field": "close"},
              "inputSha256": {path.name: file_hash(path) for path in (roster_path, leads_path, xml_controls_path, settlement_control_path)},
              "counts": counts, "scoredIssuers": 0, "securities": securities}
    output = EVIDENCE / "select-sector-supplemental-quote-evidence-2015.json"
    body = (json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8")
    if args.check:
        if output.read_bytes() != body:
            raise ValueError("Supplemental quote evidence differs from the archived output")
    else:
        temporary = output.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(output)
    print(json.dumps({"counts": counts, "originalXmlControlsMatched": checked_controls}, indent=2))


if __name__ == "__main__":
    main()
