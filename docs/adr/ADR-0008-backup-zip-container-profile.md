# ADR-0008: Constrained ZIP64 Container Profile for Backups

- **Status:** Accepted for the 0.1.0 container implementation; encryption remains deferred.
- **Date:** 2026-12-25
- **Related:** ADR-0007, Backup Manifest 0.1.0, Draft PR #21.

## Context

ADR-0007 defined a logical backup manifest and an all-or-nothing restore target, but intentionally left the physical container undecided. The container processes untrusted bytes and must reject ambiguous archives, path tricks, resource exhaustion and unsupported features before the storage layer sees any payload.

## Decision

Adopt a deliberately narrow single-disk ZIP64 profile for Backup Package 0.1.0:

1. One root entry named `manifest.json`, followed by exactly the payload entries declared by that manifest. No extra entries.
2. UTF-8 ZIP filenames; package paths are ASCII-only, normalized relative paths using forward slashes.
3. ZIP64 structures are supported. Split/multi-disk archives are rejected.
4. Only ZIP STORE compression method 0 is accepted. No DEFLATE, Deflate64 or other compression methods in 0.1.0. This avoids decompression expansion bombs and keeps the read path simple and predictable. The trade-off is larger backup files.
5. Encryption is not accepted in 0.1.0. The archive is not confidential; SHA-256 is integrity checking only, not authenticity.
6. No directory entries, symlinks, executable entries or special filesystem objects.
7. Reader uses strict parsing, ambiguity checks, strict filename validation, strict local-header/central-directory agreement, CRC-32 verification and overlap checks.
8. Reject duplicate paths and paths colliding after NFC normalization and case folding. Reject absolute paths, traversal, backslashes, empty/dot segments, Windows drive/ADS colons, reserved Windows device names, and trailing dot/space segments.
9. Enforce maximum archive bytes, entry count, per-entry uncompressed bytes, total uncompressed bytes and manifest bytes before content is accepted. Extract sequentially, not concurrently.
10. Validate the manifest and SHA-256 of every payload before handing the package to a restore target.

## Library choice

Use `@zip.js/zip.js` 2.28.0, pinned exactly, as the ZIP reader/writer adapter. It supports browser and Node runtimes, ZIP64, strict filename validation, archive ambiguity checks, central-directory metadata and CRC-32 checks. Its documentation explicitly warns that untrusted ZIP entries can declare misleading uncompressed sizes and that in-memory writers can allocate based on those declarations; therefore the adapter checks metadata and applies configured limits before reading entries, and does not use a whole-entry decompression allocation for compressed content because compressed entries are not accepted.

The earlier fflate review found its streaming unzip relies on scanning magic signatures for data-descriptor entries, does not validate ZIP footers, may not report some corrupt/truncated archives, and its streaming writer does not emit ZIP64. It is not selected for this security-sensitive container.

## Consequences

- 0.1.0 backups trade smaller compressed files for a smaller attack surface and simpler cross-platform behavior.
- Future compression support requires a new profile version, explicit expansion-ratio/actual-output limits, decompression-bomb tests and compatibility review.
- Encryption and key recovery require a separate threat-model/security ADR. Do not add a password option without a recovery design.
- The package codec does not itself restore a workspace. A durable adapter must still provide consistent snapshots and atomic restore staging/commit.
- No authenticity/signature or confidentiality guarantee is provided.

## Validation gates

The ZIP codec suite must verify round-trip of manifest and exact binary bytes, reject truncated/non-ZIP input, reject unsafe paths and collisions, reject unsupported compression/encryption/special entries, enforce archive and payload limits, and verify CRC-32 and manifest SHA-256. End-to-end restore tests remain blocked on a production storage adapter.
