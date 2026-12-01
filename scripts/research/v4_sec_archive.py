"""Read and verify archived SEC data used by the continuation study."""

import gzip
import hashlib
import json
import re
from pathlib import Path


EVIDENCE = Path(__file__).resolve().parent / "v4-evidence"
REVISION = "10990903244941e14a354db9882057f32968a2a7"


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def read_json(path):
    if path.suffix == ".gz":
        return json.loads(gzip.decompress(path.read_bytes()))
    return json.loads(path.read_text(encoding="utf-8"))


def archived_shards(cache, source, folder, count):
    listing = read_json(cache / f"{source}-file-list.json")
    by_path = {item["path"]: item for item in listing}
    if len(listing) != count or len(by_path) != count or any(
        not re.fullmatch(rf"{re.escape(folder)}/part-[0-9]{{5}}\.parquet", address) for address in by_path
    ):
        raise ValueError(f"Unexpected {source} shard set")
    paths, hashes = [], {}
    for address, item in sorted(by_path.items()):
        name = Path(address).name
        path = cache / f"{source}-{name}"
        if not path.is_file() or path.stat().st_size != item["size"]:
            raise ValueError(f"Missing or incomplete {source} shard: {path.name}")
        digest = file_hash(path)
        if digest != item["lfs"]["oid"]:
            raise ValueError(f"{source} shard hash differs: {path.name}")
        paths.append(str(path))
        hashes[name] = digest
    return paths, hashes
