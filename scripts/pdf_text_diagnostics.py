#!/usr/bin/env python3
"""Collect non-destructive PDF text diagnostics with PyMuPDF.

Known Persian extraction failures are reported, not silently normalized or
treated as a passing acceptance result. The script only fails for missing/
invalid PDFs or loss of the basic page/Latin smoke checks.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import unicodedata
from pathlib import Path

import pymupdf


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def inspect_pdf(path: Path, tokens: list[str]) -> dict:
    document = pymupdf.open(path)
    page_text = [page.get_text("text", sort=False) for page in document]
    raw_text = "\n".join(page_text)
    normalized_text = unicodedata.normalize("NFKC", raw_text)
    whitespace_compacted_text = re.sub(r"\s+", "", normalized_text)

    raw_matches = [token for token in tokens if token in raw_text]
    normalized_matches = [
        token for token in tokens
        if unicodedata.normalize("NFKC", token) in normalized_text
    ]
    compact_matches = [
        token for token in tokens
        if re.sub(r"\s+", "", unicodedata.normalize("NFKC", token))
        in whitespace_compacted_text
    ]

    return {
        "file": path.name,
        "sha256": sha256(path),
        "page_count": len(document),
        "character_count": len(raw_text),
        "zwnj_u200c_count": raw_text.count("\u200c"),
        "raw_token_matches": raw_matches,
        "raw_token_missing": [token for token in tokens if token not in raw_text],
        "nfkc_token_matches": normalized_matches,
        "whitespace_compacted_matches": compact_matches,
        "latin_smoke": {
            "FS-2026-0042": raw_text.count("FS-2026-0042"),
            "buyer@example.com": raw_text.count("buyer@example.com"),
            "ROW-060": raw_text.count("ROW-060"),
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--corpus", required=True, type=Path)
    parser.add_argument("--pdf", required=True, action="append", type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()

    corpus = json.loads(args.corpus.read_text(encoding="utf-8"))
    tokens = []
    for fixture in corpus.get("fixtures", []):
        tokens.extend(fixture.get("requiredTokens", []))
    tokens = list(dict.fromkeys(tokens))

    results = [inspect_pdf(path, tokens) for path in args.pdf]
    report = {
        "tool": "PyMuPDF",
        "tool_version": pymupdf.VersionBind,
        "comparison_policy": {
            "raw_text": "Acceptance evidence; no normalization.",
            "nfkc": "Diagnostic only; not an acceptance pass.",
            "whitespace_compacted": "Diagnostic only; not an acceptance pass.",
        },
        "expected_tokens": tokens,
        "results": results,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))

    # Fail only if the basic PDF pipeline itself is broken. Persian text
    # failures remain explicit in the report and are tracked as acceptance gaps.
    for result in results:
        smoke = result["latin_smoke"]
        if result["page_count"] < 2 or not smoke["ROW-060"]:
            return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
