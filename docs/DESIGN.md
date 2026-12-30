# dsh-work — Design and Shared Contract (v0.1)

Status: implemented v0.1. Date: 2026-12-29.

## 1. Goal and wedge

DSH has no shared coordination layer across independent agent sessions and harnesses. Agent Teams is a task DAG inside one subagent tree; Timeline is a session-local plan; Schedule is a timer; the third-party board plugins each invent their own task/claim/wake semantics, ledgers and remote protocols. `dsh-work` makes the coordination layer open and testable:

- **Work Board Protocol v0.1**: a normative Task / Run / Lease / Event / Evidence model with explicit terminal states, fencing tokens, dependency gates and human acceptance.
- **Conformance suite**: executable tests any implementation can run through a small adapter. Passing conformance is the compatibility claim.
- **Reference DSH plugin**: a thin, dependency-free Host + Client plugin that implements the protocol, dispatches work into dedicated DSH sessions, exposes agent tools and a board UI.

Non-goals for v0.1: multi-user auth, remote worker pools, multi-host shared storage, automatic decomposition, goal/PR acceptance gates, worktree orchestration, cross-harness adapters. The spec names these as future work so v0.1 stays implementable and honest.

## 2. Repository decision

**One repository, three publishable packages**:

| Package | Path | Why it is a package |
|---|---|---|
| `@flyer103/work-board-protocol` | `packages/protocol/` | The normative model, schemas, validators and executable reference board. Other implementations depend on or copy this. |
| `@flyer103/work-board-conformance` | `packages/conformance/` | Adapter-driven suite and CLI; released separately so other projects can run it without the DSH plugin. |
| `@flyer103/dsh-work` | `packages/dsh-work/` | Standalone DSH Host + Client plugin. It has no runtime dependency on the other packages, so a directory install into a DSH profile is self-contained. |

Why one repo now: the protocol, suite and reference plugin are one product with one version line. Splitting them now would add release coordination, cross-repo links and drift before any external implementer exists. The conformance dependency (`conformance` -> `protocol`) is a workspace dependency. Split the protocol into its own repository only when an independent host maintains an implementation or a second language SDK appears; the plugin already has no import coupling, so the split is mechanical. Do not create a repo per npm package today.

## 3. Core model

### 3.1 Identities and ids

- Task ids: `task_<opaque>`; run ids: `run_<opaque>`; event ids: `evt_<seq>` (or another unique string). Ids are opaque strings.
- Event sequence: board-global strictly increasing integer `seq` starting at 1.
- An actor is `{ kind: 'human' | 'agent' | 'system', id?: string, name?: string }`. Agents must carry `id` (for DSH this is the Session id); `name` is optional. System actors are produced only by the implementation (e.g., lease expiry).
- A run's `actor` is the claiming agent. For DSH sessions, `actor.id` is the Session id.
- Human actors are trusted to perform acceptance/assignment only through the owner-facing UI or human-only calls. Agent tools derive the actor from the runtime's calling agent; tools never accept an actor argument.

### 3.2 Task

```json
{
  "id": "task_...",
  "title": "Implement X",
  "description": "Details and acceptance criteria",
  "status": "open",
  "priority": "normal",
  "blockedBy": [],
  "assignee": { "kind": "unassigned" },
  "workspace": null,
  "createdBy": { "kind": "human", "id": "local-owner", "name": "Owner" },
  "createdAt": 1767000000000,
  "updatedAt": 1767000000000,
  "revision": 1,
  "activeRunId": null,
  "sessionId": null,
  "attempts": 0,
  "result": null,
  "lastError": null
}
```

- `status`: `open | in_progress | review | blocked | done | cancelled`.
  - `open`: claimable when dependencies are satisfied and no active run exists.
  - `in_progress`: an active run holds the lease.
  - `review`: the worker completed; a human must accept or reject.
  - `blocked`: the worker requested input; a human unblocks (or reassigns/ cancels).
  - `done`: human accepted; terminal. `cancelled`: human cancelled; terminal.
