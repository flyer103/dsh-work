# Changelog

## Unreleased

### Features

* **Feedback loop for blocked and rejected work** — `work_block` accepts an optional structured question; answering it, a human reject, or an agent review `fail` re-dispatches the original session with the feedback. Review fail rejects as a system actor. After 3 attempts the open task is assigned to a human for a decision. Only a human accept still moves a task to `done`.

## [0.2.2](https://github.com/flyer103/dsh-work/compare/v0.2.1...v0.2.2) (2027-01-02)


### Bug Fixes

* **dsh-work:** activate under Cordis 4.3 and adopt shared dsh-plugin-ci v1.1 ([#14](https://github.com/flyer103/dsh-work/issues/14)) ([cfbc1f6](https://github.com/flyer103/dsh-work/commit/cfbc1f61616fcdd886bf7dcd8f70207acb8266b9))

## [0.2.1](https://github.com/flyer103/dsh-work/compare/v0.2.0...v0.2.1) (2027-01-01)


### Bug Fixes

* use an npm-valid bin path for the conformance CLI ([d9758cb](https://github.com/flyer103/dsh-work/commit/d9758cb0bf6c7b8822951e3e9b34fbc1d988f63e))
* use an npm-valid bin path for the conformance CLI ([e2cf5dd](https://github.com/flyer103/dsh-work/commit/e2cf5ddc46f2c4ff9c500800664d338ff6d230b2))

## [0.2.0](https://github.com/flyer103/dsh-work/compare/v0.1.1...v0.2.0) (2026-12-31)


### Features

* add CLI agent pool, discovery, and environments ([#4](https://github.com/flyer103/dsh-work/issues/4)) ([24833f2](https://github.com/flyer103/dsh-work/commit/24833f24b493ba40836db3402fd647a0b601282c))
* add update-task capability ([#3](https://github.com/flyer103/dsh-work/issues/3)) ([f3f01bb](https://github.com/flyer103/dsh-work/commit/f3f01bb9fcac0791c310dab87efff63179bd22b1))
* **ui:** fix blocked-question actions and detail section order ([#8](https://github.com/flyer103/dsh-work/issues/8)) ([921bfb3](https://github.com/flyer103/dsh-work/commit/921bfb3c665d1891fbf1831619b2d8f87a15a206))
* **ui:** redesign Work board interaction with HIG layout ([#1](https://github.com/flyer103/dsh-work/issues/1)) ([8976d0e](https://github.com/flyer103/dsh-work/commit/8976d0e046c3909a5062cde48a9d0f317684d554))
* **ui:** render task markdown and improve card readability ([#7](https://github.com/flyer103/dsh-work/issues/7)) ([bbe598a](https://github.com/flyer103/dsh-work/commit/bbe598aad59335596019492cc66e6140cec5142f))


### Bug Fixes

* **ui:** keep the settings page scrollable for long agent lists ([#5](https://github.com/flyer103/dsh-work/issues/5)) ([c537728](https://github.com/flyer103/dsh-work/commit/c5377284019ba8a0db75c18c3bf541fcd24ce222))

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
