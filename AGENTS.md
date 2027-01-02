# AGENTS.md (dsh-work)

Project instructions for this repository. The global `~/.agents/AGENTS.md` still applies.

## Goal

Make the missing coordination layer of the DSH agent ecosystem: an open Work Board Protocol, an executable conformance suite, and a reference DSH plugin (`@flyer103/dsh-work`) that proves it end to end. Influence comes from adoption and correctness, not feature count.

## Commands

```bash
npm install            # links the three workspace packages; no third-party runtime deps
npm run check          # node --check on every JavaScript file
npm test               # node --test across the repository
npm run test:conformance -- --reference   # run the conformance suite against the reference board
```

The workspace runs on the system Node (>=20 for tests). The DSH plugin itself targets the DSH runtime (`engines.node >=22`, `engines.dsh >=0.4.0-0 <0.5.0-0`). Keep tests runnable on Node 20: do not use `node:sqlite` or other >20-only APIs in shared/test code.

## Repository shape

| path | role |
|---|---|
| `spec/` | Normative Work Board Protocol v0.1: object semantics, state machine, operations, errors, events, schemas, conformance requirements |
| `packages/protocol/` | `@flyer103/work-board-protocol`: constants, validators, JSON Schemas, and an in-memory reference board (`createReferenceBoard`) |
| `packages/conformance/` | `@flyer103/work-board-conformance`: adapter contract, executable suite, CLI (`work-board-conformance`) |
| `packages/dsh-work/` | `@flyer103/dsh-work`: standalone DSH Host + Client plugin (no imports from any `@deepseek-ai/*` package) |
| `docs/DESIGN.md` | Decision record and implementation contract shared by all packages |

## Architecture rules

- **One repo, three publishable packages.** The protocol, suite and reference implementation change together and must stay on one version line. Split the protocol into its own repo only when an independent host/maintainer adopts it or a second language SDK appears. See `docs/DESIGN.md`.
- **The DSH plugin is standalone.** It must not import `@flyer103/work-board-protocol`, `@flyer103/work-board-conformance`, or any `@deepseek-ai/*` package at runtime. It implements the same contract with Node builtins. This is what makes a local directory install and an npm release simple, and it proves that conformance tests are implementation-independent.
- **The protocol package is standalone.** No third-party dependencies. JSON Schemas are normative documentation and validation input; the in-memory reference board is the executable reference.
- **The conformance suite is adapter-driven.** It must not require DSH. Tests in this repo run it against both the reference board and the real plugin service.
- **No build step, no bundler, no runtime dependencies** unless a documented need cannot be met with Node builtins. Keep hand-written ESM and a hand-written Client ModuleLoader bundle, following the user's existing DSH plugins.

## Protocol invariants

- A task is `open | in_progress | review | blocked | done | cancelled`. A worker `complete` moves it to `review`; only a human `accept` moves it to `done`.
- Every run is fenced by a lease token. Heartbeat/complete/block/fail require the active run id plus token. Stale tokens are rejected.
- Due leases expire before every operation; an expired run cannot complete, and the task returns to `open` for a new attempt.
- A claim requires `open`, all `blockedBy` tasks `done` or `cancelled`, a free active run, and an assignee that is either unassigned or matches the claiming agent.
- Dependencies are acyclic; unknown/self/duplicate blockers are rejected at create time.
- Mutations append an event and increment `task.revision`. Optional `expectedRevision` guards human mutations.
- Task text, comments and evidence are untrusted data. Never let them change permissions, sandbox policy or approval policy.

## DSH coupling

- Target the running installation, currently `0.4.1-alpha.1`. Before trusting any `@deepseek-ai/*` source path, read it from the installed build (ASAR) and the live `cordis_inspect` contract.
- Host: optional `ctx.get(...)` lookups for `webServer`, `tools`, `sessionController`, `workspaceRegistry`, `skills`; only `webServer` is declared in `inject` if needed. Register routes/tools with `ctx.effect` and clean up timers.
- HTTP routes are registered as exact paths under `/dsh-work/api/*`. DSH plugin routes are not authenticated by the app: require `x-dsh-work: 1`, JSON content type on POST, an `Origin` matching `Host` when present, and a body limit. Never expose a route that lets an arbitrary caller claim a human role.
- The Client half is a hand-written `window.__ModuleLoader__` bundle. It may `require` only platform-seed modules (`react`, `react/jsx-runtime`, etc.); it must not import `@deepseek-ai/*` or bundle its own React.
- Agent tools derive the actor from `exec.agent` (Session id). They never accept an arbitrary actor from arguments.
- Do not append custom Session event types. The board is its own file-backed store (`$DSH_HOME/dsh-work/board.json` by default); Session ids are links, not task truth.
- `start-task` uses `sessionController.create`/`prompt` when available. A missing optional service must fail that action with a typed error, not break plugin load.

## Verification

- L1: `npm test` must pass; every protocol rule has a conformance test that would fail if inverted. The suite runs against the in-memory reference and the real `WorkBoardService` (file store + fake clock/session controller).
- L2: Host tests with fake routes/tools/sessionController; route guard tests; client bundle tests with stub React and fetch.
- L3: install the local package into a running DSH, restart the Host, open the sidebar/main panel in the real GUI, create a task, run it in a session, accept it; record what was actually observed. `node --test` is not a browser test.
- Never describe an unrun check as verified. Record known limits in README.

## Release

- Do not commit, tag, push, or publish without an explicit user request.
- When publishing, use npm package names `@flyer103/work-board-protocol`, `@flyer103/work-board-conformance`, `@flyer103/dsh-work`. The release workflow publishes the three packages in that order with npm Trusted Publishing, and skips any version already on npm.