- `priority`: `low | normal | high | urgent`; default `normal`.
- `blockedBy`: task ids; dependencies are acyclic. A task is not claimable until every blocker is `done` or `cancelled`.
- `assignee`: `{ kind: 'unassigned' }` or `{ kind: 'agent' | 'session' | 'human', id?: string, name?: string }`, at least one of id/name for non-unassigned. An unassigned task may be claimed by any agent. An assigned task may be claimed only by an agent whose `actor.id` matches `assignee.id` or whose `actor.name` matches `assignee.name`. Human-assigned-only tasks are not claimable by agents.
- `workspace`: `null` or `{ workspaceId?: string, cwd?: string }`. It is scheduling metadata; the Host uses it when creating a DSH session. Protocol implementations may treat it as opaque.
- `createdBy`: Actor.
- `revision`: integer starting at 1, incremented on every task mutation (including comments and heartbeats).
- `activeRunId`: id of the run currently holding the lease, or null.
- `sessionId`: the Session id from the latest claim when the actor is an agent (`actor.id`), otherwise null. Links the task to its execution session; not proof of completion.
- `attempts`: number of claims so far.
- `result`: null or `{ summary: string, evidence: string[], artifacts: Artifact[], completedAt: number, acceptedAt?: number, acceptedBy?: Actor, rejectionReason?: string }`; `Artifact = { path: string, label?: string }`. Set on complete; acceptance adds fields; rejection adds `rejectionReason`. Cleared when a new claim starts.
- `lastError`: null or string; set on fail/expiry; cleared on new claim.

### 3.3 Run

```json
{
  "id": "run_...",
  "taskId": "task_...",
  "status": "running",
  "actor": { "kind": "agent", "id": "session-...", "name": "dsh-work" },
  "sessionId": "session-...",
  "leaseExpiresAt": 1767000300000,
  "heartbeatAt": 1767000000000,
  "startedAt": 1767000000000
}
```

- `status`: `running | completed | blocked | failed | expired | cancelled`.
- Internal run records also hold `leaseToken`, `leaseMs` and optionally `endedAt`, `summary`, `evidence`, `artifacts`, `error`, `reason`. **Public run views must omit `leaseToken` and `leaseMs`.** The token is returned only by `claimTask` and is required for the worker's follow-up calls.
- On claim: `status=running`, `leaseExpiresAt = now + leaseMs`, `heartbeatAt = now`, `startedAt = now`, `sessionId = actor.id` (for agents).
- On complete: `status=completed`, `endedAt=now`, `summary/evidence/artifacts` copied to the run; task moves to `review`; `task.result` is set; `activeRunId=null`.
- On block: `status=blocked`, `endedAt=now`, `reason`; task moves to `blocked`; `activeRunId=null`.
- On fail: `status=failed`, `endedAt=now`, `error`; task returns to `open`; `activeRunId=null`; `lastError=error`.
- On lease expiry: `status=expired`, `endedAt=now`; task returns to `open`; `activeRunId=null`; `lastError='lease expired'`; actor is a system actor.
- On cancel: the active run, if any, becomes `cancelled` with `endedAt=now`; task becomes `cancelled`; `activeRunId=null`.

### 3.4 Event

`{ id, seq, type, taskId, runId?, actor, at, data? }`.

Allowed event types:

`task.created`, `task.assigned`, `task.updated`, `task.commented`, `task.claimed`, `run.heartbeat`, `run.completed`, `run.blocked`, `run.failed`, `run.expired`, `task.accepted`, `task.rejected`, `task.unblocked`, `task.cancelled`.

Every mutation appends exactly one event (except `sweep`, which appends one `run.expired` per expired run) and increments `task.revision` once. `createTask` creates the task and the `task.created` event (revision 1). Comment heartbeat/claim etc. as above. `event.data` carries useful detail (e.g. `{ runId }`, `{ reason }`, `{ body }`) but conformance must not depend on optional data fields except where this document specifies them.

