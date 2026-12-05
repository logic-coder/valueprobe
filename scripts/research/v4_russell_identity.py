"""Join as-of SEC common-share symbol evidence, without opening any outcome data."""

import csv
import re
from collections import Counter, defaultdict
from datetime import datetime
from io import TextIOWrapper
from zipfile import ZipFile

from v4_sec_archive import file_hash, read_json


SEC_ARCHIVE_SHA256 = "f50e2e584aa552e2abc6d0cbb9a2e92217c8e2ec8c3cd79c1103dd5ca2123c4e"
CLASS = re.compile(r"\bclass\s+([a-z0-9]+)\b", re.I)
COMMON_TITLE = re.compile(r"^(?:class +[a-z0-9]+ +)?common (?:stock|shares?)\b", re.I)
OTHER_TITLE = re.compile(r"\b(?:award|equivalent|option|restricted|right|unit|warrant)s?\b", re.I)


def russell_identity_sources(root):
    hashes = {}

    def read(relative):
        path = root / relative
        hashes[relative] = file_hash(path)
        return read_json(path)

    diagnostic = read("v4-diagnostic-preregistration-2016.json")
    prior = set(read("v4-continuation-preregistration-2015.json")["independence"]["priorIssuerCiks"])
    panel_files = [*diagnostic["independence"]["priorPanelFiles"], "v4-diagnostic-panel-2016.json"]
    for path in panel_files:
        prior.update(int(company["cik"]) for company in read(path)["companies"] if company.get("cik"))
    for name in ("select-sector-fsds-intake-2015", "select-sector-fsds-supplemental-identities-2015",
                 "midcap-400-asof-issuer-leads-2013"):
        for row in read(f"v4-evidence/{name}.json")["rows"]:
            prior.update(int(match["cik"]) for match in row["matches"])
    events = read("v4-evidence/select-sector-historical-company-actions.json")["events"]
    cases = read("v4-evidence/select-sector-reviewed-action-terms-2015.json")["cases"]
    settlements = read("v4-evidence/select-sector-settlement-identity-audit-2015.json")["securities"]
    related = {(row["cik"], row["independenceExclusion"]["successorCik"])
               for row in settlements if row.get("independenceExclusion")}
    related.update((row["cik"], row["successorCik"]) for row in events if row.get("successorCik"))
    related.update((event["cik"], successor["cik"]) for case in cases for event in case["events"]
                   for term in event["terms"] for successor in term["successors"])
    while added := {cik for pair in related if prior.intersection(pair) for cik in pair} - prior:
        prior.update(added)
    return prior, hashes


def sec_rows(archive, member):
    with TextIOWrapper(archive.open(member), encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream, delimiter="\t")


def primary_symbols(path, decision, target_ciks):
    if file_hash(path) != SEC_ARCHIVE_SHA256:
        raise ValueError("SEC archive differs from the complete 2015 Q3 Form 3/4/5 dataset")
    by_symbol = defaultdict(set)
    by_cik = defaultdict(set)
    submissions = {}
    evidence = defaultdict(list)
    with ZipFile(path) as archive:
        for row in sec_rows(archive, "SUBMISSION.tsv"):
            cik, symbol = row["ISSUERCIK"], row["ISSUERTRADINGSYMBOL"].strip().upper()
            if not cik.isascii() or not cik.isdecimal() or not re.fullmatch(r"[A-Z][A-Z0-9.-]{0,9}", symbol):
                continue
            if row["DOCUMENT_TYPE"] not in {"3", "4", "5"} or not row["PERIOD_OF_REPORT"]:
                continue
            filed = datetime.strptime(row["FILING_DATE"], "%d-%b-%Y").date().isoformat()
            period = datetime.strptime(row["PERIOD_OF_REPORT"], "%d-%b-%Y").date().isoformat()
            if not "2015-07-01" <= period <= filed < decision:
                continue
            cik = int(cik)
            by_symbol[symbol].add(cik)
            by_cik[cik].add(symbol)
            if cik in target_ciks:
                submissions[row["ACCESSION_NUMBER"]] = (cik, filed)
        for member in ("NONDERIV_HOLDING.tsv", "NONDERIV_TRANS.tsv"):
            for row in sec_rows(archive, member):
                accession = row["ACCESSION_NUMBER"]
                title = row["SECURITY_TITLE"].strip()
                if accession in submissions and COMMON_TITLE.match(title) and not OTHER_TITLE.search(title):
                    cik, filed = submissions[accession]
                    evidence[cik].append((filed, accession, title))
    return by_cik, by_symbol, evidence


def share_class(text):
    match = CLASS.search(text)
    return match[1].lower() if match else None


def russell_symbol_leads(names, filings, prior, decision, path):
    unique_ciks = Counter(row["matches"][0]["cik"] for row in filings if len(row["matches"]) == 1)
    by_cik, by_symbol, evidence = primary_symbols(path, decision, set(unique_ciks) - prior)
    rows = []
    for line, (name, filing) in enumerate(zip(names, filings, strict=True), 1):
        ciks = [match["cik"] for match in filing["matches"]]
        periodic_accession, symbol, sources = None, None, []
        if not ciks:
            status = "no-periodic-filing-name-match"
        elif len(ciks) != 1:
            status = "conflicting-periodic-filing-names"
        else:
            cik = ciks[0]
            periodic_accession = filing["matches"][0]["accession"]
            status = "no-contemporaneous-symbol-evidence"
            if cik in prior:
                status = "previous-roster-or-related-issuer"
            elif unique_ciks[cik] != 1:
                status = "multiple-roster-lines-for-issuer"
            elif len(by_cik[cik]) > 1:
                status = "conflicting-primary-symbols"
            elif by_cik[cik]:
                symbol = next(iter(by_cik[cik]))
                status = "insufficient-share-class-filing-evidence"
                by_date = {}
                for filed, accession, title in sorted(evidence[cik], reverse=True):
                    if share_class(title) == share_class(name):
                        by_date.setdefault(filed, [accession, filed, title])
                sources = list(by_date.values())[:2]
                if len(by_symbol[symbol]) != 1:
                    status = "symbol-reported-by-multiple-issuers"
                elif len(sources) == 2:
                    status = "primary-symbol-and-class-lead"
        rows.append([line, status, ciks, periodic_accession, symbol, sources])
    return rows, dict(sorted(Counter(row[1] for row in rows).items()))
