# Changelog

## Unreleased

### Features

* **Feedback loop for blocked and rejected work** — `work_block` accepts an optional structured question; answering it, a human reject, or an agent review `fail` re-dispatches the original session with the feedback. Review fail rejects as a system actor. After 3 attempts the open task is assigned to a human for a decision. Only a human accept still moves a task to `done`.

## 0.1.1 (2026-12-30)

### Bug Fixes

* **Start a new session with a workspace-bound task** — a task created from a DSH workspace carries both `workspaceId` and `cwd`; the dispatcher now passes `workspaceId` alone (falling back to `cwd` only when no workspace is set), matching `sessionController.create`'s contract that accepts one location selector, not both. Previously `Run in new session` failed with `session_create_failed` for workspace-bound tasks.

### Verification

* `npm test` — 166/166 passed; the dispatcher and Host tests now use a fake controller that rejects requests carrying both `workspaceId` and `cwd`.
* Re-ran in DSH 0.4.1-alpha.1 Desktop: the workspace-bound task `查看机器 cpu / mem 使用` started in Session `session-e8812fe5-23c6-4cb9-84ef-1d071355e1df` and reached `review` with evidence.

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