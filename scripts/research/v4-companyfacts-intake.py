"""Archive merged EDGAR facts already public before the registered entry session."""

import argparse
import gzip
import json
import math
from collections import Counter
from datetime import date
from decimal import Decimal
from pathlib import Path

import duckdb

from v4_russell_identity import russell_identity_sources
from v4_sec_archive import EVIDENCE, REVISION, archived_shards, entry_filing_digest, file_hash, read_json


CONTROLS = (320193, 66740)
CONTROL_TAGS = {
    "EarningsPerShareDiluted", "NetCashProvidedByUsedInOperatingActivities",
    "PaymentsToAcquirePropertyPlantAndEquipment", "StockholdersEquity",
    "EntityCommonStockSharesOutstanding", "WeightedAverageNumberOfDilutedSharesOutstanding",
}


def control_points(pack, decision_at):
    points = {}
    for taxonomy, concepts in pack["facts"].items():
        for tag in CONTROL_TAGS.intersection(concepts):
            for unit, rows in concepts[tag]["units"].items():
                for row in rows:
                    if not row.get("filed") or row["filed"] >= decision_at or row["end"] > row["filed"]:
                        continue
                    key = taxonomy, tag, unit, row.get("start"), row["end"], row["accn"], row["filed"], row["form"]
                    points.setdefault(key, set()).add(row["val"])
    return points


