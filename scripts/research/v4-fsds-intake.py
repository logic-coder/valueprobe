"""Read staged SEC statement Parquet files and verify extracts against original filings."""

import argparse
import gzip
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path

import duckdb

from v4_russell_identity import russell_identity_sources, russell_symbol_leads


ROOT = Path(__file__).resolve().parent
EVIDENCE = ROOT / "v4-evidence"
CAPEX_TAG = "PaymentsToAcquirePropertyPlantAndEquipment"
CFO_TAG = "NetCashProvidedByUsedInOperatingActivities"
CFO_CONTINUING_TAG = "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"
CAPEX_ALT_TAG = "PaymentsToAcquireProductiveAssets"
RELEASE = "10990903244941e14a354db9882057f32968a2a7"
TRANSITION_FORMS = {"10-QT", "10-KT"}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def normalized_issuer(name):
    value = unicodedata.normalize("NFKD", name).casefold()
    value = re.sub(r"\s*\(class\s+[^)]+\)\s*$", "", value)
    value = re.sub(r"\s*/[a-z]{2,5}/?\s*$", "", value)
    value = re.sub(r"\b(corporation|corp|company|co|incorporated|inc|limited|ltd|plc)\b", "", value)
    return re.sub(r"[^a-z0-9]", "", value)


def official_index(cik, accession):
    if not re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", accession):
        raise ValueError(f"Invalid SEC accession: {accession}")
    return f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-', '')}/{accession}-index.htm"


def history_leads(connection, submission_paths, names, decision_at):
    rows = connection.execute(
        """
        select cik, name, adsh, form, period, filed, accepted
        from read_parquet(?)
        where form in ('10-K', '10-Q', '20-F', '40-F')
          and try_cast(cik as bigint) > 0
          and filed < ?
          and try_cast(accepted as timestamp) < try_cast(? as timestamp)
        """,
        [[str(path) for path in submission_paths], decision_at.replace("-", ""), decision_at],
    ).fetchall()
    states = {}
    for cik_raw, name, accession, form, period, filed, accepted in rows:
        if not name:
            continue
        cik = int(cik_raw)
        by_issuer = states.setdefault(normalized_issuer(name), {})
        previous = by_issuer.get(cik)
        if not previous or (accepted, accession) > (previous["acceptedAsIndexed"], previous["accession"]):
            by_issuer[cik] = {
                "cik": cik, "filedName": name, "accession": accession, "form": form,
                "period": period, "filed": filed, "acceptedAsIndexed": accepted,
                "filingIndex": official_index(cik, accession),
            }
    return [{"securityName": name, "matches": sorted(states.get(normalized_issuer(name), {}).values(), key=lambda item: item["cik"])}
            for name in names]


def verify_facts(connection, path, accession, period, expected):
    rows = connection.execute(
        """
        select tag, value from read_parquet(?)
        where adsh = ? and ddate = ? and qtrs = '4' and uom = 'USD'
          and coalesce(coreg, '') = '' and coalesce(segments, '') = ''
          and tag in (select unnest(?))
        """,
        [str(path), accession, period, list(expected)],
    ).fetchall()
    facts = dict(rows)
    if len(facts) != len(rows) or set(facts) != set(expected):
        raise ValueError(f"Incomplete or duplicate consolidated facts for {accession}")
    for tag, amount in expected.items():
        if Decimal(facts[tag]) != amount:
            raise ValueError(f"{accession} {tag} disagrees with the source filing")
    return expected


def write_or_check(output, result, check):
    content = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if check:
        if output.read_text(encoding="utf-8") != content:
            raise ValueError(f"FSDS intake differs from {output.name}")
    else:
        output.write_text(content, encoding="utf-8", newline="\n")


def russell_identity_leads(cache, insider_archive, check):
    registry = ROOT / "v4-release-roster-registration-2015.json"
    registration = read_json(registry)
    roster_path = ROOT / registration["rosterFile"]
    decision = registration["decisionAt"]
    if file_hash(roster_path) != registration["rosterSha256"] or registration["decisionGate"]["scored"]:
        raise ValueError("Russell identity intake requires the registered, unscored source roster")
    paths = [cache / f"sub-2015q{quarter}.parquet" for quarter in range(1, 5)]
    source_index = EVIDENCE / "select-sector-fsds-annual-map-2015.json"
    pinned = read_json(source_index)["sourceSha256"]
    hashes = {path.name: file_hash(path) for path in paths}
    if hashes != {name: pinned[name] for name in hashes}:
        raise ValueError("Russell issuer names differ from the pinned FSDS source")
    roster = read_json(roster_path)["rows"]
    names = [re.sub(r"(?:\s*\([a-z]\))+$", "", row[0], flags=re.I) for row in roster]
    with duckdb.connect() as connection:
        filings = history_leads(connection, paths, names, decision)
    prior_ciks, prior_hashes = russell_identity_sources(ROOT)
    rows, counts = russell_symbol_leads(names, filings, prior_ciks, decision, insider_archive)
    result = {
        "role": "russell-1000-as-of-primary-symbol-leads-only", "decisionAt": decision,
        "registrationSha256": file_hash(registry),
        "fsdsRevision": RELEASE, "fsdsSourceSha256": hashes, "priorSourceSha256": prior_hashes,
        "insiderSource": "https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/2015q3_form345.zip",
        "insiderSourceSha256": file_hash(insider_archive),
        "priorOrRelatedIssuers": len(prior_ciks), "sampleSealed": False, "scoredIssuers": 0, "counts": counts,
        "columns": ["rosterLine", "status", "matchingHistoricalCiks", "periodicFilingAccession", "symbol", "symbolFilings"],
        "symbolFilingColumns": ["accession", "filed", "securityTitle"],
        "rows": rows,
    }
    write_or_check(EVIDENCE / "spdr-russell-1000-identity-leads-2015.json", result, check)
    print(json.dumps(counts, indent=2))


def classify_issuer_leads(holdings, mapped, excluded):
    preferred = {}
    for row, lookup in sorted(zip(holdings, mapped, strict=True), key=lambda item: (-item[0]["valueUSD"], item[0]["sourceLine"])):
        if len(lookup["matches"]) == 1:
            preferred.setdefault(lookup["matches"][0]["cik"], row["sourceLine"])

    rows = []
    for row, lookup in zip(holdings, mapped, strict=True):
        matches = lookup["matches"]
        cik = matches[0]["cik"] if len(matches) == 1 else None
        if not matches:
            status = "historical-issuer-unmatched"
        elif cik is None:
            status = "historical-issuer-ambiguous"
        elif cik in excluded:
            status = "previous-roster-or-research-cik-match"
        elif preferred[cik] != row["sourceLine"]:
            status = "duplicate-filing-cik-lead"
        else:
            status = "pending-security-and-succession-verification"
        rows.append({**row, "status": status, "matches": matches})
    return rows, dict(sorted(Counter(row["status"] for row in rows).items()))


def supplemental_identity_leads(cache, check):
    roster_file = EVIDENCE / "select-sector-spdr-supplement-2014.json"
    base_file = ROOT / "v4-continuation-preregistration-2015.json"
    identity_file = EVIDENCE / "select-sector-fsds-intake-2015.json"
    actions_file = EVIDENCE / "select-sector-historical-company-actions.json"
    roster, base, identities, actions = map(read_json, (roster_file, base_file, identity_file, actions_file))
    decision = base["universe"]["decisionAt"]
    if roster["decisionAt"] != decision or identities["decisionAt"] != decision or identities["revision"] != RELEASE or roster["scored"]:
        raise ValueError("Supplemental identity intake must use the frozen entry sources")
    quarter_paths = [cache / f"sub-{quarter}.parquet" for quarter in ("2014q4", "2015q1")]
    hashes = {path.name: file_hash(path) for path in quarter_paths}
    if any(identities["sourceSha256"].get(name) != digest for name, digest in hashes.items()):
        raise ValueError("Supplemental and original historical identity sources must match")

    holdings = [{"sector": sector, "securityName": name, "shares": shares, "valueUSD": usd, "sourceLine": line}
                for sector, table in roster["sectors"].items() for name, shares, usd, line in table["holdings"]]
    if len(holdings) != roster["size"] or len({row["sourceLine"] for row in holdings}) != len(holdings):
        raise ValueError("Supplemental holding lines must be complete and unique")
    names = [re.sub(r"(?:\s+\([a-z]\))+$", "", row["securityName"]) for row in holdings]
    with duckdb.connect() as connection:
        mapped = history_leads(connection, quarter_paths, names, decision)
    previously_researched = set(base["independence"]["priorIssuerCiks"])
    registered = {entry["cik"] for row in identities["rows"] for entry in row["matches"]}
    successors = {row["successorCik"] for row in actions["events"]
                  if row.get("successorCik") and row["cik"] in registered | previously_researched}
    rows, counts = classify_issuer_leads(holdings, mapped, previously_researched | registered | successors)
    result = {"schemaVersion": 1, "role": "supplemental-as-of-issuer-leads-only", "decisionAt": decision,
              "revision": RELEASE, "sourceSha256": hashes, "inputSha256": {
                  path.name: file_hash(path) for path in (roster_file, base_file, identity_file, actions_file)},
              "counts": counts, "scoredIssuers": 0, "rows": rows}
    write_or_check(EVIDENCE / "select-sector-fsds-supplemental-identities-2015.json", result, check)
    print(json.dumps(counts, indent=2))


