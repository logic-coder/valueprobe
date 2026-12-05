"""Extract original annual evidence for cash paid to, or available to, common shares."""

import argparse
import json
from collections import Counter, defaultdict
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path

import duckdb

from v4_sec_archive import EVIDENCE, REVISION, archived_shards, file_hash, read_json


BASIC_SHARES = "WeightedAverageNumberOfSharesOutstandingBasic"
BASIC_SHARES_ALTERNATE = "WeightedAverageNumberOfSharesIssuedBasic"
DILUTED_SHARES = "WeightedAverageNumberOfDilutedSharesOutstanding"
COMMON_INCOME = "NetIncomeLossAvailableToCommonStockholdersBasic"
PARENT_INCOME = "NetIncomeLoss"
SCALE_ANCHORS = {COMMON_INCOME: "USD", PARENT_INCOME: "USD", "EarningsPerShareBasic": "USD/shares",
                 "EarningsPerShareDiluted": "USD/shares"}
TAGS = {
    "NetCashProvidedByUsedInOperatingActivities": "USD",
    "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations": "USD",
    BASIC_SHARES: "shares",
    BASIC_SHARES_ALTERNATE: "shares",
    DILUTED_SHARES: "shares",
    "PaymentsToAcquireBusinessesNetOfCashAcquired": "USD",
    "PaymentsToAcquireBusinessesGross": "USD",
    "PaymentsToAcquireInterestInSubsidiariesAndAffiliates": "USD",
    "ProceedsFromDivestitureOfBusinessesNetOfCashDivested": "USD",
    "ProceedsFromDivestitureOfBusinesses": "USD",
    "ProceedsFromDivestitureOfBusinessesAndInterestsInAffiliates": "USD",
    "PaymentsOfDividendsCommonStock": "USD",
    "PaymentsOfDividends": "USD",
    "CommonStockDividendsPerShareCashPaid": "USD/shares",
    "CommonStockDividendsPerShareDeclared": "USD/shares",
    "NetIncomeLossAttributableToNoncontrollingInterest": "USD",
    "MinorityInterest": "USD",
    "PaymentsOfDividendsMinorityInterest": "USD",
    "ProceedsFromMinorityShareholders": "USD",
    "ProceedsFromSaleOfMinorityInterest": "USD",
    "ProceedsFromSaleOfNoncontrollingInterests": "USD",
    "MinorityInterestIncreaseFromContributions": "USD",
    "MinorityInterestDecreaseFromDistributionsToNoncontrollingInterestHolders": "USD",
    "PaymentsForRepurchaseOfCommonStock": "USD",
    "ProceedsFromStockPlans": "USD",
    "ShareBasedCompensation": "USD",
    "FinanceLeasePrincipalPayments": "USD",
    "FinanceLeaseInterestPaymentOnLiability": "USD",
    "OperatingLeasePayments": "USD",
    **SCALE_ANCHORS,
}


def number(raw):
    value = Decimal(raw)
    if not value.is_finite():
        raise ValueError(f"Invalid reported number: {raw}")
    return int(value) if value == value.to_integral_value() else float(value)


def reconcile_share_scale(aligned, groups):
    evidence = {}
    income_tag = COMMON_INCOME if COMMON_INCOME in groups else PARENT_INCOME
    income = aligned.get(income_tag)
    for share_tag, eps_tag in ((BASIC_SHARES, "EarningsPerShareBasic"), (DILUTED_SHARES, "EarningsPerShareDiluted")):
        shares, eps = aligned.get(share_tag), aligned.get(eps_tag)
        if shares is None or shares <= 0 or not income or not eps or income * eps <= 0:
            continue
        ratio = income / eps / shares
        if 0.02 < ratio < 50:
            continue
        # Only large conventional scale errors can be repaired from rounded EPS.
        scales = [factor for factor in (0.000001, 0.001, 1000, 1_000_000) if abs(ratio / factor - 1) <= 0.01]
        corrected = round(shares * scales[0]) if len(scales) == 1 else None
        evidence[share_tag] = {"sourceShares": shares, "netIncomeTag": income_tag, "netIncomeUSD": income,
                               "epsTag": eps_tag, "epsUSD": eps, "reconciledShares": corrected if corrected else None}
        if corrected:
            aligned[share_tag] = corrected
        else:
            # A known severe inconsistency cannot become a cash denominator.
            del aligned[share_tag]
    return evidence


