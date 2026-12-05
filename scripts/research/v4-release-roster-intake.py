import argparse
import hashlib
import html
import json
from pathlib import Path
import re


here = Path(__file__).resolve().parent
anchors = {
    "2015-09-30": r"SPDR Russell 1000 ETF<BR>\s*SCHEDULE OF INVESTMENTS",
    "2015-12-31": r'<A NAME="toc219531_47"></A>SPDR Russell 1000 ETF',
}


def clean(markup):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", " ", markup)).split())


def stock_table(cache, spec):
    date = spec["observedAt"]
    index = (cache / f'{spec["accession"]}-index.htm').read_text(encoding="utf-8")
    accepted = re.search(r'>Accepted</div>\s*<div class="info">([^<]+)', index)[1]
    observed = re.search(r'>Period of Report</div>\s*<div class="info">([^<]+)', index)[1]
    assert accepted == spec["acceptedEastern"] and observed == date, spec["accession"]
    data = (cache / f"spdr-series-{date}.html").read_bytes()
    document = data.decode("latin-1")
    assert re.search(r"</HTML>\s*</TEXT>\s*</DOCUMENT>\s*$", document, re.I), date
    start = re.search(anchors[date], document, re.I).end()
    rows = []
    total = None
    opened = False
    sector = None
    reading_total = False
    for row in re.finditer(r"<TR\b[^>]*>(.*?)</TR>", document[start:], re.I | re.S):
        cells = [clean(match) for match in re.findall(r"<TD\b[^>]*>(.*?)</TD>", row[1], re.I | re.S)]
        cells = [value for value in cells if value and value != "$"]
        if not cells:
            continue
        label = cells[0]
        if not opened:
            opened = bool(re.match(r"^COMMON STOCKS\s+[—–-]", label, re.I))
            continue
        amounts = [int(value.replace(",", "")) for value in cells[1:] if re.fullmatch(r"[\d,]+", value)]
        if reading_total or label.upper().startswith("TOTAL COMMON STOCKS"):
            if amounts:
                total = amounts[-1]
                break
            reading_total = True
            continue
        if not amounts:
            heading = re.fullmatch(r"(.+?)\s+[—–-]\s+\d+(?:\.\d+)?%", label)
            if heading:
                sector = heading[1]
        if len(amounts) == 2:
            rows.append([label, *amounts, sector])
    assert len(rows) == spec["commonStockRows"], (date, len(rows))
    assert sum(row[2] for row in rows) == total == spec["totalCommonStockUSD"], (date, total)
    assert all(name and shares > 0 and value >= 0 and industry for name, shares, value, industry in rows)
    return rows


def security_key(name):
    return re.sub(r"(?:\s*\([a-z]\))+$", "", name, flags=re.I).casefold()


def main():
    parser = argparse.ArgumentParser(description="Reconcile the frozen Russell 1000 source roster and quote leads.")
    parser.add_argument("filings", type=Path, help="Directory containing the two filing documents and indexes")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    registration = json.loads((here / "v4-release-roster-registration-2015.json").read_bytes())
    membership, quote = registration["filings"]
    assert membership["acceptedEastern"] < registration["decisionAt"] < quote["acceptedEastern"]
    members = stock_table(args.filings, membership)
    quotes = stock_table(args.filings, quote)
    quote_by_name = {security_key(row[0]): row for row in quotes}
    assert len(quote_by_name) == len(quotes)
    rows = []
    for name, shares, value, industry in members:
        quote_row = quote_by_name.get(security_key(name))
        rows.append([name, industry, shares, value, *(quote_row[:3] if quote_row else [None] * 3)])
    assert len({security_key(row[0]) for row in members}) == len(members)
    matched = sum(row[4] is not None for row in rows)
    result = {
        "role": "public-filing-roster-and-unverified-quote-leads",
        "decisionAt": registration["decisionAt"],
        "columns": ["securityName", "industry", "membershipShares", "membershipValueUSD",
                    "quoteSecurityName", "quoteShares", "quoteValueUSD"],
        "matchedQuoteNames": matched,
        "unmatchedQuoteNames": len(rows) - matched,
        "rows": rows,
    }
    target = here / registration["rosterFile"]
    body = (json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    assert hashlib.sha256(body).hexdigest() == registration["rosterSha256"], "The normalized roster differs from registration"
    if args.check:
        assert target.read_bytes() == body, "The registered fund roster differs from the filing extraction"
    else:
        temporary = target.with_suffix(".tmp")
        temporary.write_bytes(body)
        temporary.replace(target)
    print(f"{len(rows)} member securities, {matched} exact-name quote leads, {len(rows) - matched} unmatched")


if __name__ == "__main__":
    main()