def midcap_identity_leads(cache, check):
    registry_path = ROOT / "v4-continuation-preregistration-2013-midcap.json"
    registry = read_json(registry_path)
    universe = registry["universe"]
    if registry["panelSealed"] or registry["scored"]:
        raise ValueError("Midcap intake requires the frozen, unscored source roster")
    decision = universe["decisionAt"]
    pinned = {universe["file"]: universe["sha256"], registry["baseProtocol"]["file"]: registry["baseProtocol"]["sha256"],
              **registry["independence"]["additionalFrozenSources"]}
    for relative, expected in pinned.items():
        if file_hash(ROOT / relative) != expected:
            raise ValueError(f"Wrong frozen midcap source: {relative}")
    roster = read_json(ROOT / universe["file"])
    base = read_json(ROOT / registry["baseProtocol"]["file"])
    prior_paths = (EVIDENCE / "select-sector-fsds-intake-2015.json", EVIDENCE / "select-sector-fsds-supplemental-identities-2015.json")
    excluded = set(base["independence"]["priorIssuerCiks"])
    for path in prior_paths:
        excluded.update(match["cik"] for row in read_json(path)["rows"] for match in row["matches"])
    older_actions = read_json(EVIDENCE / "select-sector-historical-company-actions.json")["events"]
    reviewed_cases = read_json(EVIDENCE / "select-sector-reviewed-action-terms-2015.json")["cases"]
    links = {(row["cik"], row["successorCik"]) for row in older_actions if row.get("successorCik")}
    links.update((event["cik"], successor["cik"]) for case in reviewed_cases for event in case["events"]
                 for term in event["terms"] for successor in term["successors"])
    while related := {cik for pair in links if excluded.intersection(pair) for cik in pair}.difference(excluded):
        excluded.update(related)

    quarters = [f"2012q{quarter}" for quarter in range(1, 5)] + ["2013q1"]
    paths = [cache / f"sub-{quarter}.parquet" for quarter in quarters]
    pinned_quarters = read_json(EVIDENCE / "select-sector-fsds-annual-map-2015.json")["sourceSha256"]
    source_hashes = {path.name: file_hash(path) for path in paths}
    if any(pinned_quarters.get(name) != digest for name, digest in source_hashes.items()):
        raise ValueError("Midcap identity source differs from the pinned SEC archive")
    holdings = [{"securityName": name, "shares": shares, "valueUSD": usd, "sourceLine": line}
                for name, shares, usd, line in roster["holdings"]]
    if len(holdings) != universe["size"] or len({row["sourceLine"] for row in holdings}) != len(holdings):
        raise ValueError("Midcap holding lines must be complete and unique")
    names = [re.sub(r",?\s+class\s+[a-z0-9]+$", "", row["securityName"], flags=re.IGNORECASE) for row in holdings]
    with duckdb.connect() as connection:
        mapped = history_leads(connection, paths, names, decision)
    rows, counts = classify_issuer_leads(holdings, mapped, excluded)
    control = next(row for row in rows if row["securityName"] == "ACI Worldwide, Inc.")
    if [match["cik"] for match in control["matches"]] != [935036]:
        raise ValueError("ACI Worldwide CIK differs from the original 2012 quarterly filing")
    result = {"schemaVersion": 1, "role": "midcap-as-of-issuer-leads-only", "decisionAt": decision, "revision": RELEASE,
              "registrationSha256": file_hash(registry_path), "sourceSha256": source_hashes,
              "excludedPastAndLinkedCiks": len(excluded), "scoredIssuers": 0, "counts": counts,
              "originalFilingControl": {"cik": 935036, "source": "https://www.sec.gov/Archives/edgar/data/935036/000119312512461815/R1.htm"},
              "rows": rows}
    write_or_check(EVIDENCE / "midcap-400-asof-issuer-leads-2013.json", result, check)
    print(json.dumps(counts, indent=2))


def annual_map_path(supplemental, midcap=False):
    return EVIDENCE / ("midcap-400-annual-map-2013.json" if midcap else
                       "select-sector-fsds-supplemental-annual-map-2015.json" if supplemental else "select-sector-fsds-annual-map-2015.json")


def annual_filing_map(cache, check, supplemental=False, midcap=False):
    registration = read_json(ROOT / "v4-continuation-preregistration-2015.json")
    intake = read_json(EVIDENCE / "select-sector-fsds-intake-2015.json")
    if intake["revision"] != RELEASE or intake["decisionAt"] != registration["universe"]["decisionAt"]:
        raise ValueError("Annual index must use the registered intake source")
    quarter_paths = [cache / f"sub-{year}q{quarter}.parquet"
                     for year in range(2012, 2027) for quarter in range(1, 4 if year == 2026 else 5)]
    missing = [path.name for path in quarter_paths if not path.is_file()]
    if missing:
        raise ValueError(f"Missing filing quarters: {', '.join(missing)}")
    if any(file_hash(cache / file) != digest for file, digest in intake["sourceSha256"].items() if file in {p.name for p in quarter_paths}):
        raise ValueError("Staged filing source disagrees with the verified intake")
    decision = intake["decisionAt"]
    if midcap:
        midcap_registry = ROOT / "v4-continuation-preregistration-2013-midcap.json"
        decision = read_json(midcap_registry)["universe"]["decisionAt"]
    if supplemental or midcap:
        covers_path = EVIDENCE / ("midcap-400-covers-2013.json" if midcap else "select-sector-supplemental-covers-2015.json")
        covers = read_json(covers_path)
        if covers["decisionAt"] != decision or (midcap and covers["inputSha256"].get(midcap_registry.name) != file_hash(midcap_registry)):
            raise ValueError("Filing inventory must use the registered entry date and securities")
        ciks = sorted({row["cik"] for row in covers["securities"] if row["status"] == "ordinary-listing-verified"})
    else:
        ciks = sorted({row["matches"][0]["cik"] for row in intake["rows"] if len(row["matches"]) == 1})
    forms = ["10-K", "20-F", "40-F", *sorted(TRANSITION_FORMS)] if midcap else ["10-K", "20-F", "40-F"]
    with duckdb.connect() as connection:
        rows = connection.execute(
            """
            select try_cast(cik as bigint), period, adsh, form, accepted, filename
            from read_parquet(?, filename = true)
            where try_cast(cik as bigint) in (select unnest(?))
              and form in (select unnest(?))
              and regexp_full_match(period, '[0-9]{8}')
              and try_cast(accepted as timestamp) is not null
            qualify row_number() over (partition by cik, period order by try_cast(accepted as timestamp), adsh, filename) = 1
            order by try_cast(cik as bigint), period
            """,
            [[str(path) for path in quarter_paths], ciks, forms],
        ).fetchall()
    grouped = {cik: [] for cik in ciks}
    for cik, period, accession, form, accepted, filename in rows:
        try:
            period_end = date.fromisoformat(f"{period[:4]}-{period[4:6]}-{period[6:]}")
        except ValueError:
            continue
        if datetime.fromisoformat(accepted).date() < period_end:
            continue
        filing = {
            "periodEnd": period_end.isoformat(), "accession": accession, "form": form, "acceptedAsIndexed": accepted,
            "numericQuarter": Path(filename).stem.removeprefix("sub-"), "filingIndex": official_index(cik, accession),
        }
        if form in TRANSITION_FORMS and grouped[cik]:
            previous = date.fromisoformat(grouped[cik][-1]["periodEnd"])
            months = (period_end.year - previous.year) * 12 + period_end.month - previous.month
            if months in (3, 6, 9, 12):
                filing["cashDurationQuarters"] = months // 3
        grouped[cik].append(filing)
    prior = set(registration["independence"]["priorIssuerCiks"])
    action_data = read_json(EVIDENCE / "select-sector-historical-company-actions.json")
    prior_related = {event["cik"] for event in action_data["events"] if event.get("successorCik") in prior}
    entry = date.fromisoformat(decision)
    primary_horizon = registration["outcome"]["minimumElapsedYears"]
    horizons = [*registration["outcome"]["monitoringHorizonsYears"], primary_horizon]
    anniversaries = {years: entry.replace(year=entry.year + years) for years in horizons}
    profiles = []
    outcome_quarters = set()
    for cik, filings in grouped.items():
        earlier = [row for row in filings if row["form"] not in TRANSITION_FORMS and datetime.fromisoformat(row["acceptedAsIndexed"]).date() < entry]
        later = [row for row in filings if date.fromisoformat(row["periodEnd"]) > entry]
        periods = [date.fromisoformat(row["periodEnd"]) for row in later]
        windows = {}
        full_year_counts = []
        for filing in later:
            full_year_counts.append((full_year_counts[-1] if full_year_counts else 0) + int(filing["form"] not in TRANSITION_FORMS))
        for years in horizons:
            boundary = next((index for index, period in enumerate(periods) if full_year_counts[index] >= years and period >= anniversaries[years]), None)
            if boundary is None:
                windows[years] = []
                continue
            prefix = later[:boundary + 1]
            regular = all(row["form"] not in TRANSITION_FORMS or row.get("cashDurationQuarters") for row in prefix)
            for index, (left, right) in enumerate(zip(periods[:boundary], periods[1:boundary + 1]), 1):
                quarters = later[index].get("cashDurationQuarters")
                elapsed = (right - left).days
                regular = regular and (abs(elapsed - quarters * 91.3125) <= 15 if quarters else 350 <= elapsed <= 380)
            windows[years] = later[:boundary + 1] if regular else []
        window = windows[primary_horizon]
        decade = bool(window)
        eligible_lead = cik not in prior and cik not in prior_related
        covered_filings = max(windows.values(), key=len)
        if eligible_lead:
            outcome_quarters.update(row["numericQuarter"] for row in covered_filings)
        profiles.append({"cik": cik, "priorResearch": cik in prior, "relatedToPriorIssuer": cik in prior_related,
                         "entryAnnualFiling": earlier[-1] if earlier else None,
                         "entryAnnualFilings": earlier,
                         "entryAnnualFilingsInArchive": len(earlier),
                         "filingCoverageByHorizon": {str(years): bool(windows[years]) for years in horizons},
                         "matureAnnualFilingPath": decade, "yearsOfPostEntryFilings": full_year_counts[-1] if full_year_counts else 0,
                         "outcomeFilings": covered_filings})
    result = {
        "schemaVersion": 1, "role": "filing-inventory-only", "decisionAt": entry.isoformat(),
        "minimumOutcomeEnd": anniversaries[primary_horizon].isoformat(), "revision": RELEASE,
        "periodPrecision": "FSDS reports month-rounded periods; exact filing periods and shareholder claims require reconciliation before scoring.",
        "sourceSha256": {path.name: file_hash(path) for path in quarter_paths},
        "counts": {"issuers": len(profiles), "matureFilingPaths": sum(row["matureAnnualFilingPath"] for row in profiles),
                   "matureOutsidePriorResearch": sum(row["matureAnnualFilingPath"] and not row["priorResearch"] and not row["relatedToPriorIssuer"]
                                                     for row in profiles)},
        "filingCoverageOutsidePriorResearchByHorizon": {str(years): sum(row["filingCoverageByHorizon"][str(years)] and not row["priorResearch"]
                                                                       and not row["relatedToPriorIssuer"] for row in profiles)
                                                      for years in horizons},
        "outcomeNumericQuarters": sorted(outcome_quarters), "issuers": profiles,
    }
    if supplemental or midcap:
        result["sourceListingSha256"] = file_hash(covers_path)
    write_or_check(annual_map_path(supplemental, midcap), result, check)
    print(json.dumps({key: value for key, value in result.items() if key not in ("issuers", "sourceSha256")}, indent=2))


def cash_inventory(supplemental=False, midcap=False):
    inventory = read_json(annual_map_path(supplemental, midcap))
    if inventory["revision"] != RELEASE:
        raise ValueError("Filing inventory revision does not match the numeric source")
    return inventory


