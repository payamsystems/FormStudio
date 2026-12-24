# ADR-0008: Strict Store-Only ZIP Backup Container

- **Status:** Accepted for the 0.1.0 portable container profile; implementation CI passed (run #89).
- **Date:** 2026-12-24
- **Related:** ADR-0007, Backup Manifest 0.1.0

## Context

ADR-0007 defined a logical backup manifest and atomic restore contract but deferred the archive format. A general-purpose ZIP reader can expose the application to path traversal, duplicate names, symlinks, decompression bombs, ZIP64 edge cases and ambiguous metadata. The first implementation needs a small, auditable and browser-compatible container that preserves arbitrary asset bytes.

## Decision

Adopt a deliberately restricted ZIP profile implemented by `ZipStoreBackupPackageCodec`:

1. ZIP Store method only (method 0); no compression, encryption, data descriptors or ZIP64.
2. Exactly one `manifest.json`, first in the archive; payload files follow in deterministic path order.
3. ASCII normalized relative paths only; reject absolute paths, backslashes, empty, dot and dot-dot segments, duplicates and reserved manifest path.
4. No extra fields, comments, multi-disk records, trailing data, symlinks, directories, device attributes or filesystem permissions.
5. Fixed timestamp 1980-01-01; filesystem metadata is never restored.
6. Central and local headers must match; local records must be contiguous and end at the central directory.
7. Verify CRC-32 for all entries, including the manifest, then validate each payload SHA-256 against the manifest.
8. Enforce archive, manifest, per-entry, total-payload and entry-count limits before copying payload data.
9. Canonicalize JSON object keys and sort manifest/payload entries by ASCII path for stable output.
9. Codec operates on byte arrays and never extracts archive paths to the filesystem.

Recommended default ceilings are 64 MiB per payload, 256 MiB total payload, 10,000 payload entries, 4 MiB manifest and 300 MiB archive. Hosts may lower these values according to available memory and storage.

Core Contracts CI run #89 passed on code commit `64fca79af8bb2fb3128ad1766e44ba81cf52a804`: TypeScript build, Document Model 7/7, Workspace 7/7, Template 9/9, Record 6/6, Storage 6/6, Backup 5/5, ZIP codec 9/9 and core dependency-boundary check. Run #84 initially exposed Node 22 strip-only incompatibility with parameter properties; this was corrected before the passing run.

## Why Store-only

The initial workload includes PDFs, images and other already-compressed assets. Compression would add CPU cost and a decompression attack surface without reliably reducing those payloads. Store-only also makes preflight size checks exact and avoids decompression bombs.

## Library review

The Context7 review of fflate 0.8.3 documentation/source found that its synchronous `unzipSync` parser does not verify ZIP CRC-32 before returning entry bytes. It does expose filters for size and compression metadata, but the project requires an explicit CRC check and a stricter no-extraction profile. The initial codec therefore uses a small ZIP Store subset with direct local/central-header validation rather than adopting a general-purpose extractor. This is a scope-limited format implementation, not a general ZIP library.

## Consequences

- Standard ZIP tools can open the archive, but this profile rejects many otherwise valid ZIP features.
- ZIP interoperability must be tested with common desktop archive tools and browser-generated packages before release.
- CRC-32 is corruption detection, not authenticity. SHA-256 is integrity against the manifest, not authenticity either.
- No encryption, signatures, key recovery, production storage adapter or end-to-end restore is included.
- Limits are configurable and must be adapted to PWA/browser memory constraints and desktop capabilities.

## Alternatives considered

- **General-purpose ZIP with DEFLATE:** deferred due to broader parser and decompression attack surface.
- **fflate unzipSync:** not selected because the reviewed synchronous parser does not verify CRC-32; a filter alone does not provide the required complete profile enforcement.
- **Custom binary container:** rejected for now because a constrained ZIP remains inspectable and interoperable with existing archive tools.
