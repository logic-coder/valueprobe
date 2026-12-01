"""Reconcile historical symbols, fund holdings and closing prices before valuation scoring."""

import argparse
import csv
import io
import json
import re
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile

from v4_sec_archive import EVIDENCE, file_hash, read_json
from v4_wiki_archive import ARCHIVE_MD5, wiki_bars


DATA_URL = "https://www.sec.gov/files/data/frequently-requested-foia-document-fails-deliver-data/"
ARCHIVES = ("cnsfails201502b.zip", "cnsfails201503a.zip", "cnsfails201604a.zip")
ECONOMIC_SUCCESSORS = {
    1288776: {"successorCik": 1652044, "effectiveAt": "2015-10-02", "sharesPerShare": 1,
              "source": "https://www.sec.gov/Archives/edgar/data/1652044/000119312515336577/d82837d8k12b.htm"},
}


def read_settlement(path, tickers):
    expected = ("SETTLEMENT DATE", "CUSIP", "SYMBOL", "QUANTITY (FAILS)", "DESCRIPTION", "PRICE")
    with ZipFile(path) as archive:
        member = path.stem + ".txt"
        with io.TextIOWrapper(archive.open(member), encoding="utf-8-sig", errors="replace", newline="") as stream:
            reader = csv.DictReader(stream, delimiter="|")
            if tuple(reader.fieldnames) != expected:
                raise ValueError("Unexpected SEC settlement data schema")
            actual_count = 0
            declared_count = None
            for row in reader:
                if row["SYMBOL"] is None:
                    trailer = row["SETTLEMENT DATE"]
                    if match := re.fullmatch(r"Trailer record count ([0-9]+)", trailer):
                        declared_count = int(match[1])
                    elif not re.fullmatch(r"Trailer total quantity of shares [0-9]+", trailer):
                        raise ValueError("Malformed SEC settlement record")
                    continue
                actual_count += 1
                ticker = row["SYMBOL"].strip()
                if ticker not in tickers:
                    continue
                session, cusip = row["SETTLEMENT DATE"], row["CUSIP"]
                if not re.fullmatch(r"[0-9]{8}", session) or not re.fullmatch(r"[A-Z0-9]{9}", cusip):
                    raise ValueError(f"Malformed historical record for {ticker}")
                price = row["PRICE"].strip()
                yield {"ticker": ticker, "settlementDate": session, "cusip": cusip, "description": row["DESCRIPTION"].strip(),
                       "previousCloseUSD": float(Decimal(price)) if price and price != "." else None, "archive": path.name}
            if actual_count != declared_count:
                raise ValueError("SEC settlement record count differs from the trailer")