def cash_targets(inventory, quarter):
    targets = {}
    for row in inventory["issuers"]:
        if row["priorResearch"] or row["relatedToPriorIssuer"]:
            continue
        for filing in row["outcomeFilings"]:
            if filing["numericQuarter"] != quarter:
                continue
            accession = filing["accession"]
            if accession in targets:
                raise ValueError(f"Duplicate outcome filing in {quarter}: {accession}")
            targets[accession] = {"cik": row["cik"], **filing}
    return targets


def extract_cash_facts(connection, source, targets):
    tags = [CFO_TAG, CAPEX_TAG, "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
            "PaymentsForCapitalImprovements", "PaymentsToAcquireProductiveAssets"]
    numbers = connection.execute(
        """
        select adsh, ddate, tag, version, value
        from read_parquet(?)
        where adsh in (select unnest(?)) and tag in (select unnest(?))
          and qtrs = '4' and uom = 'USD'
          and coalesce(segments, '') = '' and coalesce(coreg, '') = ''
        order by adsh, ddate, tag, version, value
        """,
        [str(source), sorted(targets), tags],
    ).fetchall()
    points = {adsh: [] for adsh in targets}
    for adsh, period, tag, version, value in numbers:
        if period != targets[adsh]["periodEnd"].replace("-", ""):
            continue
        points[adsh].append({"tag": tag, "taxonomy": version, "valueUSD": value})
    return [{**target, "cashFacts": points[adsh]} for adsh, target in sorted(targets.items())]


def archive_cash_quarter(cache, quarter, check):
    if not re.fullmatch(r"20\d{2}q[1-4]", quarter):
        raise ValueError("Supply a quarter like 2015q4")
    targets = cash_targets(cash_inventory(), quarter)
    if not targets:
        raise ValueError(f"No outcome filings in {quarter}")
    source = cache / f"num-{quarter}.parquet"
    with duckdb.connect() as connection:
        rows = extract_cash_facts(connection, source, targets)
    result = {
        "schemaVersion": 1, "role": "reported-cash-facts-awaiting-reconciliation", "quarter": quarter,
        "revision": RELEASE, "numericSourceSha256": file_hash(source), "rows": rows,
    }
    write_or_check(EVIDENCE / f"select-sector-fsds-cash-{quarter}.json", result, check)
    counts = {"filings": len(rows), "withCashFacts": sum(bool(row["cashFacts"]) for row in rows),
              "withHeadlineCfoAndCapex": sum({CFO_TAG, CAPEX_TAG}.issubset({item["tag"] for item in row["cashFacts"]}) for row in rows)}
    print(json.dumps({"quarter": quarter, **counts}, indent=2))


def numeric_fact_values(rows, tag):
    values = {Decimal(row["valueUSD"]) for row in rows if row["tag"] == tag and row["valueUSD"]}
    return {value for value in values if value.is_finite()}


def cash_filing_status(rows):
    cfo = numeric_fact_values(rows, CFO_TAG)
    capex = numeric_fact_values(rows, CAPEX_TAG)
    if len(cfo) > 1 or len(capex) > 1:
        return "conflicting-headline-facts"
    if not cfo or not capex or next(iter(capex)) < 0:
        return "headline-cash-or-capex-unresolved"
    if numeric_fact_values(rows, "PaymentsForCapitalImprovements") or numeric_fact_values(rows, "PaymentsToAcquireProductiveAssets"):
        return "additional-investment-facts-need-review"
    return "headline-pair-found"


def archive_cash_inventory(cache, check):
    inventory = cash_inventory()
    grouped = {row["cik"]: [] for row in inventory["issuers"]
               if not row["priorResearch"] and not row["relatedToPriorIssuer"] and row["outcomeFilings"]}
    sources = {}
    missing = []
    with duckdb.connect() as connection:
        for quarter in inventory["outcomeNumericQuarters"]:
            if not re.fullmatch(r"20\d{2}q[1-4]", quarter):
                raise ValueError(f"Unexpected quarter in filing inventory: {quarter}")
            source = cache / f"num-{quarter}.parquet"
            targets = cash_targets(inventory, quarter)
            if source.is_file():
                sources[quarter] = file_hash(source)
                rows = extract_cash_facts(connection, source, targets)
            else:
                missing.append(quarter)
                rows = [{**filing, "cashFacts": []} for filing in targets.values()]
            for row in rows:
                status = "source-quarter-missing" if quarter in missing else cash_filing_status(row["cashFacts"])
                grouped[row["cik"]].append({**row, "status": status})
    profiles = {row["cik"]: row for row in inventory["issuers"]}
    issuers = [{"cik": cik, "matureFilingPath": profiles[cik]["matureAnnualFilingPath"],
                "filingCoverageByHorizon": profiles[cik]["filingCoverageByHorizon"],
                "filings": sorted(rows, key=lambda row: row["periodEnd"])} for cik, rows in sorted(grouped.items())]
    counts = {}
    headline_statuses = {"headline-pair-found", "additional-investment-facts-need-review"}
    for issuer in issuers:
        for row in issuer["filings"]:
            counts[row["status"]] = counts.get(row["status"], 0) + 1
    result = {
        "schemaVersion": 1, "role": "reported-cash-facts-awaiting-reconciliation",
        "revision": RELEASE, "decisionAt": inventory["decisionAt"],
        "filingInventorySha256": file_hash(EVIDENCE / "select-sector-fsds-annual-map-2015.json"),
        "numericSourceSha256": sources, "missingNumericQuarters": missing,
        "counts": {"issuers": len(issuers), "filings": sum(counts.values()), "byStatus": counts,
                   "maturePathsWithEveryHeadlinePair": sum(issuer["matureFilingPath"] and all(row["status"] in headline_statuses for row in issuer["filings"])
                                                          for issuer in issuers)},
        "scoredIssuers": 0, "issuers": issuers,
    }
    write_or_check(EVIDENCE / "select-sector-fsds-cash-inventory-2015.json", result, check)
    print(json.dumps({key: value for key, value in result.items() if key not in ("issuers", "numericSourceSha256")}, indent=2))


def cash_label(row):
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", (row["label"] or "").lower()).split())


def cash_statement_sections(rows, cfo_evidence):
    investing, financing, financing_totals = [], [], []
    for report in sorted({row["report"] for row in cfo_evidence}):
        statement = [row for row in rows if row["report"] == report and row["valueUSD"] is not None]
        cfo_tags = {row["tag"] for row in cfo_evidence if row["report"] == report}
        cfo_lines = {row["line"] for row in statement if row["tag"] in cfo_tags}
        totals = {section: {row["line"] for row in statement if row["taxonomy"].startswith("us-gaap/") and row["tag"] in {
            f"NetCashProvidedByUsedIn{section}Activities", f"NetCashProvidedByUsedIn{section}ActivitiesContinuingOperations",
        }} for section in ("Investing", "Financing")}
        if len(cfo_lines) != 1 or len(totals["Investing"]) != 1:
            continue
        start, boundary = next(iter(cfo_lines)), next(iter(totals["Investing"]))
        if start < boundary:
            investing.extend(row for row in statement if start < row["line"] < boundary)
            if len(totals["Financing"]) == 1:
                end = next(iter(totals["Financing"]))
                if boundary < end:
                    financing.extend(row for row in statement if boundary < row["line"] < end)
                    financing_totals.extend(row for row in statement if row["line"] == end)
    return investing, financing, financing_totals


def financing_cash_facts(rows):
    financing = {}
    for row in rows:
        label = cash_label(row)
        if (row["tag"] == "PaymentsRelatedToTaxWithholdingForShareBasedCompensation"
            and row["taxonomy"].startswith("us-gaap/") and not re.search(r"repurchase|accrual|proceeds|net of", label)):
            kind = "awardTaxWithholding"
        elif row["tag"] == "PaymentForContingentConsiderationLiabilityFinancingActivities" and row["taxonomy"].startswith("us-gaap/"):
            kind = "deferredAcquisitionCash"
        elif label in {"contingent consideration paid", "payment of contingent consideration", "payments of contingent consideration",
                       "payment for contingent consideration", "payments for contingent consideration",
                       "cash paid for contingent consideration", "contingent consideration payments",
                       "contingent consideration and deferred payments paid", "payment of contingent consideration related to acquisitions"}:
            kind = "deferredAcquisitionCash"
        else:
            continue
        financing.setdefault(kind, []).append({key: value for key, value in row.items() if key != "negating"})
    return financing


def statement_debt_cash(rows, totals):
    debt_tags = {
        "ProceedsFromDebtNetOfIssuanceCosts", "ProceedsFromIssuanceOfDebt", "ProceedsFromIssuanceOfLongTermDebt",
        "ProceedsFromIssuanceOfOtherLongTermDebt", "ProceedsFromIssuanceOfSeniorLongTermDebt", "ProceedsFromShortTermDebt",
        "ProceedsFromOtherDebt", "ProceedsFromLinesOfCredit", "ProceedsFromLongTermLinesOfCredit", "ProceedsFromLineOfCredit",
        "ProceedsFromCommercialPaper", "RepaymentsOfDebt", "RepaymentsOfLongTermDebt", "RepaymentsOfOtherLongTermDebt",
        "RepaymentsOfSeniorDebt", "RepaymentsOfShortTermDebt", "RepaymentsOfOtherDebt", "RepaymentsOfLinesOfCredit",
        "RepaymentsOfLongTermLinesOfCredit", "RepaymentsOfLineOfCredit", "RepaymentsOfCommercialPaper",
        "ProceedsFromRepaymentsOfCommercialPaper", "ProceedsFromRepaymentsOfShortTermDebt", "ProceedsFromRepaymentsOfDebt",
        "ProceedsFromRepaymentsOfShortTermDebtMaturingInThreeMonthsOrLess", "ProceedsFromShortTermDebtMaturingInMoreThanThreeMonths",
        "RepaymentsOfShortTermDebtMaturingInMoreThanThreeMonths",
    }
    non_debt_tags = {"PaymentsForRepurchaseOfCommonStock", "PaymentsOfDividends", "PaymentsOfDividendsCommonStock",
                     "PaymentsOfDividendsPreferredStock", "PaymentsOfDividendsMinorityInterest", "PaymentsForDebtIssuanceCosts",
                     "PaymentsRelatedToTaxWithholdingForShareBasedCompensation", "PaymentForContingentConsiderationLiabilityFinancingActivities",
                     "FinanceLeasePrincipalPayments", "RepaymentsOfLongTermCapitalLeaseObligations", "ProceedsFromIssuanceOfCommonStock",
                     "ProceedsFromStockOptionsExercised", "ProceedsFromIssuanceOfSharesUnderIncentiveAndShareBasedCompensationPlansIncludingStockOptions"}

    def displayed_amount(row):
        value = Decimal(row["valueUSD"])
        return -value if row["negating"] == "1" else value

    evidence = []
    for total in totals:
        statement = [row for row in rows if row["report"] == total["report"]]
        if len({row["line"] for row in statement}) != len(statement) or any(
            row["negating"] not in {"0", "1"} or not row["valueUSD"].strip() for row in [*statement, total]
        ):
            continue
        selected = [row for row in statement if row["taxonomy"].startswith("us-gaap/") and (
            row["tag"] in debt_tags or (
                row["tag"] == "RepaymentsOfLongTermDebtAndCapitalSecurities"
                and cash_label(row) == "payments of credit facilities and notes payable"
            ))]
        if not selected:
            continue
        try:
            amounts = {row["line"]: displayed_amount(row) for row in [*statement, total]}
        except InvalidOperation:
            continue
        subtotal = amounts[total["line"]]
        if any(not value.is_finite() for value in amounts.values()) or sum(amounts[row["line"]] for row in statement) != subtotal:
            continue
        other = [row for row in statement if row not in selected and not (
            row["tag"] in non_debt_tags and row["taxonomy"].startswith("us-gaap/"))]
        pending_debt = [row for row in other if amounts[row["line"]] != 0 and re.search(
            r"\b(?:loan|loans|debt|borrowing|borrowings|notes payable|credit facilit\w+|commercial paper|debentures|financing arrangements)\b",
            cash_label(row))]
        evidence.append({"report": total["report"], "financingSubtotalUSD": str(subtotal),
                         "identifiedNetBorrowingUSD": str(sum(amounts[row["line"]] for row in selected)),
                         "unclassifiedGrossCashUSD": str(sum(abs(amounts[row["line"]]) for row in other)),
                         **({"pendingDebtLines": pending_debt} if pending_debt else {}),
                         "borrowingLines": [{**row, "displayedUSD": str(amounts[row["line"]])} for row in selected]})
    return evidence


