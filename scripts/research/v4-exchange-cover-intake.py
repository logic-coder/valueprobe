"""Verify entry-session exchange and common share class through original annual covers."""

import argparse
import hashlib
import html
import json
import re
import subprocess
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

from v4_russell_identity import share_class
from v4_sec_archive import EVIDENCE, archived_shards, entry_filing_digest, file_hash, read_json


MAX_BYTES = 64 * 1024
USER_AGENT = "ValueProbe research contact research@valueprobe.dev"
COVER = re.compile(r"securities registered pursuant to section\s*12\s*\(\s*b\s*\)(.{0,750}?)(?:securities registered pursuant to section\s*12\s*\(\s*g\s*\)|indicate by check mark)", re.IGNORECASE)
EXCHANGES = {"NYSE": r"\b(?:new york stock exchange|nyse)\b(?!\s+(?:mkt|american|arca))", "NASDAQ": r"\bnasdaq\b"}


def cover_fields(body):
    text = html.unescape(re.sub(r"<[^>]*>", " ", body.decode("utf-8", "replace")))
    content = " ".join(text.split())
    match = COVER.search(content)
    if not match:
        return None
    block = match[1].strip()
    markets = [market for market, pattern in EXCHANGES.items() if re.search(pattern, block, re.IGNORECASE)]
    classes = set(re.findall(r"\bclass\s+[A-Z]\b", block, re.IGNORECASE))
    ordinary = bool(re.search(r"\b(?:common stock|common shares|ordinary shares)\b", block, re.IGNORECASE))
    return {"exchanges": markets, "securityExcerpt": block, "ordinaryCommonDisclosed": ordinary, "namedShareClasses": sorted(classes)}