## 4. Operations and exact rules

All protocol methods accept an optional `leaseMs` for claim/heartbeat; default is implementation-configured (reference board 300000 ms). All time values are milliseconds since epoch.

### 4.1 `createTask(input, { actor })` -> TaskView

Input: `{ id?, title, description?, priority?, blockedBy?, assignee?, workspace? }`.
- Actor must be human, agent or system.
- Optional `id`: string matching `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$` and not already present; else `invalid_input`. When omitted, the implementation generates an id. Explicit ids make imports and self-dependency conformance reachable.
- `title` trimmed string, 1..200 chars; `description` string up to 20000 chars, default `""`.
- `priority` default `normal`; invalid value -> `invalid_input`.
- `blockedBy` default `[]`; must be an array of strings. Every id must exist, must not equal the new task/self, no duplicates, and adding the new task must not create a cycle. Violations -> `invalid_input` (for unknown/self/cycle/duplicate).
- `assignee` default `{ kind: 'unassigned' }`; validate actor shape above.
- `workspace` default null; if present must be object with optional `workspaceId`/`cwd` strings.
- Creates task with status `open`, revision 1, attempts 0, activeRunId/sessionId/result/lastError null, and a `task.created` event. Returns `{ task, runs: [], events: [event] }`.

### 4.2 `getTask(taskId)` -> TaskView

Returns `{ task, runs, events }` for one task; `runs` ordered by `startedAt` ascending, `events` by `seq` ascending. Unknown id -> `task_not_found`. Public runs omit secrets. Must first expire due leases (per 4.12).

### 4.3 `listTasks(filter?)` -> Task[]

Filter optional `{ status?: TaskStatus, assigneeId?: string }`. Sorted by `createdAt` descending, tie by id. Public tasks only. Expire due leases first. Should not return secrets.

### 4.4 `assignTask(taskId, { actor, assignee, expectedRevision? })` -> TaskView

Actor must be human; else `forbidden`. Task status must be `open` or `blocked`; else `invalid_state`. Validate assignee shape. If `expectedRevision` is provided and differs from current revision -> `revision_conflict`. Sets assignee, increments revision, `task.assigned` event. No effect on active run (there is none in these states).

### 4.4a `updateTask(taskId, { actor, title?, description?, priority?, workspace?, blockedBy?, expectedRevision? })` -> TaskView

Actor must be human; else `forbidden`. Unknown options or an empty update -> `invalid_input`. Validates fields like `createTask`; `blockedBy` must contain existing, unique, non-self blockers and keep the graph acyclic, else `invalid_input`. Task status must not be `done` or `cancelled`; else `invalid_state`. `expectedRevision` mismatch -> `revision_conflict` with no change. Replaces only the provided fields, increments revision, and appends `task.updated` with `data.changes` containing the normalized new values. Status, assignee, active run, sessionId, result, and lastError are unchanged.

### 4.5 `claimTask(taskId, { actor, leaseMs?, expectedRevision? })` -> TaskView & { leaseToken }

- Actor must be agent; human/system -> `forbidden`.
- Expire due leases first. Task must exist. Status must be `open` -> else `not_claimable`. Every blocker must exist and be `done` or `cancelled` -> else `task_not_ready`. `activeRunId` must be null -> else `not_claimable`.
- Assignee rule: unassigned is claimable by any agent; agent/session assignee requires `actor.id === assignee.id` or (`assignee.name` and `actor.name === assignee.name`); human assignee is not claimable -> `not_claimable`.
- Optional `expectedRevision` mismatch -> `revision_conflict`.
- Creates run with a random unguessable `leaseToken` (32+ hex/base64 chars), internal `leaseMs` (default if omitted), status running. `leaseExpiresAt = now + leaseMs`; `heartbeatAt = now`; `startedAt = now`; `sessionId` = actor.id.
- Task: status `in_progress`, activeRunId=run.id, sessionId=actor.id, attempts += 1, result=null, lastError=null, revision += 1; event `task.claimed` (runId). Returns `{ task, runs, events, leaseToken }`.