def verified_investing_capex(investing, statement_rows):
    property_assets = r"(?:property(?: plant)?(?: and)? equipment(?: and software)?|premises and equipment|fixed assets)"
    full_property_payment = re.compile(
        rf"(?:(?:cash paid for|outlays for|purchases? of|acquisition of|additions (?:to|of)|capital expenditures for) {property_assets}"
        r"|capital additions(?: including (?:capitalized )?software)?)"
    )
    possible_other_capital = re.compile(
        r"\b(?:capital expenditures?|capital additions|capitalized software|(?:revenue earning|rental) equipment)\b"
    )
    subtotal_tags = {"NetCashProvidedByUsedInInvestingActivities", "NetCashProvidedByUsedInInvestingActivitiesContinuingOperations"}
    evidence = []
    for report in sorted({row["report"] for row in investing}):
        lines = [row for row in investing if row["report"] == report]
        totals = [row for row in statement_rows if row["report"] == report and row["tag"] in subtotal_tags
                  and row["taxonomy"].startswith("us-gaap/")]
        if len(totals) != 1 or len({row["line"] for row in lines}) != len(lines):
            continue
        if any(row["negating"] not in {"0", "1"} or not row["valueUSD"].strip() for row in [*lines, *totals]):
            continue
        signed = {row["line"]: Decimal(row["valueUSD"]) * (-1 if row["negating"] == "1" else 1)
                  for row in [*lines, *totals]}
        if any(not value.is_finite() for value in signed.values()) or sum(signed[row["line"]] for row in lines) != signed[totals[0]["line"]]:
            continue
        outflows = [row for row in lines if signed[row["line"]] < 0]
        candidates = [row for row in outflows if row["taxonomy"].startswith("us-gaap/") and row["tag"] in {CAPEX_TAG, CAPEX_ALT_TAG}
                      and full_property_payment.fullmatch(cash_label(row)) and Decimal(row["valueUSD"]) > 0]
        if len(candidates) != 1:
            continue
        separate_capital = [row for row in outflows if row != candidates[0] and (
            row["tag"].startswith(("PaymentsToAcquireProperty", "PaymentsToAcquireProductiveAssets", "PaymentsToAcquireOtherProperty",
                                   "PaymentsToAcquireOilAndGas", "PaymentsToAcquireIntangible", "PaymentsForCapitalImprovements"))
            or possible_other_capital.search(cash_label(row))
        )]
        if not separate_capital:
            evidence.append({key: value for key, value in candidates[0].items() if key not in {"line", "negating"}})
    return evidence


