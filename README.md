# dsh-work

Open **Work Board Protocol v0.1**, an executable **conformance suite**, and a **reference DSH plugin** that together fill the missing coordination layer between independent agent sessions, harnesses and hosts.

> A task is not a todo item. It has a lease, an attempt, evidence, and a human decision. `idle` is not `done`.

English | [中文](README.zh.md)

[![CI](https://github.com/flyer103/dsh-work/actions/workflows/test.yml/badge.svg)](https://github.com/flyer103/dsh-work/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/flyer103/dsh-work)](https://github.com/flyer103/dsh-work/releases)
[![npm](https://img.shields.io/npm/v/@flyer103/dsh-work)](https://www.npmjs.com/package/@flyer103/dsh-work)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## Why this exists

DSH already ships meaningful pieces: Agent Teams is a shared task DAG inside one subagent tree, Timeline is a session-local plan, Goals drive same-session continuation, and Schedule delivers prompts on a timer. Third-party board plugins each invent their own task, claim and wake semantics. None of these is a shared, testable contract for **cross-session** work.

`dsh-work` specifies that contract and proves it end to end:

- **Task / Run / Lease / Event / Evidence** — durable state, not an agent's self-report.
- **Explicit terminal contract** — a worker `complete` moves a task to `review`; only a human `accept` moves it to `done`.
- **Leases and fencing** — heartbeat, expiry, stale-token rejection; an expired worker cannot overwrite a newer attempt.
- **Dependencies, CAS revisions, event history, artifacts** — the operational details that make a board trustworthy.
- **An adapter-driven conformance suite** — any implementation that passes all checks can claim compatibility.

The reference plugin runs a local DSH worker lane: a task can be started in a new or existing Session, the worker receives the lease token, and the board waits for the worker's explicit `work_complete`/`work_block`/`work_fail` call. A human accepts the evidence.

## Repository layout: one repo, three packages

| Path | Package | Role |
|---|---|---|
| [`spec/`](spec/work-board-protocol.md) | — | Normative Work Board Protocol v0.1 |
| [`packages/protocol/`](packages/protocol/README.md) | `@flyer103/work-board-protocol` | Constants, validators, JSON Schemas, in-memory reference board |
| [`packages/conformance/`](packages/conformance/README.md) | `@flyer103/work-board-conformance` | Adapter contract, 16-check suite, CLI |
| [`packages/dsh-work/`](packages/dsh-work/README.md) | `@flyer103/dsh-work` | Standalone DSH Host + Client plugin |

**Decision:** one repository for now, three independently publishable npm packages.

- The protocol, its suite and the reference implementation are one product with one version line. Moving them together avoids cross-repo drift while the contract is still v0.1.
- The conformance package depends on the protocol package (workspace dependency); the DSH plugin deliberately does **not** import either. It is a self-contained directory install that proves conformance is implementation-independent.
- Split the protocol into its own repository only when a second independent host maintains a compatible implementation, or when a second language SDK appears. The plugin already has no import coupling, so that split is mechanical. Do not create one repo per npm package today.

See [`docs/DESIGN.md`](docs/DESIGN.md) for the full decision record and shared contract.

## Quick start

Requirements: Node >= 20 for the tests (Node 22/24 recommended), zero third-party runtime dependencies, no build step.

```bash
npm install          # links the three workspace packages
npm run check        # node --check every JavaScript file
npm test             # protocol, conformance, plugin Host and Client tests
npm run test:conformance -- --reference
```

Run the conformance suite against any implementation:

```bash
npx work-board-conformance --adapter ./my-board-adapter.mjs --json
```

The adapter interface and all 16 checks are in the [spec](spec/work-board-protocol.md) and [`packages/conformance`](packages/conformance/README.md).

## Reference plugin: `@flyer103/dsh-work`

Install from npm into the DSH profile you run:

```bash
dsh plugin --profile desktop add @flyer103/dsh-work
```

Or install this checkout directly:

```bash
dsh plugin --profile desktop add link:/absolute/path/to/dsh-work/packages/dsh-work
```

Restart DSH after adding the bundle (or install through **Plugins → Add plugin** with the `packages/dsh-work` directory). Open **Work board** in the sidebar.

A typical round trip:

1. Create a task, or let an agent create one with `work_create`.
2. Run it in a new Session (or an existing one whose id matches the assignee). The Host creates/uses the Session, claims the task, and sends the worker prompt with the run id and lease token.
3. The worker uses `work_list`, `work_get`, `work_claim`, `work_heartbeat`, `work_complete`, `work_block`, `work_fail`, `work_comment`.
4. The task enters **review**. A human clicks **Accept** or **Reject** in the board UI. Agents cannot accept; there is no `work_accept` tool.

Humans can edit a non-terminal task's title, description, priority, workspace, and dependencies from **Edit task…** in the task detail. The corresponding `update-task` action is human-only and records a `task.updated` event with the changed fields.

Any agent session can self-claim an unassigned open task with `work_claim` when its dependencies are `done` or `cancelled`. A task assigned to an agent/session id can only be claimed by that id.

### Host configuration

The plugin reads optional fields from its bundle row config:

| Field | Default | Meaning |
|---|---|---|
| `dataDir` | `$DSH_HOME/dsh-work` | directory of `board.json` |
| `leaseSeconds` | `300` | default lease duration for new runs |
| `sweepMs` | `5000` | lease sweep interval |
| `promptTimeoutMs` | `60000` | timeout for admitting a prompt to a Session |
| `boardName` | `Work Board` | display name in the UI |
| `reviewAgents` | `[]` | local/remote CLI review agents run when a task enters review |

Reviewers can be configured either in `reviewAgents` (initial seed) or directly in the Work board **Reviewers** dialog (persisted in `board.json`, applied immediately). Entering **review** runs the configured local commands or remote `ssh` commands with a review prompt on stdin; the task detail also has a **Run agent review** button. Reviews are advisory: they are stored separately from protocol Tasks/Runs/Events and never block human Accept or Reject. See the [plugin README](packages/dsh-work/README.md#agent-reviews) for the config shape and output markers.

HTTP routes live under `/dsh-work/api/*` and require `x-dsh-work: 1`; POSTs require `application/json` and same-Origin, with a 1 MiB body limit. DSH plugin routes are not covered by DSH's own authentication; see the security section of the spec before exposing a Host.

## Verification (actual runs)

L1, 2026-12-30 on this checkout with Node 26.15.1: `npm run check` passed for every JS file; `npm test` passed **194/194**; `npm run test:conformance -- --reference` passed **16/16**. The suite also passes against the plugin's `WorkBoardService` (in-memory and `FileStore`).

L2: Host tests cover the route guard, action shapes, fake `sessionController` dispatch and prompt-failure recovery; a local Node HTTP smoke covered real request streams. The plugin was installed into the running DSH 0.4.1-alpha.1 `desktop` profile with the plugin manager (`application: applied`).

L3, 2026-12-29, DSH 0.4.1-alpha.1 Desktop: the **Work board** sidebar entry and main panel rendered; a task created via `work_create` appeared; **Run in new session** created Session `session-5b4b1c55-b45f-499c-a29f-d43799652708` and moved the task to `in_progress`; the worker called `work_heartbeat` and `work_complete` with summary/evidence; the board moved to `review` and displayed the result; **Accept** moved it to `done` with `acceptedBy: human/local-owner`. The event log contained `task.created → task.claimed → run.heartbeat → run.completed → task.accepted`.

**Not verified:** lease expiry through the real UI, concurrent workers, the UI's existing-session flow (covered by Host tests, not a live session), multi-Profile/Host setups, non-owner Remote access, and real browser input beyond the path above. The DSH plugin routes returned `401` to a raw `curl` (DSH web authentication applies before the plugin guard); they worked through the authenticated browser UI. DSH itself is alpha and its UI/session APIs can change.

## v0.1 limits (explicit non-goals)

- Single Host process, single JSON ledger, one writer. No multi-process lock, no distributed store.
- No multi-user authentication/RBAC, no remote worker pool, no multi-host board.
- No worktree creation, no auto-dispatch loop, no automatic task decomposition, no PR acceptance gate.
- The reference plugin's HTTP API is owner-facing and local; agent-only operations are exposed through DSH tools, not HTTP. It is not a hardened service.
- Tasks can be created, updated (title/description/priority/workspace/dependencies), claimed, completed, and cancelled; there is no delete operation in v0.1.
- Agent Teams and Timeline interoperability are future work; they remain separate models for now.

## Roadmap

The next useful increments, in order: native Agent Teams/Timeline import/export; SQLite/durable store; auto-dispatch/pull queue with WIP caps; worktree isolation; cross-harness and remote worker adapters; a second implementation and a published conformance roster. Details and rationale are in [`docs/DESIGN.md`](docs/DESIGN.md).

## Contributing and license

Issues and conformance adapters are welcome. Run `npm run check`, `npm test` and `npm run test:conformance -- --reference` before proposing a change; follow the [Agent instructions](AGENTS.md) and the normative spec.

MIT. See [LICENSE](LICENSE).
