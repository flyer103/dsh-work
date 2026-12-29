# Changelog

## 0.1.0 (2026-12-29)

### Features

* **Work Board Protocol v0.1** — Task / Run / Lease / Event / Evidence model, explicit worker terminal contract, human-only acceptance, lease expiry and fencing, dependencies, CAS revisions, event history, artifacts, and JSON Schemas.
* **Conformance suite** — adapter-driven 15-check suite and CLI for validating any implementation, plus an in-memory reference board.
* **Reference DSH plugin `@flyer103/dsh-work`** — local DSH worker lane (new or existing Session), nine `work_*` agent tools, durable JSON ledger, lease sweeper, guarded HTTP routes, and a Work board sidebar/main panel with human accept/reject, evidence and artifacts.

### Verification

* `npm run check`, `npm test` (165 tests) and `npm run test:conformance -- --reference` (15/15) passed.
* Installed into DSH 0.4.1-alpha.1 Desktop and verified a real round trip through the UI: task → new Session → worker heartbeat/complete → review → human accept → done.

### Notes

* v0.1 is single-Host, single-writer and JSON-ledger backed; multi-user auth, remote workers, multi-host boards, worktrees and automatic dispatch are outside this release.
* npm publication is manual; GitHub Releases are managed by Release Please.