def scoped_cash_facts(rows, statement_rows, *, upstream_outflows=False, verify_investing_aliases=False):
    label = cash_label

    def candidates(tags, label_matches):
        return [row for row in rows if row["tag"] in tags and row["taxonomy"].startswith("us-gaap/")
                and row["valueUSD"] is not None and label_matches(label(row))]

    def single(rows):
        if any(not row["valueUSD"].strip() for row in rows):
            return None
        values = {Decimal(row["valueUSD"]) for row in rows}
        if len(values) != 1 or any(not value.is_finite() for value in values):
            return None
        return next(iter(values))

    cash_label_words = {"total", "net", "cash", "flows", "flow", "provided", "used", "generated", "consumed",
                        "by", "from", "in", "for", "and", "or", "operating", "activities"}

    def general_cfo_label(value):
        return value.startswith(("net cash ", "total cash ", "cash ")) and value.endswith(" operating activities") and set(value.split()) <= cash_label_words

    def continuing_cfo_label(value):
        return general_cfo_label(value.removesuffix(" from continuing operations").removesuffix(" continuing operations")
                                 .replace(" continuing operating activities", " operating activities"))

    current_discontinued_cash = [row for row in rows if row["valueUSD"] and Decimal(row["valueUSD"]) != 0
                                 and ("discontinued" in label(row) or "DiscontinuedOperations" in row["tag"])
                                 and ("cash" in label(row) or "Cash" in row["tag"])]
    cfo_rows = candidates({CFO_TAG}, general_cfo_label)
    reported_consolidated_cfo = bool(cfo_rows)
    if not reported_consolidated_cfo:
        cfo_rows = candidates({CFO_CONTINUING_TAG, CFO_TAG}, continuing_cfo_label)
    investing_lines, financing, financing_totals = cash_statement_sections(statement_rows, cfo_rows)
    investing = [{key: value for key, value in row.items() if key not in {"line", "negating"}} for row in investing_lines]
    cfo_reports = {row["report"] for row in cfo_rows}
    capex_labels = {"capital expenditures", "capital expenditure", "capital spending",
                    "purchases of property plant and equipment", "purchase of property plant and equipment",
                    "additions to property plant and equipment", "purchases of property and equipment",
                    "additions to property and equipment", "property and equipment additions",
                    "additions to property plant and equipment and other", "purchases of premises and equipment",
                    "purchase of property and equipment", "acquisition of property and equipment",
                    "additions to properties and equipment", "expenditures for property plant and equipment",
                    "capital expenditures including rig construction", "acquisition of property equipment and leasehold improvements",
                    "property and equipment purchases", "capital expenditures net of construction payables and retention",
                    "purchase of land buildings equipment and software"}
    capex_rows = [row for row in candidates({CAPEX_TAG, CAPEX_ALT_TAG}, lambda value: value in capex_labels)
                  if row["report"] in cfo_reports]
    capex_rows += [row for row in candidates({CAPEX_TAG}, lambda value: value == "additions to property and investments")
                   if row["report"] in cfo_reports]
    if not capex_rows:
        extra_labels = {"capital expenditures", "purchases of capital assets", "capital expenditures for property plant and equipment",
                        "additions to property equipment and software", "property additions and construction expenditures",
                        "capital expenditures excludes assets placed under capital lease", "additions to plant and equipment"}
        capex_rows = [row for row in candidates({CAPEX_TAG, CAPEX_ALT_TAG, "PaymentsToAcquireOtherPropertyPlantAndEquipment"},
                                               lambda value: value in extra_labels) if row in investing]
        if reported_consolidated_cfo and not capex_rows:
            capex_rows = [row for row in investing if row["tag"].lower() == "paymentstoacquirepropertyplantandequipmentincludingdiscontinuedoperations"
                          and label(row) == "additions to plant and equipment"]
    broad_capital = candidates({CAPEX_TAG, CAPEX_ALT_TAG}, lambda value: value in {
        "capital expenditures and investments", "capital investments", "capital expenditures including acquisitions",
    })
    if upstream_outflows:
        broad_capital += [row for row in investing if row["tag"] == "PaymentToAcquireProductiveAssetsAndInvestments"
                          and label(row) == "capital expenditures and investments"]
    oil_rows = candidates({"PaymentsToAcquireOilAndGasPropertyAndEquipment"}, lambda value: value in {
        "additions to oil and gas properties", "additions to natural gas and oil properties",
    } or upstream_outflows and value in {"additions to natural gas properties", "additions to natural gas ngls and oil properties"})
    other_ppe_rows = candidates({CAPEX_TAG, "PaymentsToAcquireOtherPropertyPlantAndEquipment"}, lambda value: value in {
        "additions to other property plant and equipment", "additions to field service assets",
    })
    if upstream_outflows:
        other_ppe_rows += [row for row in investing if row["tag"] == "PaymentsToAcquireFieldServiceAssets"
                           and label(row) in {"additions to field service assets", "additions to field service assets and other"}]
    cfo = single(cfo_rows)
    capex = single(capex_rows)
    capex_basis = "reported-line" if capex is not None else None
    construction_allowance = []
    utility_ppe = [row for row in investing if row["tag"] in {CAPEX_TAG, CAPEX_ALT_TAG, "PaymentsToAcquireOtherPropertyPlantAndEquipment"}
                   and row["taxonomy"].startswith("us-gaap/") and label(row) in {"utility capital construction expenditures", "capital construction expenditures"}]
    if not capex_rows and cfo is not None:
        net_property_rows = [row for row in rows if row["report"] in cfo_reports and row["valueUSD"] is not None
                             and label(row) in {"property and equipment purchases net", "purchases of property and equipment net",
                                                "additions of property and equipment net", "net purchases of premises and equipment"}
                             and ((row["tag"] in {CAPEX_TAG, CAPEX_ALT_TAG} and row["taxonomy"].startswith("us-gaap/"))
                                  or row["tag"] == "PaymentsForProceedsFromPropertyPlantAndEquipment")]
        net_property = single(net_property_rows)
        if net_property is not None:
            capex, capex_rows = net_property, net_property_rows
            capex_basis = "reported-net-property-purchases"
    if not capex_rows and cfo is not None:
        # Combine complementary components only within one presentation of the cash-flow statement.
        property_tags = {CAPEX_TAG, "PaymentsToAcquireOtherPropertyPlantAndEquipment"}
        tools = [row for row in candidates(property_tags, lambda value: value == "purchases of tools dies and molds") if row in investing]
        remaining_ppe = [row for row in candidates(property_tags, lambda value: value == "purchases of other property plant and equipment") if row in investing]
        pairs = []
        for first_rows, second_rows in ((oil_rows, other_ppe_rows), (tools, remaining_ppe)):
            for report in sorted(cfo_reports):
                left = [row for row in first_rows if row["report"] == report]
                right = [row for row in second_rows if row["report"] == report]
                first, second = single(left), single(right)
                if first is not None and second is not None and min(first, second) >= 0:
                    pairs.append((first, second, left + right))
        if pairs and len({(first, second) for first, second, _ in pairs}) == 1:
            first, second, _ = pairs[0]
            capex = first + second
            capex_rows = [row for _, _, pair in pairs for row in pair]
            capex_basis = "complementary-reported-lines"
    if upstream_outflows and not capex_rows and cfo is not None and not any(row in investing for row in other_ppe_rows):
        reported_oil = [row for row in oil_rows if row in investing]
        oil_spend = single(reported_oil)
        if oil_spend is not None and oil_spend >= 0:
            capex, capex_rows = oil_spend, reported_oil
            capex_basis = "reported-oil-and-gas-development"
    if not capex_rows and cfo is not None and utility_ppe:
        allowance_tag = "AllowanceForFundsUsedDuringConstructionInvestingActivities"
        cfo_allowance_tag = "PublicUtilitiesAllowanceForFundsUsedDuringConstructionCapitalizedCostOfEquity"
        for report in sorted({row["report"] for row in utility_ppe}):
            spending = [row for row in utility_ppe if row["report"] == report]
            allowance = [row for row in investing if row["report"] == report and row["tag"] == allowance_tag
                         and label(row) == "allowance for equity funds used during construction"]
            reversed_income = [row for row in candidates({cfo_allowance_tag}, lambda _: True) if row["report"] == report]
            gross, offset = single(spending), single(allowance)
            if gross is not None and offset is not None and 0 <= offset <= gross and offset == single(reversed_income):
                capex_rows.extend(spending)
                construction_allowance.extend(allowance)
        gross, offset = single(capex_rows), single(construction_allowance)
        if gross is not None and offset is not None:
            capex, capex_basis = gross - offset, "reported-construction-less-noncash-equity-allowance"
    if verify_investing_aliases and not capex_rows and cfo is not None:
        verified = verified_investing_capex(investing_lines, statement_rows)
        amount = single(verified)
        if amount is not None:
            capex, capex_rows = amount, verified
            capex_basis = "verified-investing-cash-outflow"
    represented = {(row["tag"], row["valueUSD"]) for row in capex_rows}
    unpaid_capex = candidates({"CapitalExpendituresIncurredButNotYetPaid"}, lambda _: True)
    additional = [row for row in rows if row["valueUSD"] and Decimal(row["valueUSD"]) != 0
                  and (row["tag"], row["valueUSD"]) not in represented and row not in broad_capital and row not in unpaid_capex
                  and (row["tag"] == "PaymentsForCapitalImprovements" or row in oil_rows or row in other_ppe_rows
                       or row in utility_ppe or re.search(r"turnaround|catalyst|capital expenditures|acreage purchases|acquisitions of oil and (?:natural )?gas properties", label(row)))]
    if capex is not None:
        additional.extend(row for row in broad_capital if Decimal(row["valueUSD"]) != capex)
    acreage = [row for row in additional if upstream_outflows and row in investing and label(row) == "acreage purchases"
               and row["tag"] in {"PaymentsToAcquireOilAndGasProperty", "PaymentsToAcquireAcreageProperty"}
               and any(oil["report"] == row["report"] for oil in oil_rows if oil in capex_rows)]
    acreage_amount = single(acreage)
    resolved_acreage = (acreage_amount is not None and acreage_amount > 0 and
                        len({row["report"] for row in acreage}) == len(acreage))
    investment_working_capital = [row for row in rows if row["valueUSD"] and label(row) in {
        "changes in components of working capital associated with investing activities",
        "changes in components of working capital associated with investing and financing activities",
        "working capital changes associated with investing activities",
    }]
    discontinued_investing_or_unspecified = any(
        "investing" in label(row) or "InvestingActivities" in row["tag"]
        or row["tag"] == "NetCashProvidedByUsedInDiscontinuedOperations"
        for row in current_discontinued_cash
    )
    if discontinued_investing_or_unspecified or (current_discontinued_cash and not reported_consolidated_cfo):
        status = "discontinued-scope-review"
    elif broad_capital and not capex_rows and capex is None:
        status = "capital-investment-scope-review"
    elif cfo is None or capex is None or capex < 0:
        status = "cash-flow-line-unresolved"
    elif any(row not in acreage or not resolved_acreage for row in additional):
        status = "additional-investment-review"
    else:
        status = "matched-reported-cash-lines"
    financing_cash = financing_cash_facts(financing)
    debt_cash = statement_debt_cash(financing, financing_totals)
    return {"status": status, "cfoEvidence": cfo_rows, "capexEvidence": capex_rows,
            "capexBasis": capex_basis, "aggregateCapitalEvidence": broad_capital,
            **({"unpaidCapitalEvidence": unpaid_capex} if unpaid_capex else {}),
            **({"noncashEquityConstructionAllowanceEvidence": construction_allowance} if construction_allowance else {}),
            "investmentWorkingCapitalEvidence": investment_working_capital,
            "additionalInvestmentEvidence": additional, "currentDiscontinuedCashEvidence": current_discontinued_cash,
            **({"separateAcreageCashUSD": str(acreage_amount)} if resolved_acreage else {}),
            "cfoUSD": str(cfo) if cfo is not None else None,
            "capexUSD": str(capex) if capex is not None and capex >= 0 else None,
            **({"financingCashEvidence": financing_cash} if financing_cash else {}),
            **({"debtCashEvidence": debt_cash} if debt_cash else {})}


def extract_statement_cash_scopes(connection, numeric, presentation, targets, *, upstream_outflows=False, verify_investing_aliases=False):
    scopes = []
    by_duration = {}
    for adsh, target in targets.items():
        by_duration.setdefault(target.get("cashDurationQuarters", 4), []).append(adsh)
    lines = []
    for duration, accessions in by_duration.items():
        lines.extend(connection.execute(
            """
            select distinct p.adsh, p.report, try_cast(p.line as integer) as line, p.tag, p.version, p.plabel, n.ddate, n.value, p.negating
            from read_parquet(?) p
            left join read_parquet(?) n on p.adsh = n.adsh and p.tag = n.tag and p.version = n.version
               and n.qtrs = ? and n.uom = 'USD'
               and coalesce(n.segments, '') = '' and coalesce(n.coreg, '') = ''
            where p.stmt = 'CF' and p.adsh in (select unnest(?)) and coalesce(p.inpth, '0') = '0'
            order by p.adsh, p.report, p.tag, p.version, p.plabel, n.ddate, n.value, line, p.negating
            """,
            [str(presentation), str(numeric), str(duration), sorted(accessions)],
        ).fetchall())
    by_accession = {adsh: [] for adsh in targets}
    current_statement_rows = {adsh: [] for adsh in targets}
    for adsh, report, line, tag, taxonomy, label, period, value, negating in lines:
        if period != targets[adsh]["periodEnd"].replace("-", ""):
            # Preserve scope markers even if no numeric value is tagged for the target year.
            if value is not None and "discontinued" not in (label or "").lower() and "DiscontinuedOperations" not in tag:
                continue
            value = None
        fact = {"report": report, "tag": tag, "taxonomy": taxonomy, "label": label, "valueUSD": value}
        if fact not in by_accession[adsh]:
            by_accession[adsh].append(fact)
        if line is not None and value is not None:
            current_statement_rows[adsh].append({**fact, "line": line, "negating": negating})
    for adsh, target in targets.items():
        scope = scoped_cash_facts(by_accession[adsh], current_statement_rows[adsh], upstream_outflows=upstream_outflows,
                                  verify_investing_aliases=verify_investing_aliases)
        scopes.append({**target, **scope})
    return scopes


