"""Recover the SIC attached to the same pre-entry filing for model-route replays."""

import argparse
import json
from collections import defaultdict
from datetime import date
from pathlib import Path

import duckdb

from v4_sec_archive import EVIDENCE, REVISION, file_hash, read_json


COHORTS = (
    ("select-sector-expanded-entry-replay-2015.json", "select-sector-exchange-cover-evidence-2015.json"),
    ("select-sector-supplemental-entry-replay-2015.json", "select-sector-supplemental-covers-2015.json"),
    ("midcap-400-entry-replay-2013.json", "midcap-400-covers-2013.json"),
)
DEPOSITORY_SIC = (6021, 6022, 6029, 6035, 6036)
INSURANCE_CARRIER_SIC = (6311, 6321, 6324, 6331, 6351, 6361, 6399)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path("tmp-sec-fsds"))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--proved-reserves", action="store_true")
    mode.add_argument("--financial", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    all_routes = args.proved_reserves or args.financial
    if (args.data_dir / "revision.txt").read_text(encoding="utf-8").strip() != REVISION:
        raise ValueError("Unexpected historical SEC archive revision")
    targets, input_hashes, quarters = {}, {}, defaultdict(list)
    for entry_name, cover_name in COHORTS:
        entry, cover = (read_json(EVIDENCE / name) for name in (entry_name, cover_name))
        for name in (entry_name, cover_name):
            input_hashes[name] = file_hash(EVIDENCE / name)
        if entry["decisionAt"] != cover["decisionAt"] or input_hashes[cover_name] != entry["inputSha256"][cover_name]:
            raise ValueError("Cover does not belong to the frozen entry replay")
        listings = {row["cik"]: row for row in cover["securities"]}
        for row in entry["issuers"]:
            if not row.get("signals") or (not all_routes and row["forecast"]["kernel"]["model"] != "residual"):
                continue
            cik = row["cik"]
            listing = listings.get(cik, {})
            filing = listing.get("filing")
            if cik in targets or (filing and (listing["ticker"] != row["ticker"] or filing["filed"] >= entry["decisionAt"])):
                raise ValueError(f"Unverified entry issuer/date for {cik}")
            targets[cik] = {"cik": cik, "ticker": row["ticker"], "decisionAt": entry["decisionAt"], "filing": filing}
            if filing:
                filed = date.fromisoformat(filing["filed"])
                quarters[f"{filed.year}q{(filed.month - 1) // 3 + 1}"].append(filing["accession"])
    rows, source_hashes, missing_quarters = defaultdict(set), {}, []
    with duckdb.connect() as database:
        for quarter, accessions in sorted(quarters.items()):
            source = args.data_dir / f"sub-{quarter}.parquet"
            if all_routes and not source.is_file():
                missing_quarters.append(quarter)
                continue
            source_hashes[quarter] = file_hash(source)
            matches = database.execute(
                """
                select distinct adsh, try_cast(cik as bigint), filed, period, try_cast(sic as integer), form
                from read_parquet(?) where adsh in (select unnest(?))
                """,
                [str(source), sorted(accessions)],
            ).fetchall()
            for accession, cik, filed, period, sic, form in matches:
                rows[accession].add((cik, filed, period, sic, form))
    evidence = []
    for row in targets.values():
        filing = row["filing"]
        matches = rows[filing["accession"]] if filing else set()
        sic = None
        if filing and len(matches) == 1:
            cik, filed, period, observed, form = next(iter(matches))
            # The submission code belongs to the accession. FSDS may round the fiscal end of a 52-week issuer.
            period_confirmed = all_routes or not filing.get("periodEnd") or period == filing["periodEnd"].replace("-", "")
            if (cik == row["cik"] and form == "10-K" and filed == filing["filed"].replace("-", "")
                    and period_confirmed and observed):
                sic = observed
        evidence.append({**row, "sic": sic})
    control = next(row for row in evidence if row["cik"] == 945764)
    if control["sic"] != 1311 or control["filing"]["accession"] != "0000945764-15-000013":
        raise ValueError("Denbury SIC or accession differs from the original SEC submission")
    report = {"schemaVersion": 1, "role": "pre-entry-sic-of-residual-model-issuers", "revision": REVISION,
              "inputSha256": input_hashes, "statementSubmissionSha256": source_hashes,
              "control": "https://www.sec.gov/Archives/edgar/data/945764/000094576415000013/0000945764-15-000013-index.htm",
              "rows": evidence}
    output = EVIDENCE / "historical-residual-entry-sic-2013-2015.json"
    if args.proved_reserves:
        registration = EVIDENCE.parent / "v4-reserve-runoff-registration.json"
        if read_json(registration)["sample"] != [name for name, _ in COHORTS]:
            raise ValueError("Reserve study cohort disagrees with registration")
        input_hashes[registration.name] = file_hash(registration)
        report.update({"role": "pre-entry-upstream-sic-population", "rows": [row for row in evidence if row["sic"] in (1311, None)],
                       "missingSubmissionQuarters": missing_quarters, "comparableCount": len(evidence),
                       "nonUpstreamCount": sum(row["sic"] not in (1311, None) for row in evidence)})
        output = EVIDENCE / "historical-proved-reserve-sic-2013-2015.json"
    if args.financial:
        controls = {93751: (6022, "0000093751-15-000042"), 927628: (6021, "0000927628-15-000026")}
        for row in evidence:
            if row["cik"] in controls and (row["sic"], row["filing"]["accession"]) != controls[row["cik"]]:
                raise ValueError("Bank SIC or accession differs from the original SEC submission")
        target_sic = DEPOSITORY_SIC + INSURANCE_CARRIER_SIC
        report.update({"role": "pre-entry-depository-and-insurance-sic-population",
                       "rows": [row for row in evidence if row["sic"] in (*target_sic, None)],
                       "missingSubmissionQuarters": missing_quarters, "comparableCount": len(evidence),
                       "otherKnownSicCount": sum(row["sic"] not in (*target_sic, None) for row in evidence),
                       "depositorySic": DEPOSITORY_SIC, "insuranceCarrierSic": INSURANCE_CARRIER_SIC,
                       "financialControls": {str(cik): f"https://www.sec.gov/Archives/edgar/data/{cik}/{acc.replace('-', '')}/{acc}-index.htm"
                                             for cik, (_, acc) in controls.items()}})
        output = EVIDENCE / "historical-financial-entry-sic-2013-2015.json"
    body = (json.dumps(report, indent=2, ensure_ascii=False) + "\n").encode()
    if args.check:
        if output.read_bytes() != body:
            raise ValueError("Historical industry evidence differs from the staged output")
    else:
        temporary = output.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(output)
    print(json.dumps({"issuers": len(evidence), "sicKnown": sum(row["sic"] is not None for row in evidence)}))


if __name__ == "__main__":
    main()
