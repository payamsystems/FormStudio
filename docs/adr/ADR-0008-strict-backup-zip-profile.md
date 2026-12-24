# ADR-0008: Strict ZIP Container Profile for Backup 0.1.0

- **Status:** Accepted for the unencrypted ZIP container profile; encryption is deferred to ADR-0009.
- **Date:** 2026-12-24
- **Implementation:** Draft PR #21

## Context

Backup Manifest 0.1.0 is a logical manifest. A concrete container is required for portable export/import. ZIP is widely supported across desktop and browser environments, but permissive extraction can introduce path traversal, ambiguous entries, symlinks, CRC corruption and decompression/resource exhaustion risks.

## Decision

1. Use a single-volume ZIP archive with one root-level `manifest.json` plus one payload entry for each manifest descriptor.
2. ZIP entry names must be normalized relative ASCII paths. Reject absolute paths, backslashes, empty, dot and dot-dot segments, trailing-dot segments, reserved Windows device names, duplicate paths, case-fold collisions, and any payload path colliding with `manifest.json`.
3. Reject directories, symlinks, executable entries, encrypted entries, unsupported compression methods and multi-volume entries. Only STORE (0) and DEFLATE (8) are accepted.
4. Require strict ZIP parsing: no ambiguous archive layout, duplicate names, appended data, local/central header mismatch, overlapping entry data, or mismatched local filenames.
5. Verify CRC-32 for every extracted entry. Verify SHA-256 separately against the manifest after decoding; CRC-32 is corruption detection, not authenticity.
6. Read the manifest first, validate its schema and supported version, compare exact archive entry names/counts/sizes, and only then extract payload entries sequentially.
7. Enforce compressed archive size, manifest size, per-entry uncompressed size, total uncompressed size, entry count and compression-ratio limits before allocating extraction buffers.
8. Do not write archive paths directly to a filesystem. The codec returns in-memory payload bytes; platform adapters own safe staging and atomic commit.
9. ZIP64 is not needed for the initial profile because explicit size limits keep archives below 256 MiB. Multi-disk/split archives are rejected.
10. No ZIP encryption is enabled in 0.1.0. Confidentiality, password UX, KDF parameters, key recovery and authentication require a separate threat-model ADR. A plaintext archive must not be described as encrypted or confidential.

## Implementation notes

The selected implementation is `@zip.js/zip.js` 2.28.0 (BSD-3-Clause), which supports browsers and Node.js and exposes strict reader options, CRC verification, symlink/executable metadata and streaming APIs. The current bounded implementation uses in-memory byte readers/writers and rejects oversized input before parsing. It checks declared uncompressed sizes before allocating each bounded output buffer and extracts one entry at a time.

The library documentation warns that ZIP-declared sizes are untrusted and may expand substantially; the implementation therefore applies explicit archive/entry/total/ratio caps. CRC validation must be explicitly enabled.

## Consequences and limitations

- The archive format is now specified for 0.1.0 and can be round-trip tested independently of a storage adapter.
- The initial codec is bounded in-memory, not a streaming-to-disk implementation. PWA quota and desktop large-file handling remain adapter/platform concerns.
- SHA-256 manifest validation is still required after decoding. CRC-32 does not prove authenticity or protect against an attacker who can rewrite both data and manifest.
- Encryption, key recovery, digital signatures, publisher trust, incremental backup, crash-safe filesystem export and full storage restore remain open.