def russell_outcome_scope(cache, lock_path, check, *, verify_investing_aliases=False):
    lock = read_json(lock_path)
    if lock["role"] != "locked-research-inputs-before-russell-financial-outcomes":
        raise ValueError("Expected a locked Russell research cohort")
    for name, expected in lock["inputSha256"].items():
        if file_hash(Path(name)) != expected:
            raise ValueError(f"Russell research input differs from its pre-outcome lock: {name}")
    calendar_path = lock_path.with_name("russell-outcome-filing-availability.json")
    if lock["inputSha256"].get(calendar_path.as_posix()) != file_hash(calendar_path):
        raise ValueError("The annual calendar differs from its pre-outcome lock")
    calendar = read_json(calendar_path)
    if (calendar["decisionAt"] != lock["decisionAt"] or calendar["metadataThrough"] != lock["outcomeEvidenceCutoff"]
            or sorted(row["cik"] for row in calendar["rows"]) != lock["issuers"]):
        raise ValueError("Annual calendars must cover the entire locked cohort")
    entry = date.fromisoformat(lock["decisionAt"])
    horizon = entry.replace(year=entry.year + 10)
    quarters = defaultdict(dict)
    statuses = {}
    for issuer in calendar["rows"]:
        cik = issuer["cik"]
        statuses[cik] = issuer["status"]
        if issuer["status"] == "common-claim-ended-before-entry":
            continue
        for index, filing in enumerate(issuer["filings"]):
            accession = filing["accession"]
            filed = date.fromisoformat(filing["filed"])
            quarter = f"{filed.year}q{(filed.month - 1) // 3 + 1}"
            if accession in quarters[quarter] or not lock["decisionAt"] < filing["periodEnd"] <= filing["filed"] <= lock["outcomeEvidenceCutoff"]:
                raise ValueError("Duplicate or misdated original annual filing")
            quarters[quarter][accession] = {"cik": cik, **filing}
            if index >= 9 and date.fromisoformat(filing["periodEnd"]) >= horizon:
                break

    grouped = defaultdict(list)
    hashes = {}
    with duckdb.connect() as connection:
        for quarter, candidates in sorted(quarters.items()):
            paths = {kind: cache / f"{kind}-{quarter}.parquet" for kind in ("sub", "num", "pre")}
            if not all(path.is_file() for path in paths.values()):
                for target in candidates.values():
                    grouped[target["cik"]].append({**target, "status": "statement-source-missing"})
                continue
            hashes.update({path.name: file_hash(path) for path in paths.values()})
            submissions = defaultdict(set)
            for accession, cik, form, filed, period in connection.execute(
                """
                select distinct adsh, try_cast(cik as bigint), form, filed, period
                from read_parquet(?) where adsh in (select unnest(?))
                """, [str(paths["sub"]), sorted(candidates)],
            ).fetchall():
                submissions[accession].add((cik, form, filed, period))
            targets = {}
            for accession, filing in candidates.items():
                matches = submissions[accession]
                if filing["form"] in TRANSITION_FORMS or len(matches) != 1:
                    grouped[filing["cik"]].append({**filing, "status": "transition-or-submission-review"})
                    continue
                cik, form, filed, period = next(iter(matches))
                if ((cik, form, filed) != (filing["cik"], filing["form"], filing["filed"].replace("-", ""))
                        or not re.fullmatch(r"[0-9]{8}", period or "")):
                    grouped[filing["cik"]].append({**filing, "status": "submission-identity-unverified"})
                    continue
                rounded_end = datetime.strptime(period, "%Y%m%d").date()
                if abs((rounded_end - date.fromisoformat(filing["periodEnd"])).days) > 15:
                    grouped[filing["cik"]].append({**filing, "status": "submission-period-unverified"})
                    continue
                targets[accession] = {**filing, "exactPeriodEnd": filing["periodEnd"], "periodEnd": rounded_end.isoformat()}
            for scoped in extract_statement_cash_scopes(connection, paths["num"], paths["pre"], targets,
                                                         verify_investing_aliases=verify_investing_aliases):
                rounded_end = scoped["periodEnd"]
                scoped["periodEnd"] = scoped.pop("exactPeriodEnd")
                grouped[scoped["cik"]].append({**scoped, "fsdsPeriodEnd": rounded_end, "numericQuarter": quarter})
    issuers = [{"cik": cik, "calendarStatus": statuses[cik], "filings": sorted(grouped[cik], key=lambda row: row["periodEnd"])}
               for cik in lock["issuers"]]
    statement_counts = dict(sorted(Counter(row["status"] for issuer in issuers for row in issuer["filings"]).items()))
    report = {"role": "russell-consolidated-statement-scope-before-owner-attribution",
              "decisionAt": lock["decisionAt"], "metadataThrough": lock["outcomeEvidenceCutoff"], "scoredIssuers": 0,
              "lockSha256": file_hash(lock_path), "sourceSha256": hashes,
              "counts": {"issuers": len(issuers), "statementStatus": statement_counts}, "issuers": issuers}
    name = "russell-outcome-cash-scope-verified-aliases.json" if verify_investing_aliases else "russell-outcome-cash-scope.json"
    write_or_check(lock_path.with_name(name), report, check)
    print(json.dumps(report["counts"], indent=2))


