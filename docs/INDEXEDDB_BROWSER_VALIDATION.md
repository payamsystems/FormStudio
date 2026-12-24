# Real Browser IndexedDB Validation

**Status:** Chromium browser checks passed in Draft PR #23. This is the first real-browser acceptance slice, not full cross-browser or durability certification.

## Automated checks

The focused workflow `.github/workflows/indexeddb-browser.yml` installs Chromium and runs only `tests/indexeddb-storage.spec.ts`, avoiding the separate Qt/PDF diagnostic pipeline.

Core Contracts CI run #104 passed TypeScript build, all 62 core/adapter tests and dependency-boundary checks on code commit `22e373ac3ac7902a3cf625da11bcc891fba57add`.

IndexedDB Browser Validation run #2 passed both Chromium tests (2/2):
1. Create a workspace, close the adapter, reload the browser page, reopen the same IndexedDB database and verify the workspace and health response.
2. Cause a second-store revision insert conflict and verify the earlier record write is rolled back; then issue two concurrent revision appends with the same expected revision and verify exactly one compare-and-swap succeeds.

Run links:
- [IndexedDB Browser Validation #2](https://github.com/payamsystems/FormStudio/actions/runs/51586695539)
- [Core Contracts #104](https://github.com/payamsystems/FormStudio/actions/runs/51586695542)

## What this proves

- The adapter module loads through the actual Vite-served PWA module graph in Chromium.
- IndexedDB records survive a page reload and closing/reopening a database connection in the same browser profile.
- Chromium enforces the adapter's multi-store atomic rollback and serialized compare-and-swap behavior under the tested scenarios.

## What this does not prove

- Persistence across a full browser process restart or operating-system restart.
- Behavior under quota exhaustion, storage eviction, private browsing or user-cleared site data.
- Persistent-storage permission behavior or actual disk flush guarantees.
- Firefox/WebKit compatibility.
- SQLite/Tauri adapter behavior, consistent backup snapshots or atomic restore.

These remain explicit release gates. fake-indexeddb tests remain useful for fast API-level coverage but are not a substitute for real-browser tests.
