"""Reconcile FSDS month-rounded periods against EDGAR submissions metadata."""

import argparse
import gzip
import json
import re
from calendar import monthrange
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import duckdb

from v4_sec_archive import EVIDENCE, REVISION, archived_shards, file_hash, read_json

EASTERN = ZoneInfo("America/New_York")
BENCHMARKS = {
    "0001035002-15-000009": (1035002, "2014-12-31", "2015-02-26T14:18:54-05:00"),
    "0001047469-15-008958": (46765, "2015-09-30", "2015-11-25T14:02:07-05:00"),
}


def close_to_rounded_month(exact, rounded):
    month_end = exact.replace(day=monthrange(exact.year, exact.month)[1])
    previous_end = exact.replace(day=1) - timedelta(days=1)
    distance = min(abs((exact - end).days) for end in (month_end, previous_end))
    return rounded in (month_end, previous_end) and abs((exact - rounded).days) == distance


def unique_metadata(rows):
    return next(iter(rows)) if len(rows) == 1 else None


def reconciliation(target, rows, decision_at):
    compatible = [row for row in rows if row[0] == target["cik"] and row[1] == target["form"]]
    if not compatible:
        return {**target, "status": "issuer-or-form-conflict" if rows else "metadata-missing"}
    dates = {(period, filed, primary) for _, _, period, filed, _, primary in compatible}
    item = unique_metadata(dates)
    if item is None:
        return {**target, "status": "metadata-conflict"}
    period, filed, primary = item
    alternatives = sorted({row[4] for row in compatible if row[4]})
    accepted = alternatives[0] if len(alternatives) == 1 else None
    try:
        period_date = date.fromisoformat(period)
        filed_date = date.fromisoformat(filed)
        if period_date > filed_date or not close_to_rounded_month(period_date, date.fromisoformat(target["periodRounded"])):
            return {**target, "status": "period-conflict", "mirrorPeriod": period}
    except ValueError:
        return {**target, "status": "period-conflict", "mirrorPeriod": period}
    if target["use"] == "entry" and filed_date >= decision_at:
        return {**target, "status": "entry-filing-after-cutoff", "filingDate": filed}
    local_accepted = None
    try:
        timestamp = datetime.fromisoformat(accepted.replace("Z", "+00:00"))
        if timestamp.tzinfo is not None:
            local_accepted = timestamp.astimezone(EASTERN).replace(tzinfo=None)
    except (AttributeError, ValueError):
        pass
    indexed = datetime.fromisoformat(target["acceptedAsIndexed"])
    corroborated = local_accepted is not None and abs((local_accepted - indexed).total_seconds()) < 60
    evidence = {
        **target, "status": "period-reconciled", "periodEnd": period, "filingDate": filed,
        "mirrorAcceptanceDateTime": accepted,
        "timingPrecision": "timestamp-cross-checked" if corroborated else "filing-date-only",
        "effectiveAcceptanceDateTime": accepted if corroborated else None,
    }
    if len(alternatives) > 1:
        evidence["mirrorAcceptanceAlternatives"] = alternatives
    if primary and re.fullmatch(r"[a-zA-Z0-9_.-]+\.(?:htm|html|txt)", primary):
        evidence["primaryDocument"] = target["filingIndex"].rsplit("/", 1)[0] + "/" + primary
    return evidence