def same_price(first, second):
    return second is not None and abs(first - second) < 0.005


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    registry = EVIDENCE.parent / "v4-continuation-preregistration-2015.json"
    registration = read_json(registry)
    universe = registration["universe"]
    prior_issuers = set(registration["independence"]["priorIssuerCiks"])
    holdings_file = registry.parent / universe["source"]
    historical = EVIDENCE / "select-sector-insider-symbols-2015.json"
    filing_names = EVIDENCE / "select-sector-fsds-intake-2015.json"
    day, observation = universe["decisionAt"], universe["observedAt"]
    if day != "2015-03-03":
        raise ValueError("The independently observed next settlement date is specific to 2015-03-03")
    settled_next = "20150304"
    symbols = read_json(historical)
    source_names = read_json(filing_names)
    if any(bundle["decisionAt"] != day for bundle in (symbols, source_names)):
        raise ValueError("Historical price and identity sources disagree on the date")
    issuer_by_holding = {row["securityName"]: row["matches"][0]["cik"] for row in source_names["rows"] if len(row["matches"]) == 1}
    batch = next(item for item in read_json(holdings_file)["batches"] if item["observedAt"] == observation)
    if batch["accession"] != universe["accession"]:
        raise ValueError("The original holdings accession changed")
    holdings = {}
    for sector, table in batch["sectors"].items():
        for name, shares, value, line in table["holdings"]:
            if name not in issuer_by_holding:
                continue
            cik = issuer_by_holding[name]
            if cik not in holdings or (value, -line) > (holdings[cik]["valueUSD"], -holdings[cik]["sourceLine"]):
                holdings[cik] = {"name": name, "sector": sector, "shares": shares, "valueUSD": value, "sourceLine": line}
    tickers = {next(iter(row["tickers"])) for row in symbols["issuers"] if len(row["tickers"]) == 1}
    archive_paths = [args.data_dir / part for part in ARCHIVES]
    settlements = defaultdict(list)
    for path in archive_paths[:2]:
        for row in read_settlement(path, tickers):
            if row["settlementDate"] <= settled_next:
                settlements[row["ticker"]].append(row)
    requests = {ticker.encode("ascii"): {date.encode("ascii") for date in (observation, day)} for ticker in tickers}
    requests.setdefault(b"COL", set()).add(b"2016-03-31")
    bars, wiki_digest = wiki_bars(args.data_dir / "quandl-wiki-prices.zip", requests, False)
    exact_col = [row for row in read_settlement(archive_paths[-1], {"COL"}) if row["settlementDate"] == "20160401"]
    if len(exact_col) != 1 or exact_col[0]["cusip"] != "774341101" or exact_col[0]["previousCloseUSD"] != bars["COL", "2016-03-31"]["close"]:
        raise ValueError("The independent Rockwell Collins price control failed")

    output_rows = []
    for issuer in symbols["issuers"]:
        cik = issuer["cik"]
        tickers = issuer["tickers"]
        holding = holdings[cik]
        row = {"cik": cik, "holding": holding, "symbolStatus": issuer["status"], "status": "single-symbol-unavailable"}
        economic_successor = ECONOMIC_SUCCESSORS.get(cik)
        if economic_successor and economic_successor["successorCik"] in prior_issuers:
            row["independenceExclusion"] = economic_successor
        if len(tickers) == 1:
            ticker = next(iter(tickers))
            if holding["shares"] <= 0:
                raise ValueError(f"The original portfolio share count must be positive: {cik}")
            fund_price = holding["valueUSD"] / holding["shares"]
            anchor = bars.get((ticker, observation))
            actual = bars.get((ticker, day))
            prior = settlements[ticker]
            identifiers = sorted({item["cusip"] for item in prior})
            end = [item for item in prior if item["settlementDate"] == settled_next]
            matched_entry = bool(actual and len(identifiers) == 1 and len(end) == 1 and same_price(actual["close"], end[0]["previousCloseUSD"]))
            status = "fund-share-price-match" if anchor and same_price(fund_price, anchor["close"]) else "fund-price-mismatch" if anchor else "quote-archive-missing-fund-date"
            row.update({"ticker": ticker, "status": status, "fundImpliedSharePrice": round(fund_price, 6),
                        "wikiFundDateBar": anchor, "wikiEntryBar": actual, "observedCusips": identifiers, "settlementEntryRows": end,
                        "withTwoSourceEntryClose": matched_entry, "securityTitles": sorted({title for item in issuer["filings"] for title in item.get("securityTitles", [])})})
        output_rows.append(row)
    counts = dict(Counter(row["status"] for row in output_rows))
    counts["fundMatchesWithEntryBar"] = sum(row["status"] == "fund-share-price-match" and bool(row["wikiEntryBar"]) for row in output_rows)
    counts["fundMatchesWithTwoSourceEntryClose"] = sum(row["status"] == "fund-share-price-match" and row["withTwoSourceEntryClose"] for row in output_rows)
    counts["knownPriorEconomicSuccessors"] = sum("independenceExclusion" in row for row in output_rows)
    report = {"schemaVersion": 1, "role": "security-identity-and-price-evidence-before-valuation-and-cash-scoring",
              "decisionAt": day, "portfolioAsOf": observation, "securitySettlementSession": settled_next,
              "sources": [{"source": DATA_URL + path.name, "sha256": file_hash(path)} for path in archive_paths],
              "wikiArchive": {"sha256": wiki_digest, "md5": ARCHIVE_MD5, "field": "close"},
              "inputSha256": {path.name: file_hash(path) for path in (registry, holdings_file, historical, filing_names)},
              "counts": counts, "rockwellCollinsControl": exact_col[0], "securities": output_rows, "scoredIssuers": 0}
    output = EVIDENCE / "select-sector-settlement-identity-audit-2015.json"
    body = (json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8")
    if args.check:
        if output.read_bytes() != body:
            raise ValueError("Settlement identity and quote audit differ from the archived output")
    else:
        temp = output.with_suffix(".tmp")
        temp.write_bytes(body)
        temp.replace(output)
    print(json.dumps(counts, indent=2))


if __name__ == "__main__":
    main()
