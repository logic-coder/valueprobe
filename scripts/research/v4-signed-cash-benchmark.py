"""Replay signed consolidated cash without changing the equity valuation policy."""

import argparse
import gzip
import hashlib
import json
import math
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from statistics import median

import duckdb

from v4_sec_archive import EVIDENCE, REVISION, archived_shards, file_hash, read_json


COHORTS = (
    ("select-sector-expanded-entry-replay-2015.json", "select-sector-companyfacts-asof-2015.json.gz",
     "select-sector-ownership-cash-evidence-2015.json", "select-sector-fsds-cash-scope-2015.json"),
    ("select-sector-supplemental-entry-replay-2015.json", "select-sector-supplemental-companyfacts-asof-2015.json.gz",
     "select-sector-supplemental-ownership-cash-2015.json", "select-sector-fsds-supplemental-cash-scope-2015.json"),
    ("midcap-400-entry-replay-2013.json", "midcap-400-companyfacts-asof-2013.json.gz",
     "midcap-400-ownership-cash-2013.json", "midcap-400-cash-scope-2013.json"),
)
CFO = "NetCashProvidedByUsedInOperatingActivities"
PPE = "PaymentsToAcquirePropertyPlantAndEquipment"
HORIZONS = (1, 3, 5, 10)
METHODS = ("signedCashMedian", "signedCashMean", "lastCash")


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def latest_annual_filings(source_paths, ciks, cutoff):
    with duckdb.connect() as db:
        rows = db.execute(
            """
            with facts as (
                select distinct try_cast(cik as integer) as issuer, accessionNumber, reportDate, filingDate, primaryDocument
                from read_parquet(?) where issuer in (select unnest(?)) and form = '10-K'
                and filingDate < ? and try_cast(reportDate as date) < try_cast(filingDate as date)
                and regexp_full_match(accessionNumber, '[0-9]{10}-[0-9]{2}-[0-9]{6}')
                and regexp_full_match(primaryDocument, '[a-zA-Z0-9_.-]+[.](htm|html|txt)')
            ), first_reports as (
                select * from facts qualify row_number() over (partition by issuer, reportDate order by filingDate, accessionNumber) = 1
            ) select issuer, accessionNumber, reportDate, filingDate, primaryDocument from first_reports
            qualify row_number() over (partition by issuer order by reportDate desc) <= 3
            order by issuer, reportDate
            """,
            [source_paths, ciks, cutoff],
        ).fetchall()
    filings = defaultdict(list)
    for cik, accession, period, filed, document in rows:
        address = f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-', '')}/{document}"
        filings[cik].append({"accession": accession, "periodEnd": period, "filed": filed, "source": address})
    return filings


def period_fact(tags, tag, document):
    matches = set()
    for fact in tags.get(tag, {}).get("units", {}).get("USD", []):
        if (fact.get("start") and (fact["accn"], fact["filed"], fact["end"], fact["form"]) ==
                (document["accession"], document["filed"], document["periodEnd"], "10-K")):
            days = (date.fromisoformat(fact["end"]) - date.fromisoformat(fact["start"])).days + 1
            if 350 <= days <= 380 and math.isfinite(fact["val"]):
                matches.add((fact["start"], fact["val"]))
    return next(iter(matches)) if len(matches) == 1 else None


def entry_cash(tags, filings, use_comparatives=False):
    results = []
    for document in filings:
        reporting_document = {**filings[-1], "periodEnd": document["periodEnd"],
                              "originalAccession": document["accession"]} if use_comparatives else document
        cfo = period_fact(tags, CFO, reporting_document)
        ppe = period_fact(tags, PPE, reporting_document)
        if not cfo or not ppe or cfo[0] != ppe[0] or ppe[1] < 0:
            return results, "entry-cash-pair-unavailable"
        if results and date.fromisoformat(cfo[0]) - date.fromisoformat(results[-1]["periodEnd"]) != timedelta(days=1):
            return results, "entry-fiscal-periods-nonconsecutive"
        results.append({**reporting_document, "periodStart": cfo[0], "operatingCashUSD": cfo[1], "propertyPurchasesUSD": ppe[1],
                        "cashUSD": cfo[1] - ppe[1]})
    return results, "entry-cash-aligned" if len(results) == 3 else "entry-annual-history-unavailable"


