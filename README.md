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

The reference plugin runs a local DSH worker lane: a task can be started in a new or existing Session, the worker receives the lease token, and the board waits for the worker's explicit `work_complete`/`work_block`/`work_fail` call. It also runs an **agent pool** of local CLI or remote SSH agents: configure environments (Local or SSH) and agents in the Work board **Settings** tab, then run an open task with a chosen agent and pick which agents review each task. A human accepts the evidence.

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
5. A blocked worker can attach a structured question. Answering it, rejecting a result, or an agent review `fail` sends the task back to the original session with that feedback. After 3 attempts the task stays open, assigned to a human, labelled as needing a human decision.

With registered CLI agents, an open task can instead be run with **Run with agent…**: the Host claims the task through the same protocol lease, sends the worker prompt on stdin, heartbeats while the process runs, and maps the agent's `WORK_STATUS`/`WORK_SUMMARY`/`WORK_EVIDENCE`/`WORK_ARTIFACTS` markers to `completeTask`/`blockTask`/`failTask`. Each task can also select its **Review agents**; entering **review** runs only the selected agents (all registered agents when no selection is stored), and **Run agent review** runs the selected subset on demand.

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
| `environments` | `[]` | remote SSH environments used for discovery and agent connection details; seeds the board list while stored `environments` is absent |
| `agents` (legacy `reviewAgents`) | `[]` | local/remote CLI agents usable for task execution and review; seeds the board list while stored `agents` is absent |

Environments and agents can be configured either in `environments`/`agents` (initial seed; legacy `reviewAgents` is still accepted) or directly in the Work board **Settings** tab (persisted in `board.json`, applied immediately). The **Environments** section manages built-in Local plus remote SSH environments (id, name, host, optional user/port); saving an environment resynchronizes bound agents and automatically scans it, and an environment still used by agents cannot be deleted. The **Agents** section binds each CLI agent to an environment via an environment badge/selector, offers Claude Code, Codex CLI, Pi and Kimi Code presets plus a Custom command option, and keeps command/arguments/working directory/timeout in Advanced options. **Available agents** groups detected CLIs by every configured environment, scans all of them automatically, and supports one-click Add and Added state. Task-level agent selectors and review/execution history also show the environment. A local agent runs its command on the Host; a remote agent uses its environment's host/user/port over `ssh` (key-based `BatchMode=yes`). Legacy agents without `environmentId` are migrated (Local or a derived/matched SSH environment). Execution prompts are passed on stdin and the agent reports `WORK_STATUS`/`WORK_SUMMARY`/`WORK_EVIDENCE`/`WORK_ARTIFACTS` markers; review prompts use `REVIEW_VERDICT`/`REVIEW_SUMMARY`. Per-task execution and review choices live in `taskAgents` (plugin metadata, not protocol fields). Reviews remain advisory: they are stored separately from protocol Tasks/Runs/Events and never block human Accept or Reject. See the [plugin README](packages/dsh-work/README.md#agent-pool-execution-and-review) for the config shape, markers, lifecycle and limits.

HTTP routes live under `/dsh-work/api/*` and require `x-dsh-work: 1`; POSTs require `application/json` and same-Origin, with a 1 MiB body limit. DSH plugin routes are not covered by DSH's own authentication; see the security section of the spec before exposing a Host.

## Verification (actual runs)

L1: `npm run check`, `npm test` (**233/233**) and `npm run test:conformance -- --reference` (**16/16**) pass on this checkout, including structured block/answer resume, reject and review-fail re-dispatch, the 3-attempt cap, and a pass review that leaves the task in `review`. The suite also passes against the plugin's `WorkBoardService` (in-memory and `FileStore`). The agent-extension tests cover full-stream marker parsing (including markers beyond the 20k stored-output bound), local/remote invocation and cwd, heartbeat and heartbeat failure, timeout/cancel/lease-loss/restart, claim rules, `set-task-agents`, review selection, local/remote agent discovery (isolated binaries and fake SSH, user/port, environment-aware scans), environment normalization/migration/agent sync/delete protection and store normalization.

L2: Host tests cover the route guard, action shapes, fake `sessionController` dispatch and prompt-failure recovery, real Node child agents through `run-agent`, route exposure of `agents`/`environments`/`taskAgents`/`executions`, and Client bundle helpers/locale/source tests for the Work board Board/Settings tabs, environments section, environment selector/badges, presets (Claude Code, Codex CLI, Pi, Kimi Code, Custom), discovery list/scan controls, run-with-agent panel, review checklist and execution records; a local Node HTTP smoke covered real request streams. The plugin was installed into the running DSH 0.4.1-alpha.1 `desktop` profile with the plugin manager (`application: applied`).

