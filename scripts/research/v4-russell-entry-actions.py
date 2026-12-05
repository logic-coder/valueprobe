"""Reconcile selected SEC corporate-action reports and split leads before entry."""

import argparse
import hashlib
import json
from collections import Counter
from decimal import Decimal
from pathlib import Path

import duckdb

from v4_sec_archive import EVIDENCE, archived_shards, entry_filing_digest, file_hash, read_json
from v4_wiki_archive import ARCHIVE_MD5, wiki_lines


ACTION_ITEMS = {"2.01", "3.01", "3.03", "5.03"}


def split_leads(path, tickers, observed, entry):
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "md5").hexdigest() != ARCHIVE_MD5:
            raise ValueError("WIKI split source has changed")
    expected = {ticker.encode(): cik for cik, ticker in tickers.items()}
    lines = wiki_lines(path, False)
    header = next(lines).strip().split(b",")
    if header[:2] != [b"ticker", b"date"]:
        raise ValueError("Unexpected WIKI header")
    index = header.index(b"split_ratio")
    start, end = observed.encode(), entry.encode()
    leads = []
    for line in lines:
        symbol, session, _ = line.split(b",", 2)
        if symbol in expected and start < session <= end:
            ratio = Decimal(line.strip().split(b",")[index].decode())
            if not ratio.is_finite() or ratio <= 0:
                raise ValueError("Invalid historical split ratio")
            if ratio != 1:
                leads.append([expected[symbol], symbol.decode(), session.decode(), float(ratio)])
    return sorted(leads)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    ownership_path = EVIDENCE / "spdr-russell-1000-post-roster-ownership-2015.json"
    review_path = EVIDENCE / "spdr-russell-1000-entry-action-reviews-2015.json"
    ownership, review = read_json(ownership_path), read_json(review_path)
    observed, entry = ownership["observedAt"], ownership["decisionAt"]
    timing = read_json(EVIDENCE / "select-sector-precise-filing-dates-2015.json.gz")
    paths, hashes = archived_shards(args.data_dir, "submissions", "sec/submissions/filings", 92)
    if hashes != timing["submissionsShardSha256"] or review["decisionAt"] != entry or ownership["scoredIssuers"] != 0:
        raise ValueError("Action evidence must use the locked unscored entry roster")
    tickers = {row["cik"]: row["ticker"] for row in ownership["rows"]}
    if len(tickers) != len(ownership["rows"]) or len(set(tickers.values())) != len(tickers):
        raise ValueError("Action evidence requires distinct issuers and historical symbols")
    with duckdb.connect() as database:
        rows = database.execute("""
            select distinct try_cast(cik as bigint), accessionNumber, form, reportDate, filingDate, acceptanceDateTime, items, primaryDocument
            from read_parquet(?) where try_cast(cik as bigint) in (select unnest(?))
              and form in ('8-K', '8-K/A', '6-K', '25', '25-NSE') and filingDate between ? and ?
            order by 1, 5, 2
            """, [paths, sorted(tickers), observed, entry]).fetchall()
    candidates = [row for row in rows if row[2] in ("6-K", "25", "25-NSE")
                  or ACTION_ITEMS.intersection(item.strip() for item in (row[6] or "").split(","))]
    indexed = {(row[0], row[1]) for row in candidates}
    wiki_path = args.data_dir / "quandl-wiki-prices.zip"
    splits = split_leads(wiki_path, tickers, observed, entry)
    reviewed = set()
    for event in review["events"]:
        cik, symbol = event["cik"], event["symbol"]
        if tickers.get(cik) != symbol or not event["source"].startswith("https://www.sec.gov/Archives/edgar/data/"):
            raise ValueError("An action review must identify the roster issuer and its SEC source")
        if "effectiveAt" in event and not observed < event["effectiveAt"] <= entry:
            raise ValueError("An action review lies beyond the entry window")
        for accession in event.get("accessions", []):
            reviewed.add((cik, accession))
        if event["kind"] == "stock-split" and [cik, symbol, event["effectiveAt"], event["sharesPerShare"]] not in splits:
            raise ValueError("Reviewed split differs from the historical market series")
    if not reviewed.issubset(indexed):
        raise ValueError("An action review has no matching indexed submission")
    report = {
        "role": "pre-entry-action-inventory-with-reviewed-high-priority-cases", "observedAt": observed,
        "decisionAt": entry, "scoredIssuers": 0,
        "inputSha256": {**{path.name: file_hash(path) for path in (ownership_path, review_path, wiki_path)},
                        "entryFilingIndex": entry_filing_digest(timing)},
        "counts": {"issuers": len(tickers), "reportsScanned": len(rows), "reportLeads": len(candidates),
                   "issuersWithLeads": len({row[0] for row in candidates}), "reportsReviewed": len(reviewed),
                   "reviewedCases": dict(sorted(Counter(event["kind"] for event in review["events"]).items()))},
        "reportColumns": ["cik", "accession", "form", "reportedAt", "filedAt", "acceptedAt", "items", "document"],
        "reportLeads": candidates, "splitLeads": splits,
    }
    target = EVIDENCE / "spdr-russell-1000-entry-action-index-2015.json"
    body = (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode()
    if args.check:
        if target.read_bytes() != body:
            raise ValueError("Russell entry action inventory differs from the verified extract")
    else:
        temporary = target.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(target)
    print(json.dumps(report["counts"], indent=2))


if __name__ == "__main__":
    main()