def archive_cash_scope(cache, check, supplemental=False, midcap=False, *, upstream_outflows=False):
    inventory = cash_inventory(supplemental, midcap)
    sources = {}
    missing = []
    results_by_cik = {}
    with duckdb.connect() as connection:
        for quarter in inventory["outcomeNumericQuarters"]:
            if not re.fullmatch(r"20\d{2}q[1-4]", quarter):
                raise ValueError(f"Unexpected quarter: {quarter}")
            numeric = cache / f"num-{quarter}.parquet"
            presentation = cache / f"pre-{quarter}.parquet"
            targets = cash_targets(inventory, quarter)
            if not numeric.is_file() or not presentation.is_file():
                missing.append(quarter)
                for target in targets.values():
                    results_by_cik.setdefault(target["cik"], []).append({**target, "status": "statement-source-missing"})
                continue
            sources[quarter] = {"numSha256": file_hash(numeric), "preSha256": file_hash(presentation)}
            for scoped in extract_statement_cash_scopes(connection, numeric, presentation, targets, upstream_outflows=upstream_outflows):
                results_by_cik.setdefault(scoped["cik"], []).append(scoped)
    profiles = {row["cik"]: row for row in inventory["issuers"]}
    issuers = [{"cik": cik, "matureFilingPath": profiles[cik]["matureAnnualFilingPath"],
                "filings": sorted(rows, key=lambda row: row["periodEnd"])} for cik, rows in sorted(results_by_cik.items())]
    counts = {}
    for issuer in issuers:
        for row in issuer["filings"]:
            counts[row["status"]] = counts.get(row["status"], 0) + 1
    cross_checks = []
    by_accession = {row["accession"]: row for issuer in issuers for row in issuer["filings"]}
    if not supplemental and not midcap and "2016q1" in sources:
        reference = {
            "0000045012-16-000272": (2_906_000_000, 2_184_000_000, "matched-reported-cash-lines",
                                    "https://www.sec.gov/Archives/edgar/data/45012/000004501216000272/hal_12312015-10k.htm"),
            "0000794323-16-000025": (1_855_000_000, 1_229_000_000, "matched-reported-cash-lines",
                                    "https://www.sec.gov/Archives/edgar/data/794323/000079432316000025/lvlt-123115_10k.htm"),
            "0001564590-16-012009": (8_805_000_000, 2_410_000_000, "discontinued-scope-review",
                                    "https://www.sec.gov/Archives/edgar/data/87347/000156459016012009/slb-10k_20151231.htm"),
            "0000079879-16-000065": (1_837_000_000, 476_000_000, "matched-reported-cash-lines",
                                    "https://www.sec.gov/Archives/edgar/data/79879/000007987916000065/ppg-20151231x10k.htm"),
            "0000821189-16-000054": (3_595_165_000, 5_013_163_000, "matched-reported-cash-lines",
                                    "https://www.sec.gov/Archives/edgar/data/821189/000082118916000054/a2015123110-k.htm"),
            "0001564590-16-013402": (683_700_000, 1_035_085_000, "matched-reported-cash-lines" if upstream_outflows else "additional-investment-review",
                                    "https://www.sec.gov/Archives/edgar/data/315852/000156459016013402/rrc-10k_20151231.htm"),
            "0000068505-16-000017": (1_005_000_000, 175_000_000, "matched-reported-cash-lines",
                                    "https://www.sec.gov/Archives/edgar/data/68505/000006850516000017/R7.htm"),
            "0001193125-16-472901": (7_572_000_000, None, "capital-investment-scope-review",
                                    "https://www.sec.gov/Archives/edgar/data/1163165/000119312516472901/d145414d10k.htm"),
        }
        for accession, (cfo, capex, status, source) in reference.items():
            row = by_accession[accession]
            amounts = tuple(Decimal(row[key]) if row[key] is not None else None for key in ("cfoUSD", "capexUSD"))
            if (*amounts, row["status"]) != (cfo, capex, status):
                raise ValueError(f"Statement figures or scope disagree with the verified original: {accession}")
            cross_checks.append({"accession": accession, "cfoUSD": cfo, "capexUSD": capex, "status": status, "source": source})
        aggregate = by_accession["0001193125-16-472901"]["aggregateCapitalEvidence"]
        if {Decimal(row["valueUSD"]) for row in aggregate} != {10_050_000_000}:
            raise ValueError("Aggregate capital and investments differ from the verified original")
        next(row for row in cross_checks if row["accession"] == "0001193125-16-472901")["aggregateCapitalUSD"] = 10_050_000_000
        eog_cash = by_accession["0000821189-16-000054"]["investmentWorkingCapitalEvidence"]
        if {Decimal(row["valueUSD"]) for row in eog_cash} != {499_767_000, -499_900_000}:
            raise ValueError("Investing working capital differs from the verified original")
    for accession, quarter, cfo, capex, unpaid, source in [
        ("0000950170-24-075605", "2024q2", 18_673_000_000, 6_866_000_000, 1_637_000_000,
         "https://www.sec.gov/Archives/edgar/data/1341439/000095017024075605/orcl-20240531.htm"),
        ("0000950170-25-087926", "2025q2", 20_821_000_000, 21_215_000_000, 2_970_000_000,
         "https://www.sec.gov/Archives/edgar/data/1341439/000095017025087926/orcl-20250531.htm"),
    ]:
        if supplemental or midcap or quarter not in sources:
            continue
        row = by_accession[accession]
        status = "matched-reported-cash-lines"
        amounts = tuple(Decimal(row[key]) if row[key] is not None else None for key in ("cfoUSD", "capexUSD"))
        unpaid_values = {Decimal(fact["valueUSD"]) for fact in row.get("unpaidCapitalEvidence", [])}
        if (*amounts, row["status"]) != (cfo, capex, status) or unpaid_values != {unpaid}:
            raise ValueError(f"Cash or unpaid capital expenditures disagree with the verified original: {accession}")
        cross_checks.append({"accession": accession, "cfoUSD": cfo, "capexUSD": capex, "unpaidCapitalUSD": unpaid,
                             "status": status, "source": source})
    if upstream_outflows and "2026q1" in sources:
        accession = "0001193125-26-067292"
        row = by_accession[accession]
        if row["status"] != "matched-reported-cash-lines" or tuple(Decimal(row[key]) for key in (
                "cfoUSD", "capexUSD", "separateAcreageCashUSD")) != (1_171_324_000, 584_701_000, 56_814_000):
            raise ValueError("Development or separately reported acreage cash differs from the original statement")
        cross_checks.append({"accession": accession, "cfoUSD": 1_171_324_000, "capexUSD": 584_701_000,
                             "separateAcreageCashUSD": 56_814_000, "status": row["status"],
                             "source": "https://www.sec.gov/Archives/edgar/data/315852/000119312526067292/rrc-20251231.htm"})
        accession = "0001163165-26-000009"
        row = by_accession[accession]
        if row["status"] != "capital-investment-scope-review" or row["capexUSD"] is not None or {
                Decimal(fact["valueUSD"]) for fact in row["aggregateCapitalEvidence"]} != {12_553_000_000}:
            raise ValueError("Issuer-defined aggregate investment differs from the original statement")
        cross_checks.append({"accession": accession, "aggregateCapitalUSD": 12_553_000_000, "status": row["status"],
                             "source": "https://www.sec.gov/Archives/edgar/data/1163165/000116316526000009/cop-20251231.htm"})
    if supplemental:
        for accession, quarter, cfo, capex, basis, source in [
            ("0000038777-15-000278", "2015q4", 2_252_000_000, 68_800_000, "reported-net-property-purchases",
             "https://www.sec.gov/Archives/edgar/data/38777/000003877715000278/R7.htm"),
            ("0001361658-16-000028", "2016q1", 991_000_000, 222_000_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/1361658/000136165816000028/R6.htm"),
            ("0001174922-16-000144", "2016q1", 572_813_000, 1_921_240_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/1174922/000117492216000144/R7.htm"),
            ("0000820027-16-000168", "2016q1", 2_572_000_000, 133_000_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/820027/000082002716000168/R7.htm"),
            ("0000927628-16-000140", "2016q1", 10_127_000_000, 532_000_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/927628/000092762816000140/R7.htm"),
            ("0000883569-24-000007", "2024q1", -59_459_000, 8_528_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/883569/000088356924000007/R7.htm"),
            ("0001628280-16-011701", "2016q1", 734_557_000, 254_181_000, "complementary-reported-lines",
             "https://www.sec.gov/Archives/edgar/data/63276/000162828016011701/mat1231201510-k.htm"),
            ("0000049826-16-000151", "2016q1", 2_299_000_000, 284_000_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/49826/000004982616000151/itw-20151231x10k.htm"),
            ("0001551182-16-000041", "2016q1", 2_371_000_000, 506_000_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/1551182/000155118216000041/etn12312015form10-k.htm"),
            ("0001104659-16-095725", "2016q1", 1_640_000_000, 1_564_000_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/811156/000110465916095725/R5.htm"),
            ("0000107815-19-000128", "2019q1", 2_445_500_000, 2_115_700_000, "reported-line",
             "https://www.sec.gov/Archives/edgar/data/783325/000010781519000128/R7.htm"),
            ("0000072903-16-000123", "2016q1", 3_025_839_000, 3_627_423_000, "reported-construction-less-noncash-equity-allowance",
             "https://www.sec.gov/Archives/edgar/data/72903/000007290316000123/xcel1231201510-k.htm"),
        ]:
            if quarter not in sources:
                continue
            row = by_accession[accession]
            status = "matched-reported-cash-lines"
            if (Decimal(row["cfoUSD"]), Decimal(row["capexUSD"]), row["capexBasis"], row["status"]) != (cfo, capex, basis, status):
                raise ValueError(f"Property cash expenditure disagrees with the verified original: {accession}")
            cross_checks.append({"accession": accession, "cfoUSD": cfo, "capexUSD": capex, "capexBasis": basis,
                                 "status": status, "source": source})
        if "2016q1" in sources:
            construction = by_accession["0000072903-16-000123"]
            gross = {Decimal(row["valueUSD"]) for row in construction["capexEvidence"]}
            offset = {Decimal(row["valueUSD"]) for row in construction["noncashEquityConstructionAllowanceEvidence"]}
            if gross != {3_683_359_000} or offset != {55_936_000}:
                raise ValueError("Utility construction amounts differ from the verified original")
            next(row for row in cross_checks if row["accession"] == construction["accession"]).update(
                {"reportedConstructionUSD": 3_683_359_000, "noncashEquityAllowanceUSD": 55_936_000})
        for accession, quarter, total, debt, source in [
            ("0000049826-16-000151", "2016q1", -2_526_000_000, 151_000_000,
             "https://www.sec.gov/Archives/edgar/data/49826/000004982616000151/itw-20151231x10k.htm"),
            ("0001060391-24-000142", "2024q1", 61_900_000, 982_600_000,
             "https://www.sec.gov/Archives/edgar/data/1060391/000106039124000142/rsg-20231231.htm"),
            ("0000030625-25-000039", "2025q1", 117_495_000, 270_607_000,
             "https://www.sec.gov/Archives/edgar/data/30625/000003062525000039/fls-20241231.htm"),
            ("0000030625-26-000003", "2026q1", -326_928_000, 71_921_000,
             "https://www.sec.gov/Archives/edgar/data/30625/000003062526000003/fls-20251231.htm"),
        ]:
            if quarter not in sources:
                continue
            amounts = {(Decimal(row["financingSubtotalUSD"]), Decimal(row["identifiedNetBorrowingUSD"]))
                       for row in by_accession[accession].get("debtCashEvidence", [])}
            if amounts != {(total, debt)}:
                raise ValueError(f"Financing subtotal or net borrowing disagrees with the verified original: {accession}")
            cross_checks.append({"accession": accession, "financingSubtotalUSD": total, "identifiedNetBorrowingUSD": debt, "source": source})
    if midcap:
        for accession, quarter, withholding, deferred, source in [
            ("0001445305-14-000820", "2014q1", 6_736_000, -22_628_000,
             "https://www.sec.gov/Archives/edgar/data/910521/000144530514000820/deck-20131231x10k.htm"),
            ("0000910521-14-000013", "2014q2", 3_752_000, 15_852_000,
             "https://www.sec.gov/Archives/edgar/data/910521/000091052114000013/deck331201410-q.htm"),
            ("0000910521-23-000016", "2023q2", 16_688_000, None,
             "https://www.sec.gov/Archives/edgar/data/910521/000091052123000016/deck-20230331.htm"),
            ("0000814547-23-000022", "2023q4", 76_673_000, None,
             "https://www.sec.gov/Archives/edgar/data/814547/000081454723000022/fico-20230930.htm"),
        ]:
            if quarter not in sources:
                continue
            expected = {"awardTaxWithholding": withholding}
            if deferred is not None:
                expected["deferredAcquisitionCash"] = deferred
            evidence = by_accession[accession]["financingCashEvidence"]
            if {kind: [Decimal(row["valueUSD"]) for row in rows] for kind, rows in evidence.items()} != {
                kind: [value] for kind, value in expected.items()
            }:
                raise ValueError(f"Payments outside operating and investing cash disagree with the verified original: {accession}")
            cross_checks.append({"accession": accession, "financingCashTaggedUSD": expected, "source": source})
    result = {
        "schemaVersion": 1, "role": "reported-statement-scope-awaiting-claim-reconciliation",
        "revision": RELEASE, "decisionAt": inventory["decisionAt"],
        "filingInventorySha256": file_hash(annual_map_path(supplemental, midcap)),
        "sourceSha256": sources, "missingQuarters": missing,
        "originalFilingCrossChecks": cross_checks,
        "counts": {"issuers": len(issuers), "filings": sum(counts.values()), "byStatus": counts,
                   "filingsWithFinancingCashEvidence": {kind: sum(kind in row.get("financingCashEvidence", {})
                                                                 for row in by_accession.values())
                                                       for kind in ("awardTaxWithholding", "deferredAcquisitionCash")},
                   "maturePathsWithAllCashLinesMatched": sum(issuer["matureFilingPath"] and all(row["status"] == "matched-reported-cash-lines"
                                                                                             for row in issuer["filings"]) for issuer in issuers)},
        "scoredIssuers": 0, "issuers": issuers,
    }
    output = ("midcap-400-cash-scope-2013.json" if midcap else
              "select-sector-fsds-supplemental-cash-scope-2015.json" if supplemental else "select-sector-fsds-cash-scope-2015.json")
    if upstream_outflows:
        frozen = EVIDENCE / output
        baseline = read_json(frozen)
        if baseline["sourceSha256"] != sources or baseline["filingInventorySha256"] != result["filingInventorySha256"]:
            raise ValueError("Capital scope repair must use the frozen statement sources")
        old_rows = {row["accession"]: row for issuer in baseline["issuers"] for row in issuer["filings"]}
        revised = []
        for accession, row in by_accession.items():
            previous = old_rows[accession]
            fields = ("status", "capexUSD", "aggregateCapitalEvidence", "separateAcreageCashUSD")
            if any(previous.get(key) != row.get(key) for key in fields):
                revised.append({"accession": accession, "cik": row["cik"], "roundedPeriodEnd": row["periodEnd"],
                                "priorStatus": previous["status"], "cfoUSD": row["cfoUSD"],
                                **{key: row[key] for key in (*fields, "capexBasis", "capexEvidence", "additionalInvestmentEvidence") if key in row}})
        result = {"schemaVersion": 1, "role": "upstream-investment-cash-scope-repairs", "decisionAt": inventory["decisionAt"],
                  "frozenScopeSha256": file_hash(frozen), "originalFilingCrossChecks": cross_checks,
                  "counts": {"revisedFilings": len(revised), "matchedBefore": baseline["counts"]["byStatus"]["matched-reported-cash-lines"],
                             "matchedAfter": counts["matched-reported-cash-lines"]}, "scoredIssuers": 0, "filings": revised}
        write_or_check(EVIDENCE / "upstream-investment-scope-repairs-2015.json", result, check)
        print(json.dumps(result["counts"]))
        return
    write_or_check(EVIDENCE / output, result, check)
    print(json.dumps({key: value for key, value in result.items() if key not in ("issuers", "sourceSha256")}, indent=2))


def entry_targets(inventory, quarter):
    return {
        filing["accession"]: {"cik": row["cik"], **filing}
        for row in inventory["issuers"] if not row["priorResearch"] and not row["relatedToPriorIssuer"]
        for filing in row["entryAnnualFilings"] if filing["numericQuarter"] == quarter
    }


def extract_entry_facts(connection, source, targets, *, include_quality_inputs=False):
    tags = [CFO_TAG, CAPEX_TAG, "PaymentsForCapitalImprovements", "PaymentsToAcquireProductiveAssets",
            "EarningsPerShareDiluted", "EarningsPerShareBasic", "WeightedAverageNumberOfDilutedSharesOutstanding",
            "EntityCommonStockSharesOutstanding", "CommonStockSharesOutstanding", "NetIncomeLoss",
            "ProfitLoss", "NetIncomeLossAvailableToCommonStockholdersBasic", "OperatingIncomeLoss",
            "Revenues", "SalesRevenueNet", "StockholdersEquity", "Goodwill", "IntangibleAssetsNetExcludingGoodwill"]
    if include_quality_inputs:
        tags.extend(["RevenueFromContractWithCustomerExcludingAssessedTax", "DepreciationDepletionAndAmortization",
                     "Depreciation", "ShareBasedCompensation", "PaymentsOfDividendsCommonStock", "PaymentsOfDividends",
                     "CommonStockDividendsPerShareDeclared", "CommonStockDividendsPerShareCashPaid",
                     "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "MinorityInterest",
                     "NetIncomeLossAttributableToNoncontrollingInterest", "NonoperatingIncomeExpense",
                     "OtherOperatingIncomeExpenseNet", "IncomeTaxExpenseBenefit", "Assets", "Liabilities"])
    facts = connection.execute(
        """
        select adsh, ddate, tag, version, qtrs, uom, value
        from read_parquet(?)
        where adsh in (select unnest(?)) and tag in (select unnest(?))
          and qtrs in ('0', '4') and coalesce(segments, '') = '' and coalesce(coreg, '') = ''
        order by adsh, ddate, tag, version, qtrs, uom, value
        """,
        [str(source), sorted(targets), tags],
    ).fetchall()
    rows = {adsh: {**filing, "facts": []} for adsh, filing in sorted(targets.items())}
    for adsh, period, tag, taxonomy, quarters, unit, value in facts:
        rows[adsh]["facts"].append({"tag": tag, "periodRounded": period, "taxonomy": taxonomy,
                                    "quarters": int(quarters), "unit": unit, "value": value})
    return list(rows.values())


def archive_entry_quarter(cache, quarter, check):
    if not re.fullmatch(r"20\d{2}q[1-4]", quarter):
        raise ValueError("Supply a quarter like 2015q1")
    inventory = cash_inventory()
    targets = entry_targets(inventory, quarter)
    if not targets:
        raise ValueError(f"No entry annual filings in {quarter}")
    source = cache / f"num-{quarter}.parquet"
    with duckdb.connect() as connection:
        rows = extract_entry_facts(connection, source, targets)
    result = {
        "schemaVersion": 1, "role": "entry-annual-facts-awaiting-v3-replay", "quarter": quarter,
        "revision": RELEASE, "decisionAt": inventory["decisionAt"], "numericSourceSha256": file_hash(source),
        "filings": rows,
    }
    write_or_check(EVIDENCE / f"select-sector-fsds-entry-{quarter}.json", result, check)
    print(json.dumps({"quarter": quarter, "filings": len(rows), "facts": sum(len(row["facts"]) for row in rows),
                      "filingsWithFacts": sum(bool(row["facts"]) for row in rows)}, indent=2))


def archive_entry_inventory(cache, check):
    inventory = cash_inventory()
    quarters = sorted({filing["numericQuarter"] for row in inventory["issuers"]
                       if not row["priorResearch"] and not row["relatedToPriorIssuer"]
                       for filing in row["entryAnnualFilings"]})
    sources = {}
    missing = []
    filings = []
    with duckdb.connect() as connection:
        for quarter in quarters:
            if not re.fullmatch(r"20\d{2}q[1-4]", quarter):
                raise ValueError(f"Unexpected entry quarter: {quarter}")
            source = cache / f"num-{quarter}.parquet"
            targets = entry_targets(inventory, quarter)
            if any(row["acceptedAsIndexed"][:10] >= inventory["decisionAt"] for row in targets.values()):
                raise ValueError(f"Entry archive would include a post-cutoff filing in {quarter}")
            if source.is_file():
                sources[quarter] = file_hash(source)
                filings.extend(extract_entry_facts(connection, source, targets, include_quality_inputs=True))
            else:
                missing.append(quarter)
                filings.extend({**filing, "facts": []} for filing in targets.values())
    filings.sort(key=lambda row: (row["cik"], row["acceptedAsIndexed"], row["accession"]))
    counts = {"issuers": len({row["cik"] for row in filings}), "filings": len(filings),
              "filingsWithFacts": sum(bool(row["facts"]) for row in filings),
              "facts": sum(len(row["facts"]) for row in filings)}
    result = {
        "schemaVersion": 1, "role": "pre-entry-annual-facts-awaiting-v3-replay",
        "revision": RELEASE, "decisionAt": inventory["decisionAt"],
        "filingInventorySha256": file_hash(EVIDENCE / "select-sector-fsds-annual-map-2015.json"),
        "numericSourceSha256": sources, "missingQuarters": missing,
        "counts": counts, "filings": filings,
    }
    content = (json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    output = EVIDENCE / "select-sector-fsds-entry-inventory-2015.json.gz"
    if check:
        if gzip.decompress(output.read_bytes()) != content:
            raise ValueError("FSDS entry inventory differs from the archived output")
    else:
        output.write_bytes(gzip.compress(content, mtime=0))
    print(json.dumps({"role": result["role"], "counts": counts, "missingQuarters": missing}, indent=2))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    parser.add_argument("--check", action="store_true")
    cohort = parser.add_mutually_exclusive_group()
    cohort.add_argument("--supplemental", action="store_true")
    cohort.add_argument("--midcap", action="store_true")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--annual-map", action="store_true")
    mode.add_argument("--cash-quarter")
    mode.add_argument("--cash-inventory", action="store_true")
    mode.add_argument("--cash-scope", action="store_true")
    mode.add_argument("--upstream-outflows", action="store_true")
    mode.add_argument("--entry-quarter")
    mode.add_argument("--entry-inventory", action="store_true")
    mode.add_argument("--supplemental-identities", action="store_true")
    mode.add_argument("--midcap-identities", action="store_true")
    mode.add_argument("--russell-identities", type=Path, metavar="SEC_FORM345_ZIP")
    mode.add_argument("--russell-outcome-scope", type=Path, metavar="LOCK")
    mode.add_argument("--russell-verified-capex", type=Path, metavar="LOCK")
    args = parser.parse_args()
    cache = args.data_dir
    if (args.supplemental or args.midcap) and not (args.annual_map or args.cash_scope):
        parser.error("Cohort selection requires --annual-map or --cash-scope")
    release = (cache / "revision.txt").read_text(encoding="utf-8").strip()
    if release != RELEASE:
        raise ValueError("Unexpected FSDS mirror revision")
    if args.supplemental_identities:
        supplemental_identity_leads(cache, args.check)
        return
    if args.midcap_identities:
        midcap_identity_leads(cache, args.check)
        return
    if args.russell_identities:
        russell_identity_leads(cache, args.russell_identities, args.check)
        return
    if args.russell_outcome_scope:
        russell_outcome_scope(cache, args.russell_outcome_scope, args.check)
        return
    if args.russell_verified_capex:
        russell_outcome_scope(cache, args.russell_verified_capex, args.check, verify_investing_aliases=True)
        return
    if args.annual_map:
        annual_filing_map(cache, args.check, args.supplemental, args.midcap)
        return
    if args.cash_quarter:
        archive_cash_quarter(cache, args.cash_quarter, args.check)
        return
    if args.cash_inventory:
        archive_cash_inventory(cache, args.check)
        return
    if args.cash_scope or args.upstream_outflows:
        archive_cash_scope(cache, args.check, args.supplemental, args.midcap, upstream_outflows=args.upstream_outflows)
        return
    if args.entry_quarter:
        archive_entry_quarter(cache, args.entry_quarter, args.check)
        return
    if args.entry_inventory:
        archive_entry_inventory(cache, args.check)
        return
    conf = read_json(ROOT / "v4-continuation-preregistration-2015.json")
    source = read_json(ROOT / conf["universe"]["source"])
    snapshot = next(batch for batch in source["batches"] if batch["observedAt"] == conf["universe"]["observedAt"])
    names = [row[0] for sector in snapshot["sectors"].values() for row in sector["holdings"]]
    if len(names) != conf["universe"]["size"] or len(set(names)) != len(names):
        raise ValueError("Unexpected source roster")
    sub = [cache / "sub-2014q4.parquet", cache / "sub-2015q1.parquet"]
    numeric = [cache / "num-2015q1.parquet", cache / "num-2015q4.parquet"]
    hp_submission = cache / "sub-2015q4.parquet"
    candidate = read_json(EVIDENCE / "select-sector-financial-pilot-2015.json")["companies"][0]
    if candidate["ticker"] != "VLO":
        raise ValueError("Missing original Valero cross-check")
    _, cash, capex, turnaround = candidate["rows"][-1]
    with duckdb.connect() as connection:
        leads = history_leads(connection, sub, names, conf["universe"]["decisionAt"])
        accepted = connection.execute(
            "select accepted from read_parquet(?) where adsh = ? and cik = '1035002' and form = '10-K' and period = '20141231'",
            [str(sub[1]), "0001035002-15-000009"],
        ).fetchone()[0]
        exact = datetime.fromisoformat(candidate["acceptedAt"]).replace(tzinfo=None)
        rounded = datetime.fromisoformat(accepted)
        if exact.date() != rounded.date() or abs((rounded - exact).total_seconds()) >= 60:
            raise ValueError("Valero filing time does not reconcile")
        checked = verify_facts(connection, numeric[0], "0001035002-15-000009", "20141231", {
            CFO_TAG: cash * 1_000_000, CAPEX_TAG: capex * 1_000_000,
            "PaymentsForCapitalImprovements": turnaround * 1_000_000,
        })
        hp_accession = "0001047469-15-008958"
        hp_period = connection.execute(
            "select period from read_parquet(?) where adsh = ? and cik = '46765' and form = '10-K'",
            [str(hp_submission), hp_accession],
        ).fetchone()
        if hp_period != ("20150930",):
            raise ValueError("Helmerich & Payne reporting period does not reconcile")
        hp_checked = verify_facts(connection, numeric[1], hp_accession, hp_period[0], {
            CFO_TAG: 1_418_744_000, CAPEX_TAG: 1_133_482_000,
        })
    by_name = {row["securityName"]: row["matches"] for row in leads}
    originals = [row for row in source["identityChecks"] if row["securityName"] in by_name]
    for row in originals:
        if [match["cik"] for match in by_name[row["securityName"]]] != [row["cik"]]:
            raise ValueError(f"Historical CIK cross-check failed for {row['securityName']}")
    result = {
        "schemaVersion": 1, "role": "as-of-issuer-leads-only", "decisionAt": conf["universe"]["decisionAt"],
        "source": "SEC Financial Statement Data Sets", "mirror": "syncster-data/economic-data", "revision": release,
        "sourceSha256": {path.name: file_hash(path) for path in [*sub, hp_submission, *numeric]},
        "manualCiksReconciled": len(originals),
        "crossCheck": {"accession": "0001035002-15-000009", "reportedValuesUSD": checked,
                       "originalAcceptedEastern": candidate["acceptedAt"], "indexedAcceptedEastern": accepted,
                       "source": candidate["sourceUrl"]},
        "firstFilingCrossCheck": {"accession": hp_accession, "reportedValuesUSD": hp_checked,
                                  "source": "https://www.sec.gov/Archives/edgar/data/46765/000104746915008958/a2225827z10-k.htm"},
        "uniqueIssuerLeads": sum(len(row["matches"]) == 1 for row in leads),
        "unmatched": sum(not row["matches"] for row in leads),
        "ambiguous": sum(len(row["matches"]) > 1 for row in leads),
        "rows": leads,
    }
    output = EVIDENCE / "select-sector-fsds-intake-2015.json"
    write_or_check(output, result, args.check)
    print(json.dumps({key: value for key, value in result.items() if key not in ("rows", "sourceSha256")}, indent=2))


if __name__ == "__main__":
    main()