def outcome_cash(filings, scoped, decision, discount_pct, predecessor_filing):
    rows, full_years = [], 0
    reason = "reported-outcomes-end"
    for filing in filings:
        end = filing.get("periodEnd", filing.get("roundedPeriodEnd"))
        if end and date.fromisoformat(end) <= decision:
            continue
        start = filing.get("periodStart")
        if not start:
            reason = "outcome-fiscal-period-unavailable"
            break
        start_date = date.fromisoformat(start)
        if start_date <= decision:
            continue
        if filing["accession"] == predecessor_filing:
            reason = "accounting-predecessor-changed"
            break
        if (rows and date.fromisoformat(rows[-1]["periodEnd"]) + timedelta(days=1) != start_date) or (not rows and (start_date - decision).days > 366):
            reason = "outcome-fiscal-periods-nonconsecutive"
            break
        if (filing["cashScope"] != "matched-reported-cash-lines" or
                scoped[filing["accession"]]["capexBasis"] == "reported-net-property-purchases"):
            reason = filing["cashScope"] if filing["cashScope"] != "matched-reported-cash-lines" else "outcome-property-netted"
            break
        end_date = date.fromisoformat(end)
        stub = "cashDurationQuarters" in filing
        duration = ((end_date - start_date).days + 1) / 365.25 if stub else 1
        discount = (1 + discount_pct / 100) ** (-(end_date - decision).days / 365.25)
        cash = Decimal(filing["cfoUSD"]) - Decimal(filing["capexUSD"])
        rows.append({"accession": filing["accession"], "periodStart": start, "periodEnd": end, "source": filing["source"],
                     "cashUSD": int(cash) if cash == cash.to_integral_value() else float(cash), "discount": discount,
                     "duration": duration, "ordinaryYear": not stub})
        full_years += int(not stub)
        if full_years == HORIZONS[-1]:
            return rows, "all-monitoring-horizons-complete"
    return rows, reason


def evaluate(history, outcomes, reference_scale=None):
    values = [row["cashUSD"] for row in history]
    scale = median(abs(value) for value in values) if reference_scale is None else reference_scale
    if scale == 0:
        return None, {}
    anchors = {"positiveCashMedian": median(values) if min(values) > 0 else None,
               "signedCashMedian": median(values), "signedCashMean": sum(values) / len(values), "lastCash": values[-1]}
    results = {}
    for horizon in HORIZONS:
        periods, ordinary = [], 0
        for row in outcomes:
            periods.append(row)
            ordinary += int(row["ordinaryYear"])
            if ordinary >= horizon:
                break
        if ordinary < horizon:
            continue
        actual = sum(row["cashUSD"] * row["discount"] for row in periods)
        weight = sum(row["duration"] * row["discount"] for row in periods)
        errors = {key: round((anchor * weight - actual) / (scale * weight), 8) for key, anchor in anchors.items() if anchor is not None}
        results[str(horizon)] = {"end": periods[-1]["periodEnd"], "actualCashPresentValueUSD": round(actual), "scaledSignedError": errors}
    return anchors, results


def score(rows, horizon):
    measured = [row["horizons"][str(horizon)]["scaledSignedError"] for row in rows if str(horizon) in row.get("horizons", {})]
    by_method = {method: {"medianAbsoluteError": median(abs(row[method]) for row in measured) if measured else None,
                          "overpredicted": sum(row[method] > 0 for row in measured), "underpredicted": sum(row[method] < 0 for row in measured)}
                 for method in METHODS}
    return {"paired": len(measured), "positiveCashMedianAvailable": sum("positiveCashMedian" in row for row in measured),
            "methods": by_method, "medianWinsVersusLast": sum(abs(row["signedCashMedian"]) < abs(row["lastCash"]) for row in measured),
            "medianLossesVersusLast": sum(abs(row["signedCashMedian"]) > abs(row["lastCash"]) for row in measured)}


