"""Read and verify the archived, unadjusted Quandl WIKI price table."""

import csv
import hashlib
import math
import struct
import zlib
from zipfile import ZipFile

from v4_sec_archive import file_hash


ARCHIVE_MD5 = "351e06d74790417d90fadbe8ed2b642d"
PREFIX_SHA256 = "0c67952f5e0379d0944c6c9d7f7b1b2b740cf3b04684a70e8ac31060c7eff5c7"
ARCHIVE_END = "2018-03-27"


def wiki_lines(path, prefix):
    if not prefix:
        with ZipFile(path) as archive, archive.open("WIKI_PRICES.csv") as stream:
            yield from stream
        return
    with path.open("rb") as stream:
        signature, _, flags, method, *_, name_size, extra_size = struct.unpack("<4sHHHHHIIIHH", stream.read(30))
        if signature != b"PK\x03\x04" or flags & 1 or method != 8 or stream.read(name_size) != b"WIKI_PRICES.csv":
            raise ValueError("Unexpected WIKI archive prefix header")
        stream.seek(extra_size, 1)
        inflator = zlib.decompressobj(-15)
        tail = b""
        while block := stream.read(1024 * 1024):
            *lines, tail = (tail + inflator.decompress(block)).split(b"\n")
            yield from lines


def wiki_bars(path, requested, prefix):
    sha256 = file_hash(path)
    if prefix:
        if path.stat().st_size != 95_000_000 or sha256 != PREFIX_SHA256:
            raise ValueError("WIKI prefix differs from the verified byte ranges")
    else:
        with path.open("rb") as stream:
            if hashlib.file_digest(stream, "md5").hexdigest() != ARCHIVE_MD5:
                raise ValueError("WIKI archive differs from the published mirror object")
    bars = {}
    lines = wiki_lines(path, prefix)
    header = next(csv.reader([next(lines).decode("utf-8-sig")]))
    if header[:2] != ["ticker", "date"] or not {"close", "adj_close", "split_ratio"}.issubset(header):
        raise ValueError("Unexpected WIKI column names")
    for line in lines:
        ticker, session, _ = line.split(b",", 2)
        if ticker not in requested or session not in requested[ticker]:
            continue
        raw = dict(zip(header, next(csv.reader([line.decode("ascii")], strict=True)), strict=True))
        record = {field: float(raw[field]) for field in ("open", "high", "low", "close", "adj_close", "volume", "split_ratio")}
        if not all(math.isfinite(value) and value > 0 for value in record.values()):
            raise ValueError(f"Invalid WIKI bar: {ticker!r} {session!r}")
        if not (record["low"] <= min(record["open"], record["close"]) <= max(record["open"], record["close"]) <= record["high"]):
            raise ValueError(f"Inconsistent WIKI bar: {ticker!r} {session!r}")
        key = raw["ticker"], raw["date"]
        if key in bars:
            raise ValueError(f"Duplicate WIKI observation: {key}")
        bars[key] = record
    return bars, sha256
