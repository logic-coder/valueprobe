"""Reconcile two historical closes for the fixed Russell 1000 symbol leads."""

import argparse
import json
from collections import Counter
from pathlib import Path

from v4_sec_archive import EVIDENCE, file_hash, read_json
from v4_sec_settlement import same_price
from v4_wiki_archive import ARCHIVE_MD5, wiki_bars


def close_status(holding, membership_close, entry_close):
    _, _, membership_shares, membership_usd, _, entry_shares, entry_usd = holding
    if membership_close is None:
        return "missing-membership-bar"
    if not same_price(membership_usd / membership_shares, membership_close):
        return "membership-close-mismatch"
    if entry_close is None:
        return "missing-entry-bar"
    if not entry_shares:
        return "missing-entry-fund-row"
    if not same_price(entry_usd / entry_shares, entry_close):
        return "entry-close-mismatch"
    return "both-close-values-match"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wiki_archive", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    registration_path = EVIDENCE.parent / "v4-release-roster-registration-2015.json"
    identity_path = EVIDENCE / "spdr-russell-1000-identity-leads-2015.json"
    registration = read_json(registration_path)
    roster_path = EVIDENCE.parent / registration["rosterFile"]
    roster, identity = read_json(roster_path), read_json(identity_path)
    membership_at = registration["filings"][0]["observedAt"]
    entry_at = registration["decisionAt"]
    if (file_hash(roster_path) != registration["rosterSha256"]
            or file_hash(registration_path) != identity["registrationSha256"]
            or identity["decisionAt"] != entry_at or identity["scoredIssuers"] != 0):
        raise ValueError("Quote intake requires the frozen, unscored issuer identity inventory")
    if [row[0] for row in identity["rows"]] != list(range(1, len(roster["rows"]) + 1)):
        raise ValueError("Issuer identity rows differ from the holdings roster")
    leads = [row for row in identity["rows"] if row[1] == "primary-symbol-and-class-lead"]
    symbols = {row[4] for row in leads}
    if len(symbols) != len(leads):
        raise ValueError("The original-security symbol leads must be unique")
    sessions = {membership_at.encode(), entry_at.encode()}
    bars, archive_hash = wiki_bars(args.wiki_archive, {symbol.encode(): sessions for symbol in symbols}, False)
    rows = []
    for line, _, (cik,), _, symbol, _ in leads:
        first = bars.get((symbol, membership_at), {}).get("close")
        last = bars.get((symbol, entry_at), {}).get("close")
        status = close_status(roster["rows"][line - 1], first, last)
        rows.append([line, cik, symbol, status, first, last])
    counts = dict(sorted(Counter(row[3] for row in rows).items()))
    result = {
        "role": "two-source-close-leads-before-exchange-and-claim-verification",
        "membershipAt": membership_at, "decisionAt": entry_at,
        "universeRows": len(roster["rows"]), "identityLeadRows": len(leads), "scoredIssuers": 0,
        "inputSha256": {path.name: file_hash(path) for path in (registration_path, roster_path, identity_path)},
        "wikiArchive": {"sha256": archive_hash, "md5": ARCHIVE_MD5, "field": "close"},
        "counts": counts,
        "columns": ["rosterLine", "cik", "symbol", "status", "membershipCloseUSD", "decisionCloseUSD"],
        "rows": rows,
    }
    target = EVIDENCE / "spdr-russell-1000-close-leads-2015.json"
    body = (json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode()
    if args.check:
        if target.read_bytes() != body:
            raise ValueError("Russell closing-price reconciliation differs from evidence")
    else:
        temporary = target.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(target)
    print(json.dumps(counts, indent=2))


if __name__ == "__main__":
    main()