def collect_covers(targets, directory, fetch):
    lock = threading.Lock()
    last_request = 0.0

    def collect(candidate):
        nonlocal last_request
        cik = candidate["cik"]
        if not candidate.get("filing"):
            return {**candidate, "status": "historical-annual-cover-unavailable"}
        filing = candidate["filing"]
        source = urlparse(filing["source"])
        if source.scheme != "https" or source.hostname != "www.sec.gov" or not source.path.startswith(f"/Archives/edgar/data/{cik}/"):
            raise ValueError(f"Past annual filing does not match its SEC issuer: {cik}")
        saved = directory / f"{cik}-{filing['accession']}.head"
        if saved.is_file():
            body = saved.read_bytes()
        elif fetch:
            with lock:
                time.sleep(max(0, 0.23 - (time.monotonic() - last_request)))
                last_request = time.monotonic()
            with subprocess.Popen(["curl", "-fsSL", "--max-time", "20", "-A", USER_AGENT, filing["source"]],
                                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as process:
                body = process.stdout.read(MAX_BYTES)
                process.stdout.close()
                if process.poll() is None:
                    process.terminate()
            if not body:
                return {**candidate, "status": "historical-annual-cover-unavailable"}
            saved.write_bytes(body)
        else:
            return {**candidate, "status": "historical-annual-cover-unavailable"}
        fields = cover_fields(body)
        if not fields:
            return {**candidate, "status": "registration-table-unverified"}
        complete = len(fields["exchanges"]) == 1 and fields["ordinaryCommonDisclosed"] and not fields["namedShareClasses"]
        return {**candidate, **fields, "status": "ordinary-listing-verified" if complete else "exchange-or-share-class-review",
                "exchange": fields["exchanges"][0] if complete else None, "coverPrefixSha256": hashlib.sha256(body).hexdigest()}

    with ThreadPoolExecutor(max_workers=6 if fetch else 1) as pool:
        return list(pool.map(collect, targets))


def indexed_covers(cache, securities, decision, timing):
    import duckdb

    ciks = sorted({row["cik"] for row in securities})
    if len(ciks) != len(securities):
        raise ValueError("Cover targets must identify distinct issuers")
    paths, hashes = archived_shards(cache, "submissions", "sec/submissions/filings", 92)
    if hashes != timing["submissionsShardSha256"]:
        raise ValueError("Supplemental covers must use the same pinned filing index")
    with duckdb.connect() as database:
        records = database.execute(
            """
            with filings as (
                select distinct try_cast(cik as bigint) as issuer, accessionNumber, reportDate, filingDate, primaryDocument
                from read_parquet(?)
                where issuer in (select unnest(?)) and form in ('10-K', '20-F', '40-F')
                  and try_cast(reportDate as date) <= try_cast(filingDate as date) and filingDate < ?
                  and regexp_full_match(accessionNumber, '[0-9]{10}-[0-9]{2}-[0-9]{6}')
                  and regexp_full_match(primaryDocument, '[a-zA-Z0-9_.-]+\\.(htm|html|txt)')
            )
            select * from filings
            qualify count(*) over (partition by issuer, accessionNumber) = 1
            order by issuer, reportDate desc, filingDate desc, accessionNumber desc
            """,
            [paths, ciks, decision],
        ).fetchall()
    by_cik = {}
    for cik, accession, report_end, filed, document in records:
        if cik not in by_cik:
            by_cik[cik] = {"accession": accession, "filed": filed, "periodEnd": report_end,
                           "source": f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-', '')}/{document}"}
    return [{"cik": row["cik"], "ticker": row["ticker"], "filing": by_cik.get(row["cik"])} for row in securities]


def russell_covers(data_dir, cover_dir, timing, *, fetch, check):
    registry = EVIDENCE.parent / "v4-release-roster-registration-2015.json"
    registration = read_json(registry)
    roster_path = EVIDENCE.parent / registration["rosterFile"]
    identity_path = EVIDENCE / "spdr-russell-1000-identity-leads-2015.json"
    identity = read_json(identity_path)
    decision = identity["decisionAt"]
    if (identity["registrationSha256"] != file_hash(registry) or identity["scoredIssuers"] != 0
            or file_hash(roster_path) != registration["rosterSha256"]):
        raise ValueError("Russell covers require the frozen, unscored identity inventory")
    roster = read_json(roster_path)["rows"]
    leads = [row for row in identity["rows"] if row[1] == "primary-symbol-and-class-lead"]
    securities = [{"cik": ciks[0], "ticker": symbol} for _, _, ciks, _, symbol, _ in leads]
    targets = indexed_covers(data_dir, securities, decision, timing)
    if fetch:
        cover_dir.mkdir(exist_ok=True, parents=True)
    rows = collect_covers(targets, cover_dir, fetch)
    if not any(row.get("coverPrefixSha256") for row in rows):
        raise ValueError("No original Russell annual covers were available")
    for row, (line, *_) in zip(rows, leads, strict=True):
        expected = share_class(roster[line - 1][0])
        row["rosterLine"] = line
        row["expectedShareClass"] = expected
        if not expected or not row.get("securityExcerpt"):
            continue
        named = re.escape(expected)
        title = rf"\b(?:class\s+{named}\s+common (?:stock|shares)|common (?:stock|shares),?\s+class\s+{named})\b"
        registered_classes = {share_class(item) for item in row["namedShareClasses"]}
        match = re.search(title, row["securityExcerpt"], flags=re.I)
        verified = (row["ordinaryCommonDisclosed"] and len(row["exchanges"]) == 1
                    and registered_classes == {expected} and bool(match))
        row["status"] = "ordinary-listing-verified" if verified else "exchange-or-share-class-review"
        row["exchange"] = row["exchanges"][0] if verified else None
    counts = dict(sorted(Counter(row["status"] for row in rows).items()))
    report = {"schemaVersion": 1, "role": "entry-exchanges-and-common-share-covers", "decisionAt": decision,
              "inputSha256": {identity_path.name: file_hash(identity_path), registry.name: file_hash(registry),
                              roster_path.name: file_hash(roster_path),
                              "entryFilingIndex": entry_filing_digest(timing)},
              "counts": counts, "securities": rows, "scoredIssuers": 0}
    output = EVIDENCE / "spdr-russell-1000-entry-covers-2015.json"
    body = (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if check:
        if output.read_bytes() != body:
            raise ValueError("Russell exchange covers differ from the archived evidence")
    else:
        temporary = output.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(output)
    print(json.dumps(counts, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    cohort = parser.add_mutually_exclusive_group()
    cohort.add_argument("--supplemental", action="store_true")
    cohort.add_argument("--midcap", action="store_true")
    cohort.add_argument("--russell-covers", type=Path, metavar="COVER_CACHE")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--fetch", action="store_true")
    args = parser.parse_args()
    timing_file = EVIDENCE / "select-sector-precise-filing-dates-2015.json.gz"
    timing = read_json(timing_file)
    if args.russell_covers:
        russell_covers(args.data_dir, args.russell_covers, timing, fetch=args.fetch, check=args.check)
        return
    settlement_file = EVIDENCE / ("midcap-400-quote-evidence-2013.json" if args.midcap else
                                  "select-sector-supplemental-quote-evidence-2015.json" if args.supplemental else
                                  "select-sector-settlement-identity-audit-2015.json")
    settlement = read_json(settlement_file)
    decision = settlement["decisionAt"]
    if args.midcap:
        registry = EVIDENCE.parent / "v4-continuation-preregistration-2013-midcap.json"
        if read_json(registry)["universe"]["decisionAt"] != decision or settlement["inputSha256"].get(registry.name) != file_hash(registry):
            raise ValueError("Midcap exchange evidence must match the frozen entry cohort")
    elif timing["decisionAt"] != decision:
        raise ValueError("Exchange and identity evidence disagree on the cut-off date")
    if args.supplemental or args.midcap:
        securities = [row for row in settlement["securities"] if row["status"] == "entry-quote-evidence-ready"]
        targets = indexed_covers(args.data_dir, securities, decision, timing)
    else:
        by_cik = {}
        for row in timing["filings"]:
            if row["use"] != "entry" or row["status"] != "period-reconciled" or row["filingDate"] >= decision or not row.get("primaryDocument"):
                continue
            previous = by_cik.get(row["cik"])
            if not previous or (row["filingDate"], row["accession"]) > (previous["filed"], previous["accession"]):
                by_cik[row["cik"]] = {"filed": row["filingDate"], "accession": row["accession"], "source": row["primaryDocument"]}
        targets = [{"cik": row["cik"], "ticker": row["ticker"], "filing": by_cik.get(row["cik"])}
                   for row in settlement["securities"] if row["status"] == "fund-share-price-match"]
    cache = args.data_dir / ("entry-annual-covers-2013-midcap" if args.midcap else "entry-annual-covers-2015")
    if args.fetch:
        cache.mkdir(exist_ok=True)
    rows = collect_covers(targets, cache, args.fetch)
    counts = dict(Counter(row["status"] for row in rows))
    report = {"schemaVersion": 1, "role": "entry-exchanges-and-common-share-covers", "decisionAt": decision,
              "inputSha256": {settlement_file.name: file_hash(settlement_file), "entryFilingIndex": entry_filing_digest(timing),
                              **({registry.name: file_hash(registry)} if args.midcap else {})},
              "counts": counts, "securities": rows, "scoredIssuers": 0}
    output = EVIDENCE / ("midcap-400-covers-2013.json" if args.midcap else
                         "select-sector-supplemental-covers-2015.json" if args.supplemental else
                         "select-sector-exchange-cover-evidence-2015.json")
    body = (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if args.check:
        if output.read_bytes() != body:
            raise ValueError("Exchange cover evidence differs from the archived output")
    else:
        temp = output.with_suffix(".tmp")
        temp.write_bytes(body)
        temp.replace(output)
    print(json.dumps(counts, indent=2))


if __name__ == "__main__":
    main()