def horizon_coverage(rows, decision_at):
    issuers = {}
    for row in rows:
        if row["use"] == "outcome":
            issuers.setdefault(row["cik"], []).append(row)
    counts = {}
    for horizon in (1, 3, 5, 10):
        timing_paths = cash_line_paths = 0
        anniversary = decision_at.replace(year=decision_at.year + horizon)
        for filings in issuers.values():
            prefix = []
            full_years = 0
            for filing in sorted(filings, key=lambda row: row["periodRounded"]):
                if filing["status"] != "period-reconciled":
                    break
                period = date.fromisoformat(filing["periodEnd"])
                quarters = filing.get("cashDurationQuarters")
                if period <= decision_at:
                    break
                if prefix:
                    elapsed = (period - prefix[-1][0]).days
                    regular = abs(elapsed - quarters * 91.3125) <= 15 if quarters else 350 <= elapsed <= 380
                    if not regular:
                        break
                prefix.append((period, filing["cashScopeStatus"]))
                full_years += int(quarters is None)
                if full_years >= horizon and period >= anniversary:
                    timing_paths += 1
                    cash_line_paths += int(all(status == "matched-reported-cash-lines" for _, status in prefix))
                    break
        counts[str(horizon)] = {"exactFiscalPeriodPaths": timing_paths, "withEveryCashLineMatched": cash_line_paths}
    return counts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", default="tmp-sec-fsds", type=Path)
    parser.add_argument("--check", action="store_true")
    cohort = parser.add_mutually_exclusive_group()
    cohort.add_argument("--supplemental", action="store_true")
    cohort.add_argument("--midcap", action="store_true")
    args = parser.parse_args()
    cache = args.data_dir
    if (cache / "revision.txt").read_text(encoding="utf-8").strip() != REVISION:
        raise ValueError("Unexpected submissions mirror revision")
    entry = EVIDENCE / "select-sector-fsds-entry-inventory-2015.json.gz"
    cash = EVIDENCE / ("midcap-400-cash-scope-2013.json" if args.midcap else
                       "select-sector-fsds-supplemental-cash-scope-2015.json" if args.supplemental else
                       "select-sector-fsds-cash-scope-2015.json")
    cash_facts = read_json(cash)
    outcome_only = args.supplemental or args.midcap
    entry_facts = {"decisionAt": cash_facts["decisionAt"], "filings": []} if outcome_only else read_json(entry)
    decision_at = date.fromisoformat(entry_facts["decisionAt"])
    if cash_facts["decisionAt"] != decision_at.isoformat():
        raise ValueError("Entry and cash inventories disagree on the decision date")
    targets = {}
    for use, filings in (("entry", entry_facts["filings"]),
                         ("outcome", [row for issuer in cash_facts["issuers"] for row in issuer["filings"]])):
        for row in filings:
            accession = row["accession"]
            if accession in targets:
                raise ValueError(f"Duplicate accession in source inventories: {accession}")
            targets[accession] = {
                "accession": accession, "cik": row["cik"], "form": row["form"], "use": use,
                "periodRounded": row["periodEnd"], "acceptedAsIndexed": row["acceptedAsIndexed"],
                "filingIndex": row["filingIndex"],
                **({"cashDurationQuarters": row["cashDurationQuarters"]} if "cashDurationQuarters" in row else {}),
                **({"cashScopeStatus": row["status"]} if use == "outcome" else {}),
            }
    paths, hashes = archived_shards(cache, "submissions", "sec/submissions/filings", 92)
    with duckdb.connect() as connection:
        raw = connection.execute(
            """
            select distinct accessionNumber, try_cast(cik as bigint), form, reportDate,
                            filingDate, acceptanceDateTime, primaryDocument
            from read_parquet(?)
            where accessionNumber in (select unnest(?))
            """,
            [paths, sorted(set(targets) | set(BENCHMARKS))],
        ).fetchall()
    records = {}
    for accession, *values in raw:
        records.setdefault(accession, set()).add(tuple(values))
    benchmarks = []
    for accession, (cik, period, accepted) in BENCHMARKS.items():
        item = unique_metadata(records.get(accession, set()))
        if item is None or item[0] != cik or item[2] != period:
            raise ValueError(f"Original filing cross-check failed: {accession}")
        reported = datetime.fromisoformat(item[4].replace("Z", "+00:00"))
        difference = (reported - datetime.fromisoformat(accepted)).total_seconds()
        benchmarks.append({"accession": accession, "originalAcceptedEastern": accepted,
                           "mirrorAcceptanceDateTime": item[4], "differenceSeconds": int(difference)})
    rows = [reconciliation(targets[key], records.get(key, set()), decision_at) for key in sorted(targets)]
    counts = {}
    for row in rows:
        key = f"{row['use']}/{row['status']}"
        counts[key] = counts.get(key, 0) + 1
    data = {
        "schemaVersion": 1, "role": "filing-dates-before-claim-and-valuation-verification", "revision": REVISION,
        "decisionAt": decision_at.isoformat(), "inputSha256": {path.name: file_hash(path)
                                                                for path in ((cash,) if outcome_only else (entry, cash))},
        "submissionsShardSha256": hashes, "originalFilingCrossChecks": benchmarks, "counts": counts,
        "exactPeriodsChanged": sum(row.get("periodEnd", row["periodRounded"]) != row["periodRounded"] for row in rows),
        "timestampsReducedToFilingDate": sum(row.get("timingPrecision") == "filing-date-only" for row in rows),
        "coverageAtReferenceDate": horizon_coverage(rows, decision_at),
        "scoredIssuers": 0, "filings": rows,
    }
    content = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    output = EVIDENCE / ("midcap-400-filing-dates-2013.json.gz" if args.midcap else
                         "select-sector-supplemental-filing-dates-2015.json.gz" if args.supplemental else
                         "select-sector-precise-filing-dates-2015.json.gz")
    if args.check:
        if gzip.decompress(output.read_bytes()) != content:
            raise ValueError("Precise filing dates differ from the archived output")
    else:
        output.write_bytes(gzip.compress(content, mtime=0))
    print(json.dumps({key: data[key] for key in ("counts", "exactPeriodsChanged", "timestampsReducedToFilingDate", "coverageAtReferenceDate",
                                                "originalFilingCrossChecks", "scoredIssuers")}, indent=2))


if __name__ == "__main__":
    main()