### 4.6 `heartbeatTask(taskId, { runId, leaseToken, leaseMs? })` -> TaskView

- Expire due leases first. The task's active run must exist, be `running`, and have the exact `runId` and `leaseToken`; otherwise `invalid_lease`.
- Extend `leaseExpiresAt = now + (leaseMs ?? run.leaseMs)`; `heartbeatAt = now`; increment task revision; event `run.heartbeat`. Public run view omits token/leaseMs.

### 4.7 `completeTask(taskId, { runId, leaseToken, summary, evidence?, artifacts? })` -> TaskView

- Validate active run + token as in heartbeat; else `invalid_lease`. Expire due leases first, so an expired lease is `invalid_lease`.
- `summary` trimmed string, 1..20000 chars; else `invalid_input`.
- `evidence`: optional string[] (each trimmed non-empty? allow any string up to 4000; at least type check). `artifacts`: optional array of `{ path, label? }`, path non-empty trimmed, label optional string; max 100 entries. Invalid -> `invalid_input`.
- Run: status `completed`, endedAt=now, summary/evidence/artifacts stored. Task: status `review`, activeRunId=null, result = `{ summary, evidence, artifacts, completedAt: now }`, revision += 1; event `run.completed`. Task remains unaccepted until a human `acceptTask` or `rejectTask`.
- Completing a task that is not in_progress (no active run) -> `invalid_lease`.

### 4.8 `blockTask(taskId, { runId, leaseToken, reason })` -> TaskView

- Validate active run + token; else `invalid_lease`. `reason` non-empty trimmed <= 4000 chars; else `invalid_input`.
- Run: status `blocked`, endedAt=now, reason. Task: status `blocked`, activeRunId=null, lastError=reason (or leave? Set `lastError = reason`), revision += 1; event `run.blocked` with `{ reason }`.

### 4.9 `failTask(taskId, { runId, leaseToken, error })` -> TaskView

- Validate active run + token; else `invalid_lease`. `error` non-empty <= 4000 chars.
- Run: status `failed`, endedAt=now, error. Task: status `open`, activeRunId=null, lastError=error, revision += 1; event `run.failed` with `{ error }`.

### 4.10 `acceptTask` / `rejectTask`

- `acceptTask(taskId, { actor, expectedRevision? })`: actor human (else `forbidden`); status must be `review` (else `task_not_in_review`); optional revision check; set status `done`, result.acceptedAt=now, result.acceptedBy=actor; revision += 1; event `task.accepted`.
- `rejectTask(taskId, { actor, reason?, expectedRevision? })`: actor human (else `forbidden`); status must be `review`; reason optional string (default `"changes requested"`, max 4000); optional revision check; set status `open`; result.rejectionReason=reason (result may be null in odd state; create one? if result exists keep/attach; protocol requires result from complete; if result null, set `{ summary: '', evidence: [], artifacts: [], completedAt: now, rejectionReason: reason }`? Better: since only review has result, assume non-null; tests after complete); revision += 1; event `task.rejected` with `{ reason }`.

### 4.11 `unblockTask` / `cancelTask` / `commentTask`

- `unblockTask(taskId, { actor, expectedRevision? })`: human; status must be `blocked` else `task_not_blocked`; optional revision check; set status `open`, lastError=null; revision += 1; event `task.unblocked`.
- `cancelTask(taskId, { actor, reason?, expectedRevision? })`: human; status must be one of `open|in_progress|review|blocked` else `invalid_state`; optional revision check; if active run -> run.status `cancelled`, endedAt=now, reason (default `cancelled`); task status `cancelled`, activeRunId=null; revision += 1; event `task.cancelled` with `{ reason }`.
- `commentTask(taskId, { actor, body })`: actor human/agent/system; body non-empty trimmed <= 4000; revision += 1; event `task.commented` with `{ body }`.

