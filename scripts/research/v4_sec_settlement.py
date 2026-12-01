"""Read SEC settlement data and compare published closing prices."""

import csv
import io
import re
from decimal import Decimal
from zipfile import ZipFile


def read_settlement(path, tickers):
    expected = ("SETTLEMENT DATE", "CUSIP", "SYMBOL", "QUANTITY (FAILS)", "DESCRIPTION", "PRICE")
    with ZipFile(path) as archive:
        member = path.stem + ".txt"
        with io.TextIOWrapper(archive.open(member), encoding="utf-8-sig", errors="replace", newline="") as stream:
            reader = csv.DictReader(stream, delimiter="|")
            if tuple(reader.fieldnames) != expected:
                raise ValueError("Unexpected SEC settlement data schema")
            actual_count = 0
            declared_count = None
            for row in reader:
                if row["SYMBOL"] is None:
                    trailer = row["SETTLEMENT DATE"]
                    if match := re.fullmatch(r"Trailer record count ([0-9]+)", trailer):
                        declared_count = int(match[1])
                    elif not re.fullmatch(r"Trailer total quantity of shares [0-9]+", trailer):
                        raise ValueError("Malformed SEC settlement record")
                    continue
                actual_count += 1
                ticker = row["SYMBOL"].strip()
                if ticker not in tickers:
                    continue
                session, cusip = row["SETTLEMENT DATE"], row["CUSIP"]
                if not re.fullmatch(r"[0-9]{8}", session) or not re.fullmatch(r"[A-Z0-9]{9}", cusip):
                    raise ValueError(f"Malformed historical record for {ticker}")
                price = row["PRICE"].strip()
                yield {"ticker": ticker, "settlementDate": session, "cusip": cusip, "description": row["DESCRIPTION"].strip(),
                       "previousCloseUSD": float(Decimal(price)) if price and price != "." else None, "archive": path.name}
            if actual_count != declared_count:
                raise ValueError("SEC settlement record count differs from the trailer")


def same_price(first, second):
    return second is not None and abs(first - second) < 0.005