def compare_vintages(reference, sample):
    older = {row["cik"]: row for row in reference}
    compared = defaultdict(list)
    new = defaultdict(int)
    lost = defaultdict(int)
    incompatible = defaultdict(int)
    for row in sample:
        first = older[row["cik"]]
        original = first.get("horizons", {})
        now = row.get("horizons", {})
        for year in now.keys() - original.keys():
            new[year] += 1
        for year in original.keys() - now.keys():
            lost[year] += 1
        shared = now.keys() & original.keys()
        if not shared:
            continue
        if first["outcomePeriods"] != row["outcomePeriods"]:
            raise ValueError(f"Actual cash paths differ for {row['ticker']}")
        old_spans = [(p["periodStart"], p["periodEnd"]) for p in first["entryReports"]]
        new_spans = [(p["periodStart"], p["periodEnd"]) for p in row["entryReports"]]
        if old_spans != new_spans:
            for year in shared:
                incompatible[year] += 1
            continue
        scale = median(abs(report["cashUSD"]) for report in first["entryReports"])
        _, rescaled = evaluate(row["entryReports"], row["outcomePeriods"], reference_scale=scale)
        for year in shared:
            compared[year].append((original[year]["scaledSignedError"], rescaled[year]["scaledSignedError"]))
    output = {}
    for horizon in HORIZONS:
        year = str(horizon)
        pairs = compared[year]
        methods = {}
        for method in METHODS:
            before = [abs(first[method]) for first, _ in pairs]
            after = [abs(latest[method]) for _, latest in pairs]
            methods[method] = {"firstFilingMedianError": median(before) if before else None,
                               "comparativeFilingMedianError": median(after) if after else None,
                               "comparativeWins": sum(y < x for x, y in zip(before, after)),
                               "comparativeLosses": sum(y > x for x, y in zip(before, after))}
        output[year] = {"pairedSameScale": len(pairs), "newlyCovered": new[year], "coverageLost": lost[year],
                        "incompatibleFiscalSpans": incompatible[year], "methods": methods}
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    parser.add_argument("--comparative-as-filed", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    registration_path = EVIDENCE.parent / "v4-signed-cash-benchmark-registration.json"
    registration = read_json(registration_path)
    if registration["sample"] != [row[0] for row in COHORTS] or (args.data_dir / "revision.txt").read_text(encoding="utf-8").strip() != REVISION:
        raise ValueError("Unregistered cohort or archive revision")
    paths, hashes = archived_shards(args.data_dir, "submissions", "sec/submissions/filings", 92)
    original_index = read_json(EVIDENCE / "select-sector-precise-filing-dates-2015.json.gz")
    if hashes != original_index["submissionsShardSha256"]:
        raise ValueError("The SEC filing index no longer matches the historical entry index")
    events_path = EVIDENCE / "paired-reviewed-share-events-2013-2015.json"
    predecessor = {row["cik"]: row["firstFiling"] for row in read_json(events_path)["accountingPredecessorChanges"]}
    inputs = {registration_path.name: file_hash(registration_path), events_path.name: file_hash(events_path)}
    reference = None
    if args.comparative_as_filed:
        vintage_path = EVIDENCE.parent / "v4-cash-filing-vintage-registration.json"
        reference_path = EVIDENCE / "signed-cash-benchmark-2013-2015.json"
        inputs.update({path.name: file_hash(path) for path in (vintage_path, reference_path)})
        if inputs[reference_path.name] != read_json(vintage_path)["referenceBenchmarkSha256"]:
            raise ValueError("Cash vintage benchmark input differs from its registration")
        reference = read_json(reference_path)["sample"]
    sample = []
    for index, (replay_name, facts_name, outcomes_name, scope_name) in enumerate(COHORTS):
        replay, outcome, scope = (read_json(EVIDENCE / name) for name in (replay_name, outcomes_name, scope_name))
        for name in (replay_name, outcomes_name, scope_name):
            inputs[name] = file_hash(EVIDENCE / name)
        cutoff = replay["decisionAt"]
        if cutoff != outcome["decisionAt"] or cutoff != scope["decisionAt"] or inputs[scope_name] != outcome["inputSha256"][scope_name]:
            raise ValueError("Cash scope does not match the audited outcome extract")
        raw = ((args.data_dir if index else EVIDENCE) / facts_name).read_bytes()
        payload = gzip.decompress(raw)
        expected = replay["factsPayloadSha256"] if index else replay["inputSha256"][facts_name]
        if sha256(payload if index else raw) != expected:
            raise ValueError("Entry facts do not match the frozen replay")
        inputs[facts_name] = sha256(payload)
        fact_pack = json.loads(payload)
        if fact_pack["decisionAt"] != cutoff:
            raise ValueError("Entry facts were cut at a different date")
        entries = [row for row in replay["issuers"] if row.get("signals")]
        ciks = sorted(row["cik"] for row in entries if row["forecast"]["kernel"]["model"] == "owner")
        filings = latest_annual_filings(paths, ciks, cutoff)
        facts = {row["cik"]: row["facts"].get("us-gaap", {}) for row in fact_pack["issuers"]}
        outcomes = {row["cik"]: row["filings"] for row in outcome["issuers"]}
        scoped = {row["accession"]: row for issuer in scope["issuers"] for row in issuer["filings"]}
        for entry in entries:
            cik = entry["cik"]
            row = {"cik": cik, "ticker": entry["ticker"], "decisionAt": cutoff, "signals": entry["signals"]}
            if cik not in ciks:
                sample.append({**row, "status": "other-valuation-model"})
                continue
            history, status = entry_cash(facts.get(cik, {}), filings[cik], args.comparative_as_filed)
            row.update({"status": status, "entryReports": history})
            if status == "entry-cash-aligned":
                interest = entry["forecast"]["kernel"]["discountRatePct"]
                observed, stop = outcome_cash(outcomes.get(cik, []), scoped, date.fromisoformat(cutoff), interest, predecessor.get(cik))
                anchors, horizons = evaluate(history, observed)
                row.update({"flatAnnualCashUSD": anchors, "outcomeStopReason": stop, "outcomePeriods": observed, "horizons": horizons})
            sample.append(row)
    if len({row["cik"] for row in sample}) != len(sample):
        raise ValueError("The same issuer occurs twice in the comparison")
    nongated = [row for row in sample if row.get("flatAnnualCashUSD") and row["flatAnnualCashUSD"]["positiveCashMedian"] is None]
    summary = {"comparable": len(sample), "entryCashAligned": sum(row["status"] == "entry-cash-aligned" for row in sample),
               "all": {years: score(sample, years) for years in HORIZONS},
               "windowRejectedByPositiveCashGate": {years: score(nongated, years) for years in HORIZONS}}
    result = {"schemaVersion": 1, "role": "consolidated-cash-forecast-diagnostic-not-shareholder-scoring", "scoredIssuers": 0,
              "inputSha256": inputs, "summary": summary, "sample": sample}
    output = EVIDENCE / "signed-cash-benchmark-2013-2015.json"
    if reference is not None:
        result["summary"]["comparedToFirstOriginalFilings"] = compare_vintages(reference, sample)
        result["role"] = "point-in-time-comparative-cash-forecast-diagnostic"
        output = EVIDENCE / "comparative-cash-benchmark-2013-2015.json"
    body = (json.dumps(result, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode()
    if args.check:
        if output.read_bytes() != body:
            raise ValueError("Cash forecast benchmark differs from the frozen comparison")
    else:
        tmp = output.with_suffix(".tmp")
        tmp.write_bytes(body)
        tmp.replace(output)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