def verify_control(pack, source, decision_at, expected_tags=CONTROL_TAGS):
    original = control_points(read_json(source), decision_at)
    archived = control_points(pack, decision_at)
    overlap = original.keys() & archived.keys()
    # Retain source-only keys and require corroboration of the registered concepts.
    if len(overlap) < 100 or set(key[1] for key in overlap) != expected_tags:
        raise ValueError(f"Company Facts control does not cover the expected tags: {pack['cik']}")
    conflicts = [key for key in overlap if original[key] != archived[key]]
    if conflicts:
        raise ValueError(f"Company Facts control values differ at {conflicts[0]}")
    return {"cik": pack["cik"], "sourceSha256": file_hash(source), "matchedKeys": len(overlap),
            "originalOnlyKeys": len(original) - len(overlap), "mirrorOnlyKeys": len(archived) - len(overlap),
            "concepts": sorted(expected_tags)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    cohort = parser.add_mutually_exclusive_group()
    cohort.add_argument("--supplemental", action="store_true")
    cohort.add_argument("--midcap", action="store_true")
    cohort.add_argument("--russell", action="store_true")
    cohort.add_argument("--russell-outcomes", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if (args.data_dir / "revision.txt").read_text(encoding="utf-8").strip() != REVISION:
        raise ValueError("Unexpected mirror revision")
    base_registration = EVIDENCE.parent / "v4-continuation-preregistration-2015.json"
    registration = EVIDENCE.parent / "v4-continuation-preregistration-2013-midcap.json" if args.midcap else base_registration
    inventory = EVIDENCE / ("midcap-400-covers-2013.json" if args.midcap else
                            "select-sector-supplemental-covers-2015.json" if args.supplemental else "select-sector-fsds-annual-map-2015.json")
    identities = EVIDENCE / ("midcap-400-asof-issuer-leads-2013.json" if args.midcap else
                             "select-sector-fsds-supplemental-identities-2015.json" if args.supplemental else "select-sector-fsds-intake-2015.json")
    if args.russell or args.russell_outcomes:
        registration = EVIDENCE.parent / "v4-release-roster-registration-2015.json"
        inventory = EVIDENCE.parent / read_json(registration)["rosterFile"]
        identities = EVIDENCE / "spdr-russell-1000-identity-leads-2015.json"
    outcome_cutoff = "2026-12-13" if args.russell_outcomes else None
    timing = EVIDENCE / "select-sector-precise-filing-dates-2015.json.gz"
    originals = {cik: EVIDENCE.parent / "v4-source-facts" / f"{cik}.json.gz" for cik in CONTROLS}
    specification = read_json(registration)
    decision_at = specification["decisionAt"] if args.russell or args.russell_outcomes else specification["universe"]["decisionAt"]
    annual = read_json(inventory)
    intake = read_json(identities)
    precise = read_json(timing)
    if (any(bundle["decisionAt"] != decision_at for bundle in (annual, intake))
            or (not (args.midcap or args.russell or args.russell_outcomes) and precise["decisionAt"] != decision_at)):
        raise ValueError("Source inventories disagree on the cutoff")
    from_listings = args.supplemental or args.midcap
    if args.russell_outcomes:
        sample = read_json(EVIDENCE / "spdr-russell-1000-release-sample-2015.json")
        if (sample["inputSha256"]["v4-release-roster-registration-2015.json"] != file_hash(registration)
                or sample["rosterSha256"] != file_hash(inventory)
                or sample["inputSha256"]["v4-evidence/spdr-russell-1000-identity-leads-2015.json"] != file_hash(identities)):
            raise ValueError("Outcome facts require the sealed release sample")
        members = [row for row in sample["rows"] if row["decision"] == "member"]
        ciks = sorted(row["cik"] for row in members)
        names = {row["cik"]: annual["rows"][row["rosterLine"] - 1][0] for row in members}
    elif args.russell:
        prior, prior_hashes = russell_identity_sources(EVIDENCE.parent)
        selected = [(line, ciks[0]) for line, status, ciks, _, _, _ in intake["rows"] if status == "primary-symbol-and-class-lead"]
        ciks = sorted(cik for _, cik in selected)
        if (intake["registrationSha256"] != file_hash(registration) or specification["rosterSha256"] != file_hash(inventory)
                or intake["priorSourceSha256"] != prior_hashes or prior.intersection(ciks) or len(ciks) != len(set(ciks))):
            raise ValueError("Russell facts require the independent, frozen identity leads")
        names = {cik: annual["rows"][line - 1][0] for line, cik in selected}
    elif from_listings:
        if annual["inputSha256"]["entryFilingIndex"] != entry_filing_digest(precise):
            raise ValueError("Historical covers require the pinned entry filing index")
        if args.midcap and (annual["inputSha256"].get(registration.name) != file_hash(registration) or
                            intake["registrationSha256"] != file_hash(registration)):
            raise ValueError("Midcap filings do not refer to the registered entry cohort")
        ciks = sorted(row["cik"] for row in annual["securities"] if row["status"] == "ordinary-listing-verified")
        previous_ciks = set(read_json(base_registration)["independence"]["priorIssuerCiks"])
        if previous_ciks.intersection(ciks) or len(set(ciks)) != len(ciks):
            raise ValueError("Supplemental covers include duplicate or previously researched issuers")
    else:
        ciks = sorted(issuer["cik"] for issuer in annual["issuers"] if not (issuer["priorResearch"] or issuer["relatedToPriorIssuer"]))
    if set(CONTROLS).intersection(ciks):
        raise ValueError("An archive control entered the independent group")
    if not (args.russell or args.russell_outcomes):
        names = {entry["cik"]: entry["filedName"] for row in intake["rows"] for entry in row["matches"]
                 if not from_listings or row["status"] == "pending-security-and-succession-verification"}
    names.update({cik: read_json(source)["entityName"] for cik, source in originals.items()})
    packs = {cik: {"cik": cik, "entityName": names[cik], "facts": {}} for cik in [*ciks, *CONTROLS]}
    facts_paths, facts_hashes = archived_shards(args.data_dir, "companyfacts", "sec/companyfacts/facts", 420)
    submissions_paths, submissions_hashes = archived_shards(args.data_dir, "submissions", "sec/submissions/filings", 92)
    if precise["submissionsShardSha256"] != submissions_hashes:
        raise ValueError("Submissions changed after filing-date reconciliation")
    if from_listings or args.russell or args.russell_outcomes:
        pinned_facts = read_json(EVIDENCE / "select-sector-companyfacts-asof-2015.json.gz")
        if facts_hashes != pinned_facts["companyFactsShardSha256"]:
            raise ValueError("Supplemental facts must use the same pinned archive as the original cohort")
    counts = {cik: Counter() for cik in packs}
    filing_sets = {cik: set() for cik in packs}
    with duckdb.connect() as connection:
        rows = connection.execute(
            """
            with facts as (
                select distinct try_cast(cik as bigint) as issuer, taxonomy, tag, unit, start, "end", val,
                                accn, try_cast(fy as integer) as fy, fp, form, filed, frame
                from read_parquet(?)
                where issuer in (select unnest(?)) and taxonomy in ('us-gaap', 'ifrs-full', 'dei')
                  and filed < ? and try_cast(filed as date) is not null
                  and try_cast("end" as date) <= try_cast(filed as date)
                  and (start is null or try_cast(start as date) <= try_cast("end" as date))
            ), filings as (
                select distinct try_cast(cik as bigint) as issuer, accessionNumber as accn, form, filingDate as filed
                from read_parquet(?) where issuer in (select unnest(?)) and filingDate < ?
            )
            select facts.*, filings.accn is not null as verified
            from facts left join filings using (issuer, accn, form, filed)
            order by facts.issuer, taxonomy, tag, unit, facts.filed, "end", start, facts.accn, val, fy, fp, frame
            """,
            [facts_paths, sorted(packs), outcome_cutoff or decision_at, submissions_paths, sorted(packs), outcome_cutoff or decision_at],
        )
        while batch := rows.fetchmany(20000):
            for cik, taxonomy, tag, unit, start, end, val, accession, fy, fp, form, filed, frame, verified in batch:
                if not verified:
                    counts[cik]["filingIndexUnmatched"] += 1
                    continue
                number = Decimal(val)
                converted = int(number) if number.is_finite() and number == number.to_integral_value() else float(number)
                if not math.isfinite(converted):
                    raise ValueError(f"Non-finite filing fact: {cik}/{accession}/{tag}")
                item = {"end": date.fromisoformat(end).isoformat(), "val": converted, "accn": accession, "form": form, "filed": filed}
                item.update({key: value for key, value in (("start", start), ("fy", fy), ("fp", fp), ("frame", frame)) if value is not None})
                bucket = packs[cik]["facts"].setdefault(taxonomy, {}).setdefault(tag, {"units": {}})["units"]
                bucket.setdefault(unit, []).append(item)
                counts[cik]["reconciledFacts"] += 1
                filing_sets[cik].add(accession)
    # Apple's historical extract has no standard PP&E purchase tag before this cutoff.
    # 3M independently corroborates that tag for the same cohort.
    cross_checks = [verify_control(packs[cik], source, decision_at,
                                   CONTROL_TAGS - {"PaymentsToAcquirePropertyPlantAndEquipment"} if args.midcap and cik == 320193 else CONTROL_TAGS)
                    for cik, source in originals.items()]
    total = sum((counts[cik] for cik in ciks), Counter())
    data = {
        "schemaVersion": 1, "role": "outcome-company-facts-for-sealed-release-sample" if args.russell_outcomes else "entry-company-facts-before-valuation-and-share-unit-audit", "revision": REVISION,
        "decisionAt": decision_at, "filingCutoff": "strictly before the decision calendar day; filing-date precision only",
        **({"outcomeCutoff": outcome_cutoff} if args.russell_outcomes else {}),
        "inputSha256": {**{path.name: file_hash(path) for path in (registration, inventory, identities)},
                        "entryFilingIndex": entry_filing_digest(precise)},
        "companyFactsShardSha256": facts_hashes, "controls": cross_checks,
        "counts": {"eligibleIssuerLeads": len(ciks), "issuersWithFacts": sum(bool(packs[cik]["facts"]) for cik in ciks), **total},
        "issuers": [{**pack, "counts": {**counts[cik], "matchedFilings": len(filing_sets[cik])}} for cik, pack in packs.items()],
    }
    content = (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    output = (args.data_dir / "midcap-400-companyfacts-asof-2013.json.gz" if args.midcap else
              args.data_dir / "select-sector-supplemental-companyfacts-asof-2015.json.gz" if args.supplemental else
              EVIDENCE / "select-sector-companyfacts-asof-2015.json.gz")
    if args.russell:
        output = args.data_dir / "spdr-russell-1000-companyfacts-asof-2015.json.gz"
    if args.russell_outcomes:
        output = args.data_dir / "spdr-russell-1000-outcome-facts-2025.json.gz"
    if args.check:
        if gzip.decompress(output.read_bytes()) != content:
            raise ValueError("Company Facts intake differs from the archived output")
    else:
        temporary = output.with_suffix(".tmp")
        temporary.write_bytes(gzip.compress(content, mtime=0))
        temporary.replace(output)
    print(json.dumps({"counts": data["counts"], "controls": cross_checks}, indent=2))


if __name__ == "__main__":
    main()