L3, 2026-12-29, DSH 0.4.1-alpha.1 Desktop: the **Work board** sidebar entry and main panel rendered; a task created via `work_create` appeared; **Run in new session** created Session `session-5b4b1c55-b45f-499c-a29f-d43799652708` and moved the task to `in_progress`; the worker called `work_heartbeat` and `work_complete` with summary/evidence; the board moved to `review` and displayed the result; **Accept** moved it to `done` with `acceptedBy: human/local-owner`. The event log contained `task.created → task.claimed → run.heartbeat → run.completed → task.accepted`.

L3, 2026-12-30, DSH 0.4.1-alpha.1 Desktop (agent pool and in-panel Settings): the Work board panel exposes **Board** / **Settings** tabs following the Writing workbench pattern; no DSH system Settings section is registered. The Settings tab added a remote Claude agent from the **Claude Code** preset with the Advanced options disclosure (SSH config alias `vultr`, working directory `/tmp`, timeout `120`), saved it to `board.json` under `agents`, and deleted it with confirmation. **Run with agent…** on the Board tab ran that remote agent over `ssh -o BatchMode=yes`, the task entered `review` with `WORK_STATUS: complete`/`WORK_SUMMARY`/`WORK_EVIDENCE`, and the automatically triggered remote review returned `REVIEW_VERDICT: pass` (`Trigger: Automatic`, `Completed`). Earlier in the same session, local Node execution and per-task review selection were verified through the plugin UI: with two agents registered and one selected, only that agent auto-ran on entering review, **Run agent review** ran that subset, and an explicit empty selection skipped automatic review and disabled the button. Test board data was restored afterwards.

L3, 2026-12-30, DSH 0.4.1-alpha.1 Desktop (agent discovery and local Pi): the Settings tab listed available local agents **Claude Code / Codex CLI / Pi / Kimi Code** with resolved paths; scanning remote host `vultr` listed **Claude Code / Codex CLI / Pi** (no Kimi on that host); one-click Add created `local-pi`, `local-kimi` and `vultr-claude` and marked them Added. A task executed by `local-pi` completed and passed automatic review; Pi used its configured DeepSeek V4.1 Flash default model (`deepseek-flash`) through stored pi credentials. A separate task run with `local-kimi` completed, passed automatic review, and was accepted to `done`. Test board data was restored afterwards.

L3, 2026-12-30, DSH 0.4.1-alpha.1 Desktop (environments): existing remote agents were migrated to a derived SSH environment; Settings showed Environments, Agents with environment badges, and Available agents grouped by environment. Adding **Vultr Test** (SSH host `vultr`) persisted it and automatically scanned Claude Code / Codex CLI / Pi; one-click Add saved `vultr-pi` with `environmentId: vultr-test`. Deleting that in-use environment was rejected inline (`environment is in use by agents: vultr-pi`), and a temporary task displayed Local / Vultr Test in the Review agents checklist and Run with agent selector (`Pi (Local) · Local`, `Pi (vultr) · Vultr Test`). Test board data was restored afterwards.

**Not verified:** lease expiry through the real UI, concurrent workers, the UI's existing-session flow (covered by Host tests, not a live session), multi-Profile/Host setups, non-owner Remote access, real browser input beyond the paths above, and new agent sections at 1100/800/560 widths or in light theme. The DSH plugin routes returned `401` to a raw `curl` (DSH web authentication applies before the plugin guard); they worked through the authenticated browser UI. DSH itself is alpha and its UI/session APIs can change.

## v0.1 limits (explicit non-goals)

- Single Host process, single JSON ledger, one writer. No multi-process lock, no distributed store.
- No multi-user authentication/RBAC, no distributed remote worker pool, no multi-host board; remote CLI agents are trusted commands started by the single Host over SSH.
- No worktree creation, no auto-dispatch loop, no automatic task decomposition, no PR acceptance gate.
- The reference plugin's HTTP API is owner-facing and local; agent-only operations are exposed through DSH tools, not HTTP. It is not a hardened service.
- Tasks can be created, updated (title/description/priority/workspace/dependencies), claimed, completed, and cancelled; there is no delete operation in v0.1.
- Agent Teams and Timeline interoperability are future work; they remain separate models for now.

## Roadmap

The next useful increments, in order: native Agent Teams/Timeline import/export; SQLite/durable store; auto-dispatch/pull queue with WIP caps; worktree isolation; cross-harness and remote worker adapters; a second implementation and a published conformance roster. Details and rationale are in [`docs/DESIGN.md`](docs/DESIGN.md).

## Contributing and license

Issues and conformance adapters are welcome. Run `npm run check`, `npm test` and `npm run test:conformance -- --reference` before proposing a change; follow the [Agent instructions](AGENTS.md) and the normative spec.

MIT. See [LICENSE](LICENSE).
