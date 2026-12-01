"""Cross-check historical closing quotes against the unadjusted WIKI field."""

import argparse
import json
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

from v4_sec_archive import EVIDENCE, file_hash, read_json
from v4_wiki_archive import ARCHIVE_END, ARCHIVE_MD5, wiki_bars


LEGACY_BUNDLES = ("decision-market-inputs.json", "diagnostic-decision-market-inputs.json",
                  "final-holdout-decision-market-inputs.json")
SPLIT_CONTROLS = {
    "BLL": {"session": "2017-05-17", "ratio": 2, "source":
            "https://www.sec.gov/Archives/edgar/data/9389/000000938917000018/f-8k.htm"},
    "CF": {"session": "2015-06-18", "ratio": 5, "source":
           "https://www.sec.gov/Archives/edgar/data/1324404/000162828015004271/exhibit99-01.htm"},
}


def agrees(first, second):
    return abs(first - second) < 0.005


def compare_intake(row, case, day, bars, prefix=False):
    ticker = row["ticker"]
    if ticker != case["ticker"] or row["shareClass"] != case["shareClass"]:
        raise ValueError(f"Quote and valuation refer to different securities: {row['cik']}")
    matched = [{"session": source["d"], "sinaClose": source["c"], "wiki": bars[ticker, source["d"]]}
               for source in row.get("entryWindow", []) if (ticker, source["d"]) in bars]
    entry = next((comparison for comparison in matched if comparison["session"] == day), None)
    status = "entry-session-unverified-in-prefix" if prefix else "entry-session-unavailable-in-either-source"
    price = None
    if entry:
        wiki_close = entry["wiki"]["close"]
        status = "entry-close-disagrees"
        raw_matches = sum(agrees(bar["wiki"]["close"], bar["sinaClose"]) for bar in matched)
        if raw_matches >= 3 and agrees(wiki_close, entry["sinaClose"]):
            status = "raw-close-agrees" if raw_matches == len(matched) else "entry-close-agrees-nearby-differences"
            price = wiki_close
        elif ticker in SPLIT_CONTROLS and row.get("priceUnitAudit"):
            ratio = SPLIT_CONTROLS[ticker]["ratio"]
            audit = row["priceUnitAudit"]
            if (len(matched) >= 3 and audit["start"] <= day <= audit["end"]
                and audit["lowUSD"] <= wiki_close <= audit["highUSD"]
                and all(abs(bar["wiki"]["close"] - bar["sinaClose"] * ratio) <= ratio / 200 + 1e-8 for bar in matched)):
                status, price = "split-basis-reconciled", wiki_close
    v3 = case.get("v3", {}).get("value")
    candidate = case.get("v3ContinuationCap2")
    signs = None
    if price is not None and v3 is not None and candidate is not None:
        signs = {"v3Sina": v3 > entry["sinaClose"], "v3Reconciled": v3 > price,
                 "candidateSina": candidate > entry["sinaClose"], "candidateReconciled": candidate > price}
    share_audit = case["entryShareAudit"]
    covered = share_audit["status"] == "cover-matched" and case["shareClass"] == "ordinary-common"
    cover = share_audit["cover"] if covered else None
    return {"cik": row["cik"], "ticker": ticker, "status": status, "reconciledQuote": price,
            "unit": "USD per traded share on the entry date", "comparedSessions": matched,
            "shareAuditStatus": share_audit["status"], "reviewedPreEntryShareCount": cover,
            "entrySignalSignsBeforeOutcomeAudit": signs}