### 4.12 Lease expiry and `sweep(at?)`

- Before every operation, the implementation expires all due leases: for each `in_progress` task with active run `running` and `leaseExpiresAt <= at` (where at defaults to now), mark run `expired` with endedAt=at, set task status `open`, activeRunId=null, lastError='lease expired', revision += 1, append `run.expired` event with system actor `{kind:'system', id:'lease-sweep'}` and runId. The expired token can no longer heartbeat/complete/block/fail (invalid_lease).
- `sweep(at?)` performs this check and returns `{ expiredTaskIds: string[] }`. It does not expire tasks in other states; it must be safe to call repeatedly. If no run expired it appends no events and changes no revisions.
- Conformance uses `sweep(now + leaseMs + 1000)` to test expiry deterministically; implementations must accept an explicit `at` number in sweep.

### 4.13 Revisions / conflict

Every mutation increments task.revision exactly once and updates `updatedAt=now`. `expectedRevision` is supported on assign/accept/reject/unblock/cancel (and optional on claim); a mismatch is `revision_conflict` and changes nothing (except due-lease expiry that happened before validation may be persisted; implementations should compute expiry first as its own committed step or include it; tests don't rely on revision after failed expired call).

## 5. Error codes

Implementations throw an error object with a string `.code` (and message). Conformance asserts these codes:

| code | when |
|---|---|
| `invalid_input` | malformed input, bad field, duplicate/self/unknown blockers, cycle, bad assignee |
| `task_not_found` | get/mutation on unknown task |
| `not_claimable` | claim when not open, active run exists, or assignee mismatch |
| `task_not_ready` | dependencies not done/cancelled |
| `invalid_lease` | missing/wrong/stale run id or lease token; task has no active run for a worker call |
| `task_not_in_review` | accept/reject when status is not review |
| `task_not_blocked` | unblock when status is not blocked |
| `revision_conflict` | expectedRevision mismatch |
| `forbidden` | actor role cannot perform the operation (worker accepting, human claiming, etc.) |
| `invalid_state` | assign to disallowed status, cancel from done/cancelled |

## 6. Adapter contract (for conformance)

Implementations expose an adapter object with these async (Promise-returning or plain value accepted by `await`) methods. The reference board and the plugin service both implement this shape directly (plus adapter wrappers in tests).

```js
const adapter = {
  createTask(input, { actor }),
  getTask(taskId),
  listTasks(filter?),
  assignTask(taskId, { actor, assignee, expectedRevision }),
  updateTask(taskId, { actor, title, description, priority, workspace, blockedBy, expectedRevision }),
  claimTask(taskId, { actor, leaseMs, expectedRevision }),
  heartbeatTask(taskId, { runId, leaseToken, leaseMs }),
  completeTask(taskId, { runId, leaseToken, summary, evidence, artifacts }),
  blockTask(taskId, { runId, leaseToken, reason }),
  failTask(taskId, { runId, leaseToken, error }),
  acceptTask(taskId, { actor, expectedRevision }),
  rejectTask(taskId, { actor, reason, expectedRevision }),
  unblockTask(taskId, { actor, expectedRevision }),
  cancelTask(taskId, { actor, reason, expectedRevision }),
  commentTask(taskId, { actor, body }),
  sweep(at),
}
```

Optional fields may be omitted (not null) by callers; implementations must accept omitted options. Objective/object destructuring must tolerate absent options for methods where all options are optional. Return shapes:

- `createTask`, `getTask`, `assignTask`, `updateTask`, `heartbeatTask`, `completeTask`, `blockTask`, `failTask`, `acceptTask`, `rejectTask`, `unblockTask`, `cancelTask`, `commentTask` -> TaskView `{ task, runs, events }`.
- `claimTask` -> TaskView plus top-level `leaseToken`.
- `listTasks` -> Task[].
- `sweep` -> `{ expiredTaskIds: string[] }`.

Reference board factory: `createReferenceBoard(options?)` from `@flyer103/work-board-protocol`, where `options = { now?: () => number, defaultLeaseMs?: number }`.

## 7. Reference plugin (`@flyer103/dsh-work`)

### 7.1 Host shape

- `lib/store.js`: `FileStore` — reads/writes a single JSON ledger with atomic temp+rename writes; data dir from config `dataDir` or `$DSH_HOME/dsh-work`; default file `board.json`. State `{ version: 1, nextSeq, tasks: {}, runs: {}, events: [] }` (or equivalent documented shape). Single Host process writer; document the limit.
- `lib/service.js`: `WorkBoardService` — implements the adapter contract plus `startTask`? No: keep dispatch in `lib/dispatcher.js`. Service methods synchronous are fine; all take an optional `now` from injected clock; default leaseMs config. It must pass conformance against the same rules above.
- `lib/dispatcher.js`: `startTask({ taskId, target, sessionId, workspaceId, cwd, agentPreset })` using `sessionController` optional service. New-session flow: validate task can be started (open, deps satisfied, assignee unassigned or an agent/session? For new session only unassigned is allowed; for existing session assignee must match or be unassigned), create session if needed, claim as agent `{kind:'agent', id: sessionId, name:'dsh-work worker'}`, build prompt with task id/title/description/runId/lease token + tool instructions, prompt with `requestId = 'work:' + taskId + ':' + runId`; on prompt failure, call `failTask` with the lease and throw `prompt_failed`. Return `{ view, sessionId }`.
- `lib/tools.js`: nine tools (`work_create`, `work_list`, `work_get`, `work_claim`, `work_heartbeat`, `work_complete`, `work_block`, `work_fail`, `work_comment`). Each derives actor from `exec.agent` (`{kind:'agent', id: exec.agent.id, name: exec.agent.id}`), rejects missing agent, returns JSON-serializable views. `work_claim` includes `leaseToken`; other read tools never return tokens. `work_accept` is intentionally absent: agents cannot accept.
- `lib/index.js`: `apply(ctx, config)` wires FileStore, service, dispatcher, routes, tools, lease sweeper timer, and cleanup via effect; reads optional services via `ctx.get`. Export `inject = ['webServer']` (so plugin loads only when routes can register)? Writing-workbench uses that; keep. But tests with fake ctx may not have webServer? Provide fake. If webServer missing, log and skip routes? If declared inject, DSH waits; but tests can still call apply. Follow writing-workbench: inject `['webServer']`. Optional `tools`/`sessionController`/`workspaceRegistry`/`skills` via ctx.get. Register tools if available. Timer via ctx.effect with `unref`.
- Routes: exact paths `/dsh-work/api/state` (GET), `/dsh-work/api/task` (GET), `/dsh-work/api/action` (POST). Register with `webServer.register({ kind:'exact', path, handler })`. HTTP guard per 7.2. Error JSON `{ ok:false, code, message }`.
- `state`: `{ ok:true, state: { board: { name, stats }, tasks, workspaces, serverTime } }`; stats counts by status. `workspaces`: from `ctx.get('workspaceRegistry')?.list()` → `{ id, title, path }` best-effort; [] on failure/missing. `tasks` public (no secrets).
- `task`: query `taskId`; returns `{ ok:true, view }`; errors map.
- `action` actions: `create-task`, `assign-task`, `update-task`, `start-task`, `accept-task`, `reject-task`, `unblock-task`, `cancel-task`, `comment-task`. Actor is the local human actor `{kind:'human', id:'local-owner', name:'Owner'}`. `start-task` calls dispatcher. Success shape: actions other than `start-task` -> `{ ok:true, view }`; `start-task` -> `{ ok:true, view, sessionId }`.
- Agent review extension (plugin-only, not part of protocol v0.1): `lib/review.js` reads optional `reviewAgents` config, runs configured local commands or remote `ssh` commands with the review prompt on stdin, and parses `REVIEW_VERDICT`/`REVIEW_SUMMARY` markers. Review records live in a separate top-level `reviews` map in the ledger, not in public Tasks/Runs/Events; they never change task status, revision or events. `completeTask`/`acceptTask`/`rejectTask`/`cancelTask` call optional review hooks after persisting, starting reviews on entering `review` and cancelling in-flight reviews on leaving it. HTTP adds `run-review`; `state`/`task` responses include `reviewAgents`/`reviews` only when review agents are configured, so unconfigured behavior is unchanged. Invalid config entries are skipped with a warning. Rollback is removing `reviewAgents` or reverting the plugin; older plugins ignore the extra `reviews` map.
- Reviewer management: `save-reviewer` and `delete-reviewer` owner actions edit the top-level `reviewers` array persisted in `board.json`; `ReviewService.setAgents` swaps the list for future reviews while in-flight reviews keep their snapshot. The bundle `reviewAgents` config seeds the list only while `reviewers` is absent; an explicit empty array is authoritative. `state.reviewAgents` always exposes full reviewer configs and `state.reviews` always exposes the review map. Older plugins ignore the extra top-level `reviewers` key; rollback is removing it or reverting the plugin.
- HTTP guard: require header `x-dsh-work: 1`; POST require content-type `application/json` (allow charset); if `origin` header present, its host must equal request `host` (http/https); body max 1 MiB; reject with 403/415/413. GET also requires the header. Test it.
- Do not expose an HTTP endpoint to claim/complete; those happen only through agent tools (or an explicit conformance/test adapter calling the service directly). This preserves the human/worker boundary.

### 7.2 Exact HTTP error mapping

- `invalid_input` -> 400; `task_not_found` -> 404; `revision_conflict` -> 409; `forbidden` -> 403; `session_unavailable` -> 503; `session_create_failed` / `prompt_failed` -> 502; others -> 409/400 (use 409 for state conflicts like not_claimable/task_not_ready/invalid_lease/task_not_in_review/task_not_blocked/invalid_state). Response always `{ ok:false, code, message }`.

### 7.3 Client shape

- Client bundle `lib/client.js`: `window.__ModuleLoader__.load({ id: '@flyer103/dsh-work', factory(require) { ... } })`; requires only React seed modules; exports `apply(ctx)` and `inject = ['slots','locale']`.
- Registers a `sidebar.panellist` entry (id `'dsh-work'`, order ~45) and a `main` panel (key `'dsh-work'`) using the same patterns as the user's `dsh-writing-workbench`/`dsh-kian` plugins. The sidebar entry selects the main panel via DSH's standard slot wiring (do not invent a new navigation path).
- Page reads `/dsh-work/api/state`, polls every 3s while mounted, and renders: header/stats, new-task form (title, description, priority), board lanes for open/in_progress/review/blocked/done/cancelled, task detail with description, run history, result summary/evidence/artifacts, agent reviews when configured, session id, and action buttons allowed by status: Run in new session, Accept, Reject, Unblock, Cancel; optional assignee/session input. Refresh after actions.
- Every fetch includes `x-dsh-work: 1`; POST sets JSON content type. Handle `{ok:false}` errors by showing a dismissible error banner. No HTML iframe; use React + theme tokens `--dsw-alias-*` with fallback colors. All visible text via locale registrations (en + zh).
- Session link: show Session id with a copy button; do not block on an undocumented navigation API. (If `uiWorkspace` offers a verified open-session method, optional enhancement; not required for v0.1.)
- Client tests with stub React/ModuleLoader cover loader id, apply registrations, API helper headers, and status action mapping. They do not prove rendering in the browser.

### 7.4 Packaging

- `locale/en.json`, `locale/zh.json`: `meta.title`, `meta.description`, optional `meta.detail` -> `docs/DETAIL.md`; `locale/zh.json` uses Chinese title/description. Icon `icon.svg` original; package exports `./icon` and `./locale/*.json`.
- `cordis.patch.yml` inserts row id `dsh-work`, package `@flyer103/dsh-work`. 
- `dsh.plugin.json` lists tools/skills; README/README.zh quick start, behavior, verification, limits.

## 8. Conformance suite

`packages/conformance` exports `runConformance(adapter, options)` returning `{ ok, tests: [{name, ok, error?}], passed, failed }` (or rejects; choose documented). `options = { leaseMs?: number, actors?: { human?, agentA?, agentB? } }` where actors optionally override the conformance fixtures (defaults in §8). It also runs as CLI: `work-board-conformance --adapter <file>` loads a module exposing `createAdapter` (or a default adapter object) and exits 0 iff every check passes; `--reference` uses `createReferenceBoard`; `--json` prints machine-readable results.

Required checks (each a named test):

1. create -> open, revision 1, event `task.created`, public run/event shapes, no token leak in read views.
2. claim -> in_progress, activeRunId, run running, attempts 1, sessionId, leaseToken returned (>=32 chars), event `task.claimed`.
3. second claim on in_progress -> `not_claimable`.
4. wrong assignee claim -> `not_claimable`; assign to agent A then A claims successfully; B fails.
5. dependencies: task with blockedBy cannot be claimed (`task_not_ready`) until blocker is done; after blocker complete -> review still blocks? Claim requires done OR cancelled; blocker must be accepted to done; after accepted, dependent claim succeeds. Also cancelled blocker allows claim.
6. invalid dependencies: unknown id, self id, duplicate id -> `invalid_input` at create and update; cyclic updates -> `invalid_input`.
7. wrong lease token/run id on heartbeat/complete/block/fail -> `invalid_lease`.
8. heartbeat extends lease and increments revision; old expiry invalidated by extending.
9. complete moves task to `review` (not done), run completed, result summary/evidence/artifacts stored; completion without token fails.
10. stale/expired lease: claim with short lease, sweep(future) expires -> task open, run expired, old token complete -> `invalid_lease`; new claim succeeds with attempts 2.
11. only human can accept/reject; worker accept -> `forbidden`; human accept moves done and records acceptedAt/acceptedBy; reject moves open with reason; accept/reject on non-review -> `task_not_in_review`.
12. block -> blocked; unblock human -> open; worker unblock -> forbidden; unblock non-blocked -> `task_not_blocked`; fail -> open with lastError; cancel -> cancelled and active run cancelled; cancel done -> `invalid_state`.
13. revision CAS: expectedRevision mismatch on assign/accept -> `revision_conflict`; matching succeeds; every mutation increments revision once; comments append events without changing status.
14. actor rules: human claim -> forbidden; agent create/comment allowed; human-only operations reject agent; events carry actor.
15. lease expiry is applied lazily: without explicit sweep, a claim/complete after expiry observes expiry; getTask/listTasks expire due leases too.
16. updateTask: human-only partial content/workspace/dependency updates, `task.updated` event, revision increment, validation/cycle/terminal/CAS behavior.

Each test should set up fresh tasks with unique ids. Do not require ordering across tests. Use `sweep(future)` rather than wall-clock waits. Conformance uses actor fixtures: human `{kind:'human', id:'human-1', name:'Human One'}`, agents `{kind:'agent', id:'agent-a', name:'Agent A'}`, `{kind:'agent', id:'agent-b', name:'Agent B'}`.

## 9. Verification plan

- L1: `npm test` covers protocol validators/schemas, conformance suite against reference board and plugin service, plugin store/service/tools/routes unit tests, client bundle registration.
- L2: fake `sessionController` dispatch tests (create/prompt/error recovery), guard tests. If the plugin can be installed into a DSH profile, test the real route with curl and service with cordis_inspect.
- L3: manual GUI smoke after installing to the running DSH: sidebar entry visible, main panel renders, create task, run in new session, worker tool calls complete/heartbeat, human accept. Record what was observed and what wasn't.