def filing_evidence(metadata, scope, facts):
    period_end = date.fromisoformat(metadata["periodEnd"])
    quarters = metadata.get("cashDurationQuarters")
    groups = defaultdict(list)
    for tag, unit, start, raw in facts:
        duration = (period_end - date.fromisoformat(start)).days + 1 if start else None
        if TAGS[tag] != unit or (duration is None) != (tag == "MinorityInterest"):
            continue
        if duration is not None and not (abs(duration - quarters * 91.3125) <= 15 if quarters else 350 <= duration <= 380):
            continue
        groups[tag].append({"start": start, "unit": unit, "value": number(raw)})
    expected = {fact["tag"]: number(fact["valueUSD"]) for fact in scope.get("cfoEvidence", []) if fact["valueUSD"] is not None}
    cfo = [(tag, group[0]) for tag, group in groups.items() if tag in expected and len(group) == 1 and group[0]["value"] == expected[tag]]
    dates = sorted({fact["start"] for _, fact in cfo})
    period_start = dates[0] if len(dates) == 1 else None
    aligned = {tag: facts[0]["value"] for tag, facts in groups.items() if len(facts) == 1 and (
        (tag == "MinorityInterest" and facts[0]["start"] is None) or (period_start and facts[0]["start"] == period_start)
    )}
    alternate = aligned.pop(BASIC_SHARES_ALTERNATE, None)
    alternate_evidence = None
    if BASIC_SHARES not in groups and alternate is not None and alternate > 0:
        income_tag = COMMON_INCOME if COMMON_INCOME in groups else PARENT_INCOME
        income, eps = aligned.get(income_tag), aligned.get("EarningsPerShareBasic")
        if income and eps and abs(income / (eps * alternate) - 1) <= 0.01:
            aligned[BASIC_SHARES] = alternate
            alternate_evidence = {"sourceTag": BASIC_SHARES_ALTERNATE, "sourceShares": alternate,
                                  "netIncomeTag": income_tag, "netIncomeUSD": income, "epsUSD": eps}
    scale = reconcile_share_scale(aligned, groups)
    for tag in SCALE_ANCHORS:
        aligned.pop(tag, None)
    financing_cash, disputed_cash = {}, []
    debt_cash = None
    if period_start:
        for kind, evidence in scope.get("financingCashEvidence", {}).items():
            by_report = defaultdict(list)
            try:
                for fact in evidence:
                    by_report[fact["report"]].append(number(fact["valueUSD"]))
            except (InvalidOperation, ValueError):
                disputed_cash.append(kind)
                continue
            values = {value for values in by_report.values() for value in values}
            if len(values) == 1 and all(len(values) == 1 for values in by_report.values()) and min(values) >= 0:
                financing_cash[kind] = next(iter(values))
            else:
                disputed_cash.append(kind)
        debt_reports = scope.get("debtCashEvidence", [])
        debt_amounts = {(number(report["identifiedNetBorrowingUSD"]), number(report["unclassifiedGrossCashUSD"])) for report in debt_reports}
        if len(debt_amounts) == 1 and not any(report.get("pendingDebtLines") for report in debt_reports):
            net, unclassified = next(iter(debt_amounts))
            debt_cash = {"identifiedNetBorrowing": net, "unclassifiedGrossCash": unclassified}
        elif debt_reports:
            disputed_cash.append("netBorrowing")
    return {"accession": metadata["accession"], "periodStart": period_start, "periodEnd": metadata["periodEnd"],
            "filed": metadata["filingDate"], "source": metadata.get("primaryDocument", metadata["filingIndex"]),
            "cashScope": scope["status"], "cfoUSD": scope.get("cfoUSD"), "capexUSD": scope.get("capexUSD"),
            **({"cashDurationQuarters": quarters} if quarters else {}),
            **({"unpaidCapitalEvidence": scope["unpaidCapitalEvidence"]} if "unpaidCapitalEvidence" in scope else {}),
            **({"financingCashUSD": financing_cash} if financing_cash else {}),
            **({"debtCashUSD": debt_cash} if debt_cash else {}),
            **({"disputedFinancingCash": disputed_cash} if disputed_cash else {}),
            **({"shareScaleEvidence": scale} if scale else {}),
            **({"basicShareTagEvidence": alternate_evidence} if alternate_evidence else {}),
            "investmentWorkingCapitalEvidence": scope.get("investmentWorkingCapitalEvidence", []),
            "alignedFacts": aligned, "otherFacts": {tag: rows for tag, rows in groups.items()
                                                   if tag not in aligned and tag not in SCALE_ANCHORS and tag != BASIC_SHARES_ALTERNATE}}