def compare_legacy(rows, bars, prefix):
    comparisons = []
    for row in rows:
        day, ticker = row["asOf"], row["quoteSymbol"]
        wiki = bars.get((ticker, day))
        raw = row["unitAudit"]["rawValue"]
        if day > ARCHIVE_END:
            status = "beyond-wiki-coverage"
        elif not wiki:
            status = "wiki-session-unverified-in-prefix" if prefix else "wiki-ticker-session-missing"
        else:
            gap = abs(wiki["close"] - raw)
            status = "close-agrees" if agrees(wiki["close"], raw) else "sub-cent-difference" if gap < 0.01 else "close-disagrees"
        comparisons.append({"cik": row["cik"], "ticker": row["ticker"], "quoteSymbol": ticker, "session": day,
                            "status": status, "sinaRawClose": raw, "wiki": wiki})
    return {"counts": dict(Counter(row["status"] for row in comparisons)), "rows": comparisons}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    archives = parser.add_mutually_exclusive_group()
    archives.add_argument("--archive", type=Path, default=Path("tmp-sec-fsds/quandl-wiki-prices.zip"))
    archives.add_argument("--archive-prefix", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    quote_file = EVIDENCE / "select-sector-security-quotes-2015.json"
    replay_file = EVIDENCE / "select-sector-entry-replay-2015.json"
    quote_intake = read_json(quote_file)
    replay = read_json(replay_file)
    day = quote_intake["decisionAt"]
    if (quote_intake["role"] != "historical-security-and-quote-intake"
        or replay["role"] != "entry-value-replay-before-quote-share-and-outcome-reconciliation"
        or replay["decisionAt"] != day or replay["counts"]["scoredIssuers"] != 0):
        raise ValueError("Entry replay and quote intake do not agree")
    replay_by_cik = {case["cik"]: case for case in replay["securities"]}
    if len(replay_by_cik) != len(replay["securities"]) or set(replay_by_cik) != {row["cik"] for row in quote_intake["securities"]}:
        raise ValueError("Entry replay and quote intake have different issuer coverage")
    source_paths = [quote_file, replay_file, *(EVIDENCE / name for name in LEGACY_BUNDLES)]
    legacy = {name: read_json(EVIDENCE / name)["quotes"] for name in LEGACY_BUNDLES}
    requested = {}

    def request(ticker, session):
        requested.setdefault(ticker.encode("ascii"), set()).add(session.encode("ascii"))

    for row in quote_intake["securities"]:
        for bar in row.get("entryWindow", []):
            request(row["ticker"], bar["d"])
    for rows in legacy.values():
        for row in rows:
            if row["asOf"] <= ARCHIVE_END:
                request(row["quoteSymbol"], row["asOf"])
    for ticker, split in SPLIT_CONTROLS.items():
        session = date.fromisoformat(split["session"])
        for offset in range(-3, 4):
            request(ticker, (session + timedelta(days=offset)).isoformat())
    prefix = args.archive_prefix is not None
    path = args.archive_prefix if prefix else args.archive
    bars, digest = wiki_bars(path, requested, prefix)

    controls = []
    for ticker, split in SPLIT_CONTROLS.items():
        session = split["session"]
        latest_before = max(observed for name, observed in bars if name == ticker and observed < session)
        previous, current = bars[ticker, latest_before], bars[ticker, session]
        raw_move = previous["close"] / current["close"]
        adjusted_move = previous["adj_close"] / current["adj_close"]
        if current["split_ratio"] != split["ratio"] or abs(raw_move / (adjusted_move * split["ratio"]) - 1) > 0.015:
            raise ValueError(f"Unadjusted WIKI field failed the split control for {ticker}")
        controls.append({"ticker": ticker, **split, "priorSession": latest_before, "before": previous, "after": current})

    rows = [compare_intake(row, replay_by_cik[row["cik"]], day, bars, prefix) for row in quote_intake["securities"]]
    counts = dict(Counter(row["status"] for row in rows))
    report = {
        "schemaVersion": 1, "role": "retrospective-price-unit-audit-before-cash-outcomes", "decisionAt": day,
        "source": {"dataset": "Quandl WIKI/PRICES", "field": "close", "archiveObjectMd5": ARCHIVE_MD5,
                   "inputSha256": digest, "bytesRead": path.stat().st_size, "coverage": "prefix-only" if prefix else "full-archive",
                   "archiveEnd": ARCHIVE_END, "documentation": "https://data.nasdaq.com/databases/WIKIP",
                   "mirror": "https://www.kaggle.com/datasets/marketneutral/quandl-wiki-prices-us-equites"},
        "inputSha256": {source.name: file_hash(source) for source in source_paths}, "splitControls": controls,
        "counts": counts, "securities": rows, "legacyInputs": {name: compare_legacy(rows, bars, prefix) for name, rows in legacy.items()},
        "scoredIssuers": 0,
    }
    output = EVIDENCE / ("select-sector-historical-quote-prefix-audit-2015.json" if prefix else "select-sector-historical-quote-audit-2015.json")
    body = (json.dumps(report, indent=2, allow_nan=False) + "\n").encode("utf-8")
    if args.check:
        if output.read_bytes() != body:
            raise ValueError("Historical quote audit differs from the archived output")
    else:
        temporary = output.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(output)
    print(json.dumps({"counts": counts, "legacyInputs": {name: block["counts"] for name, block in report["legacyInputs"].items()}}, indent=2))


if __name__ == "__main__":
    main()