def usable_horizons(filings, entry, *, allow_next_day_start=False):
    decision = date.fromisoformat(entry)
    pending = {years: decision.replace(year=decision.year + years) for years in (1, 3, 5, 10)}
    reached = []
    previous_end = None
    full_years = 0
    for row in filings:
        if not row.get("periodStart") or row["cashScope"] != "matched-reported-cash-lines":
            break
        shares = row["alignedFacts"].get(BASIC_SHARES)
        if shares is None or shares <= 0:
            break
        start, end = (date.fromisoformat(row[key]) for key in ("periodStart", "periodEnd"))
        latest_start = decision + timedelta(days=1) if allow_next_day_start else decision
        if (previous_end is None and not (start <= latest_start and decision < end)) or (
            previous_end is not None and (start - previous_end).days != 1
        ):
            break
        full_years += int("cashDurationQuarters" not in row)
        for years, anniversary in tuple(pending.items()):
            if full_years >= years and end >= anniversary:
                reached.append(years)
                del pending[years]
        previous_end = end
    return reached


def russell_exact_cash_evidence(data_dir, scope_path, check):
    scope = read_json(scope_path)
    lock_path = scope_path.with_name("russell-outcome-lock-2015.json")
    lock = read_json(lock_path)
    if (scope["role"] != "russell-consolidated-statement-scope-before-owner-attribution"
            or scope["lockSha256"] != file_hash(lock_path) or scope["decisionAt"] != lock["decisionAt"]
            or [row["cik"] for row in scope["issuers"]] != lock["issuers"]):
        raise ValueError("Exact cash evidence requires the locked Russell statement scope")
    for name, expected in lock["inputSha256"].items():
        if file_hash(Path(name)) != expected:
            raise ValueError(f"Russell research input differs from its pre-outcome lock: {name}")
    entry_path = data_dir / "spdr-russell-1000-companyfacts-asof-2015.json.gz"
    locked_replay = read_json(scope_path.with_name("russell-cash-evidence-replay.json"))
    if (lock["inputSha256"].get(scope_path.with_name("russell-cash-evidence-replay.json").as_posix())
            != file_hash(scope_path.with_name("russell-cash-evidence-replay.json"))
            or locked_replay["hashes"].get(entry_path.as_posix()) != file_hash(entry_path)):
        raise ValueError("Outcome and entry evidence must use the same archived facts")
    entry = read_json(entry_path)
    paths, hashes = archived_shards(data_dir, "companyfacts", "sec/companyfacts/facts", 420)
    if hashes != entry["companyFactsShardSha256"]:
        raise ValueError("The outcome and entry facts archives differ")
    targets = {}
    capex_tags = set()
    for issuer in scope["issuers"]:
        for row in issuer["filings"]:
            if row["status"] != "matched-reported-cash-lines":
                continue
            if row["accession"] in targets:
                raise ValueError("An original cash filing has multiple target identities")
            targets[row["accession"]] = row
            capex_tags.update(item["tag"] for item in row["capexEvidence"])
    with duckdb.connect() as database:
        records = database.execute("""
            select distinct try_cast(cik as bigint), accn, form, filed, "end", tag, unit, start, val
            from read_parquet(?) where taxonomy = 'us-gaap' and accn in (select unnest(?))
              and tag in (select unnest(?))
            order by accn, tag, unit, start, val
            """, [paths, sorted(targets), sorted(TAGS.keys() | capex_tags)]).fetchall()
    facts = defaultdict(list)
    for cik, accession, form, filed, end, *fact in records:
        target = targets[accession]
        if (cik, form, filed, end) == (target["cik"], target["form"], target["filed"], target["periodEnd"]):
            facts[accession].append(fact)
    issuers = []
    for issuer in scope["issuers"]:
        filings = []
        for row in issuer["filings"]:
            accession = row["accession"]
            if accession not in targets:
                filings.append({"accession": accession, "periodEnd": row["periodEnd"], "cashScope": row["status"]})
                continue
            filed = row["filed"]
            source = f"https://www.sec.gov/Archives/edgar/data/{issuer['cik']}/{accession.replace('-', '')}/{accession}-index.htm"
            metadata = {"accession": accession, "periodEnd": row["periodEnd"], "filingDate": filed, "filingIndex": source}
            original = facts[accession]
            evidence = filing_evidence(metadata, row, [fact for fact in original if fact[0] in TAGS])
            period = evidence["periodStart"]
            expected_capex = {(fact["tag"], number(fact["valueUSD"])) for fact in row["capexEvidence"]}
            actual_capex = {(tag, number(value)) for tag, unit, start, value in original
                            if tag in {item[0] for item in expected_capex} and unit == "USD" and period and start == period}
            evidence["cashScope"] = ("same-filing-cash-period-unverified" if not period else
                                     "same-filing-capex-period-unverified" if not expected_capex or expected_capex != actual_capex else
                                     evidence["cashScope"])
            evidence["capexBasis"] = row.get("capexBasis")
            filings.append(evidence)
        issuers.append({"cik": issuer["cik"], "calendarStatus": issuer["calendarStatus"], "filings": filings,
                        "continuousSourceHorizons": usable_horizons(filings, scope["decisionAt"], allow_next_day_start=True)})
    all_filings = [row for issuer in issuers for row in issuer["filings"]]
    counts = {"issuers": len(issuers), "statementStatus": dict(sorted(Counter(row["cashScope"] for row in all_filings).items())),
              "continuousCashAndWeightedSharesByHorizon": {years: sum(years in row["continuousSourceHorizons"] for row in issuers)
                                                          for years in (1, 3, 5, 10)}}
    report = {"role": "russell-exact-period-cash-and-share-inputs-before-claim-scoring", "scoredIssuers": 0,
              "decisionAt": scope["decisionAt"], "lockSha256": file_hash(lock_path), "scopeSha256": file_hash(scope_path),
              "entryFactsSha256": file_hash(entry_path), "counts": counts, "issuers": issuers}
    output = scope_path.with_name(scope_path.stem + "-claims-alignment.json")
    body = (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    if check:
        if output.read_bytes() != body:
            raise ValueError("Russell exact cash evidence differs from the verified extract")
    else:
        temporary = output.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(output)
    print(json.dumps(counts, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    parser.add_argument("--check", action="store_true")
    cohort = parser.add_mutually_exclusive_group()
    cohort.add_argument("--supplemental", action="store_true")
    cohort.add_argument("--midcap", action="store_true")
    cohort.add_argument("--russell-scope", type=Path, metavar="SCOPE")
    args = parser.parse_args()
    if (args.data_dir / "revision.txt").read_text(encoding="utf-8").strip() != REVISION:
        raise ValueError("Unexpected mirror revision")
    if args.russell_scope:
        russell_exact_cash_evidence(args.data_dir, args.russell_scope, args.check)
        return
    lineage_file = EVIDENCE / ("midcap-400-covers-2013.json" if args.midcap else
                               "select-sector-supplemental-covers-2015.json" if args.supplemental else
                               "select-sector-security-lineage-2015.json")
    scope_file = EVIDENCE / ("midcap-400-cash-scope-2013.json" if args.midcap else
                             "select-sector-fsds-supplemental-cash-scope-2015.json" if args.supplemental else
                             "select-sector-fsds-cash-scope-2015.json")
    timing_file = EVIDENCE / ("midcap-400-filing-dates-2013.json.gz" if args.midcap else
                              "select-sector-supplemental-filing-dates-2015.json.gz" if args.supplemental else
                              "select-sector-precise-filing-dates-2015.json.gz")
    entry_file = EVIDENCE / "select-sector-companyfacts-asof-2015.json.gz"
    lineage, cash, timing, entry = (read_json(path) for path in (lineage_file, scope_file, timing_file, entry_file))
    day = lineage["decisionAt"]
    if any(report["decisionAt"] != day for report in (cash, timing)) or (not args.midcap and entry["decisionAt"] != day):
        raise ValueError("Source inventories disagree on the decision date")
    from_listings = args.supplemental or args.midcap
    identities = {row["cik"]: row["ticker"] for row in lineage["securities"]
                  if not from_listings or row["status"] == "ordinary-listing-verified"}
    by_issuer = {issuer["cik"]: issuer["filings"] for issuer in cash["issuers"]}
    if from_listings:
        if not by_issuer.keys() <= identities.keys() or timing["inputSha256"].get(scope_file.name) != file_hash(scope_file):
            raise ValueError("Supplemental cash evidence disagrees with the verified securities or filing index")
        for cik in identities:
            by_issuer.setdefault(cik, [])
    ciks = set(by_issuer)
    if not identities.keys() <= ciks:
        raise ValueError("Cash scope is missing a verified historical security")
    targets = {row["accession"]: row for row in timing["filings"]
               if row["cik"] in ciks and row["use"] == "outcome" and row["status"] == "period-reconciled"}
    source_paths, hashes = archived_shards(args.data_dir, "companyfacts", "sec/companyfacts/facts", 420)
    if hashes != entry["companyFactsShardSha256"]:
        raise ValueError("The outcome and entry extracts must use the same pinned Company Facts archive")
    with duckdb.connect() as connection:
        rows = connection.execute(
            """
            select distinct try_cast(cik as bigint), accn, form, filed, "end", tag, unit, start, val
            from read_parquet(?)
            where taxonomy = 'us-gaap' and accn in (select unnest(?)) and tag in (select unnest(?))
            order by accn, tag, unit, start, val
            """,
            [source_paths, sorted(targets), sorted(TAGS)],
        ).fetchall()
    selected = defaultdict(list)
    for cik, accn, form, filed, end, *fact in rows:
        metadata = targets[accn]
        if (cik, form, filed, end) == (metadata["cik"], metadata["form"], metadata["filingDate"], metadata["periodEnd"]):
            selected[accn].append(fact)
    issuers = []
    for cik in sorted(ciks):
        filings = []
        for scope in by_issuer[cik]:
            accn = scope["accession"]
            if accn not in targets:
                filings.append({"accession": accn, "roundedPeriodEnd": scope["periodEnd"], "status": "exact-filing-period-unavailable"})
                continue
            filings.append(filing_evidence(targets[accn], scope, selected[accn]))
        issuers.append({"cik": cik, "ticker": identities.get(cik), "continuousSourceHorizons": usable_horizons(filings, day), "filings": filings})
    all_filings = [row for issuer in issuers for row in issuer["filings"]]
    known_security_filings = [row for issuer in issuers if issuer["cik"] in identities for row in issuer["filings"]]
    references = {
        "0001104659-26-017410": {"WeightedAverageNumberOfSharesOutstandingBasic": 274_263_000},
        "0000950170-25-083705": {"NetCashProvidedByUsedInOperatingActivities": 1_506_000_000},
        "0001324404-17-000007": {"ProceedsFromMinorityShareholders": 2_800_000_000, "PaymentsOfDividendsMinorityInterest": 119_000_000},
        "0001324404-26-000007": {"ProceedsFromMinorityShareholders": 291_000_000, "PaymentsOfDividendsMinorityInterest": 304_000_000},
        "0001562762-22-000031": {BASIC_SHARES: 1_324_194_000, DILUTED_SHARES: 1_328_151_000},
    }
    reference_capex = {"0000037996-26-000015": 8_815_000_000, "0000049071-23-000011": 1_120_000_000,
                       "0001047469-17-000899": 461_000_000} if args.supplemental else {}
    if args.supplemental:
        references = {
            "0000037996-26-000015": {"NetCashProvidedByUsedInOperatingActivities": 21_282_000_000,
                                    "WeightedAverageNumberOfSharesOutstandingBasic": 3_979_000_000},
            "0000950170-22-004076": {BASIC_SHARES: 146_000_000, DILUTED_SHARES: 148_000_000,
                                    "FinanceLeasePrincipalPayments": 93_000_000,
                                    "FinanceLeaseInterestPaymentOnLiability": 105_000_000, "OperatingLeasePayments": 311_000_000},
            "0001193125-26-115982": {"FinanceLeasePrincipalPayments": 75_000_000,
                                    "FinanceLeaseInterestPaymentOnLiability": 117_000_000, "OperatingLeasePayments": 278_000_000},
            "0001564590-19-003670": {BASIC_SHARES: 351_000_000, DILUTED_SHARES: 351_800_000},
            "0000049071-23-000011": {"NetCashProvidedByUsedInOperatingActivities": 4_587_000_000},
            "0001047469-17-000899": {BASIC_SHARES: 255_360_000,
                                    "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations": 4_026_000_000},
        }
    if args.midcap:
        reference_capex = {"0001144215-23-000090": 66_700_000}
        references = {"0001144215-23-000090": {BASIC_SHARES: 31_806_000,
                                               "NetCashProvidedByUsedInOperatingActivities": 578_100_000}}
    by_accession = {row["accession"]: row for row in all_filings}
    controls = []
    for accession, facts in references.items():
        row = by_accession[accession]
        if any(row["alignedFacts"].get(tag) != value for tag, value in facts.items()):
            raise ValueError(f"Cash or ownership evidence differs from the reviewed original filing: {accession}")
        capex = reference_capex.get(accession)
        if capex is not None and (row["capexUSD"] is None or Decimal(row["capexUSD"]) != capex):
            raise ValueError(f"Reported capital spending differs from the reviewed original filing: {accession}")
        controls.append({"accession": accession, "source": row["source"], "facts": facts,
                         **({"capexUSD": capex} if capex is not None else {})})
    counts = {"issuers": len(issuers), "annualFilings": len(all_filings),
              "exactPeriodsWithCfoMatch": sum(bool(row.get("periodStart")) for row in all_filings),
              "historicalSecurities": len(identities), "historicalSecurityFilings": len(known_security_filings),
              "historicalSecurityFilingsWithCfoMatch": sum(bool(row.get("periodStart")) for row in known_security_filings),
              "continuousCashAndWeightedSharesByHorizon": {years: sum(years in row["continuousSourceHorizons"] for row in issuers) for years in (1, 3, 5, 10)},
              "alignedFactsByTag": dict(sorted(Counter(tag for row in all_filings for tag in row.get("alignedFacts", {})).items()))}
    result = {"schemaVersion": 1, "role": "first-annual-filing-cash-and-share-claim-inputs",
              "decisionAt": day, "revision": REVISION, "counts": counts, "controls": controls, "scoredIssuers": 0,
              "inputSha256": {path.name: file_hash(path) for path in (lineage_file, scope_file, timing_file, entry_file)}, "issuers": issuers}
    path = EVIDENCE / ("midcap-400-ownership-cash-2013.json" if args.midcap else
                       "select-sector-supplemental-ownership-cash-2015.json" if args.supplemental else
                       "select-sector-ownership-cash-evidence-2015.json")
    content = (json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False) + "\n").encode("utf-8")
    if args.check:
        if path.read_bytes() != content:
            raise ValueError("Ownership cash evidence differs from the archived output")
    else:
        temporary = path.with_suffix(".tmp")
        temporary.write_bytes(content)
        temporary.replace(path)
    print(json.dumps(counts, indent=2))


if __name__ == "__main__":
    main()
