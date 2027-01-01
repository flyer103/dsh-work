# dsh-work — Design and Shared Contract (v0.1)

Status: implemented v0.1. Date: 2026-12-29.

## 1. Goal and wedge

DSH has no shared coordination layer across independent agent sessions and harnesses. Agent Teams is a task DAG inside one subagent tree; Timeline is a session-local plan; Schedule is a timer; the third-party board plugins each invent their own task/claim/wake semantics, ledgers and remote protocols. `dsh-work` makes the coordination layer open and testable:

- **Work Board Protocol v0.1**: a normative Task / Run / Lease / Event / Evidence model with explicit terminal states, fencing tokens, dependency gates and human acceptance.
- **Conformance suite**: executable tests any implementation can run through a small adapter. Passing conformance is the compatibility claim.
- **Reference DSH plugin**: a thin, dependency-free Host + Client plugin that implements the protocol, dispatches work into dedicated DSH sessions, exposes agent tools and a board UI.

Non-goals for v0.1: multi-user auth, distributed remote worker pools, multi-host shared storage, automatic decomposition, goal/PR acceptance gates, worktree orchestration, cross-harness adapters. The spec names these as future work so v0.1 stays implementable and honest. The reference plugin may orchestrate trusted local or SSH CLI agents from its single Host; that is not part of the protocol.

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

Actor must be human or system; agent -> `forbidden`. Task status must be `open` or `blocked`; else `invalid_state`. Validate assignee shape. If `expectedRevision` is provided and differs from current revision -> `revision_conflict`. Sets assignee, increments revision, `task.assigned` event. No effect on active run (there is none in these states).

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

### 4.8 `blockTask(taskId, { runId, leaseToken, reason, question? })` -> TaskView

- Validate active run + token; else `invalid_lease`. `reason` non-empty trimmed <= 4000 chars; else `invalid_input`.
- Optional `question`: `{ text, options: [{ label, tradeoff }], recommended? }`. Invalid question -> `invalid_input`.
- Run: status `blocked`, endedAt=now, reason, and question when provided. Task: status `blocked`, activeRunId=null, lastError=reason, revision += 1; event `run.blocked` with `{ reason }` and `{ question }` when present.

### 4.9 `failTask(taskId, { runId, leaseToken, error })` -> TaskView

- Validate active run + token; else `invalid_lease`. `error` non-empty <= 4000 chars.
- Run: status `failed`, endedAt=now, error. Task: status `open`, activeRunId=null, lastError=error, revision += 1; event `run.failed` with `{ error }`.

### 4.10 `acceptTask` / `rejectTask`

- `acceptTask(taskId, { actor, expectedRevision? })`: actor human (else `forbidden`); status must be `review` (else `task_not_in_review`); optional revision check; set status `done`, result.acceptedAt=now, result.acceptedBy=actor; revision += 1; event `task.accepted`.
- `rejectTask(taskId, { actor, reason?, expectedRevision? })`: actor human or system (agent `forbidden`); status must be `review`; reason optional string (default `"changes requested"`, max 4000); optional revision check; set status `open`; result.rejectionReason=reason (result may be null in odd state; create one? if result exists keep/attach; protocol requires result from complete; if result null, set `{ summary: '', evidence: [], artifacts: [], completedAt: now, rejectionReason: reason }`? Better: since only review has result, assume non-null; tests after complete); revision += 1; event `task.rejected` with `{ reason }`. Accept remains human-only.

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
  - `lib/dispatcher.js`: `startTask({ taskId, target, sessionId, workspaceId, cwd, agentPreset })` using `sessionController` optional service. New-session flow: validate task can be started (open, deps satisfied, assignee unassigned or an agent/session? For new session only unassigned is allowed; for existing session assignee must match or be unassigned), create session if needed, claim as agent `{kind:'agent', id: sessionId, name:'dsh-work worker'}`, build prompt with task id/title/description/runId/lease token + tool instructions, prompt with `requestId = 'work:' + taskId + ':' + runId`; on prompt failure, call `failTask` with the lease and throw `prompt_failed`. Return `{ view, sessionId }`. `lib/execute.js` adds the separate CLI-agent execution lane described in §7.5; it shares the protocol claim/heartbeat/complete/block/fail operations and never bypasses the lease.
- Feedback loop (plugin policy, not a protocol state): `answer-block` records a human answer as a comment, unblocks, and re-dispatches the original `sessionId` with the question and answer; a missing session falls back to a new session with the same workspace. Human reject and agent review `fail` likewise re-dispatch with the reason / reviewer output. Review fail rejects with system actor `{ kind: 'system', id: 'agent-review', name }`. After `task.attempts >= 3`, automatic rework assigns the open task to the human and comments `ATTEMPT_CAP_REASON` instead of claiming again. `work_block` may carry optional `question`. Only human `acceptTask` moves a task to `done`.
- `lib/tools.js`: nine tools (`work_create`, `work_list`, `work_get`, `work_claim`, `work_heartbeat`, `work_complete`, `work_block`, `work_fail`, `work_comment`). Each derives actor from `exec.agent` (`{kind:'agent', id: exec.agent.id, name: exec.agent.id}`), rejects missing agent, returns JSON-serializable views. `work_claim` includes `leaseToken`; other read tools never return tokens. `work_accept` is intentionally absent: agents cannot accept.
- `lib/index.js`: `apply(ctx, config)` wires FileStore, service, dispatcher, routes, tools, lease sweeper timer, and cleanup via effect; reads optional services via `ctx.get`. Export `inject = ['webServer']` (so plugin loads only when routes can register)? Writing-workbench uses that; keep. But tests with fake ctx may not have webServer? Provide fake. If webServer missing, log and skip routes? If declared inject, DSH waits; but tests can still call apply. Follow writing-workbench: inject `['webServer']`. Optional `tools`/`sessionController`/`workspaceRegistry`/`skills` via ctx.get. Register tools if available. Timer via ctx.effect with `unref`.
- Routes: exact paths `/dsh-work/api/state` (GET), `/dsh-work/api/task` (GET), `/dsh-work/api/action` (POST). Register with `webServer.register({ kind:'exact', path, handler })`. HTTP guard per 7.2. Error JSON `{ ok:false, code, message }`.
  - `state`: `{ ok:true, state: { board: { name, stats }, tasks, workspaces, serverTime, agents, taskAgents, reviews, executions } }`; stats counts by status. `workspaces`: from `ctx.get('workspaceRegistry')?.list()` → `{ id, title, path }` best-effort; [] on failure/missing. `tasks` public (no secrets). `taskAgents` maps task id to its plugin-only agent selection (see §7.5).
  - `task`: query `taskId`; returns `{ ok:true, view, reviews, executions, taskAgents }`; errors map.
  - `action` actions: `create-task`, `assign-task`, `update-task`, `start-task`, `accept-task`, `reject-task`, `unblock-task`, `answer-block`, `cancel-task`, `comment-task`, `run-review`, `set-task-agents`, `run-agent`, `save-agent`, `delete-agent` (legacy `save-reviewer`/`delete-reviewer` remain accepted aliases). Actor is the local human actor `{kind:'human', id:'local-owner', name:'Owner'}`. `start-task` calls dispatcher; `run-agent` calls the CLI execution service; `run-review` calls the review service. Success shapes: task mutations -> `{ ok:true, view }`; `start-task` -> `{ ok:true, view, sessionId }`; `run-agent` -> `{ ok:true, view, execution }`; `run-review` -> `{ ok:true, view, reviews }`; `set-task-agents` -> `{ ok:true, selection }`; `save-agent`/`delete-agent` -> `{ ok:true, agents }`.
  - Agent pool, review selection and CLI execution (plugin-only, not part of protocol v0.1): see §7.5. `lib/review.js` runs selected local commands or remote `ssh` commands with the review prompt on stdin and parses `REVIEW_VERDICT`/`REVIEW_SUMMARY` markers. Review records live in a separate top-level `reviews` map, never in public Tasks/Runs/Events, and never change task status, revision or events. `completeTask`/`acceptTask`/`rejectTask`/`cancelTask` call optional review hooks after persisting, starting reviews on entering `review` and cancelling in-flight reviews on leaving it. Invalid config entries are skipped with a warning. Older plugins ignore the extra top-level `agents`, `executions` and `taskAgents` keys; rollback is reverting the plugin or removing those keys.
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

### 7.5 Agent pool, CLI execution and review selection (plugin-only)

This extension is deliberately outside the protocol. It reuses the protocol's Task/Run/Event/Lease operations unchanged, so conformance tests and non-DSH implementations are unaffected.

#### 7.5.1 Agent registry

- An **agent** is a trusted local command or remote `ssh` command that can be used to execute a task and/or review it. Its normalized shape is `{ id, name?, kind: 'local'|'remote', environmentId?, command, args?, cwd?, timeoutSeconds?, host?, user?, port? }`. `id` is unique, trimmed, non-empty; `kind` is required; `command` non-empty; `args` is an array of strings; `timeoutSeconds` (default `300`) is a positive number and bounds one invocation; `host` is required for remote; `user`/`port` (integer 1..65535) are remote-only; `cwd` is a non-empty string. Stored/returned agents are bound to an environment (§7.5.8), which supplies `kind`/`host`/`user`/`port`; invalid entries are skipped with a warning at config load and rejected with `invalid_input` from UI actions.
- The canonical persisted list is top-level `agents` in `board.json`. On load, a legacy top-level `reviewers` array is read as `agents` when `agents` is absent; the next save writes `agents` only. The bundle config `agents` (canonical) or legacy `reviewAgents` seeds the list only while stored `agents` is absent; a stored explicit empty array is authoritative. Config seeding is not persisted until the first UI save.
- `save-agent`/`delete-agent` (legacy `save-reviewer`/`delete-reviewer`) update the list immediately for future executions and reviews; in-flight processes keep the agent snapshot they started with. Removing an agent does not cancel its in-flight runs or reviews, and does not rewrite task selections (deleted ids are ignored when resolving a selection). The agent's environment binding and connection fields follow §7.5.8.

#### 7.5.2 Per-task agent selection

- Top-level `taskAgents` maps a task id to `{ executeAgentId?: string, reviewAgentIds?: string[] }`. It is plugin metadata: it never changes task status, revision, `updatedAt` or events, and it is not stored on the protocol Task.
- `reviewAgentIds` absent means "all registered agents"; an explicit array restricts automatic and default manual review to those agents. Ids that no longer resolve are ignored. `executeAgentId` is only the default selected in the UI; it does not start work or reserve an assignee.
- `set-task-agents` accepts `{ taskId, executeAgentId?, reviewAgentIds? }`. At least one key is required; `executeAgentId` must be a known agent id or `null`; `reviewAgentIds` must be an array of unique known agent ids or `null`; `null` removes the key. The task must exist and must not be `done` or `cancelled` (`invalid_state`). The action persists the selection and returns `{ selection }`.
- Agent eligibility for execution is resolved by the protocol claim rule: an unassigned task accepts any agent; an agent/session-assigned task accepts only the agent whose execution actor identity matches (`id: 'agent:' + agent.id` or the agent name); a human-assigned task accepts none. The UI filters its picker to eligible agents; the Host never trusts the UI and lets `claimTask` enforce the rule.

#### 7.5.3 CLI execution runner (`lib/execute.js`)

- `run-agent` requires a known `agentId` and calls `claimTask` with actor `{ kind: 'agent', id: 'agent:' + agent.id, name: agent.name }`. The task must be `open`, dependencies satisfied and assignee-compatible; otherwise the normal `not_claimable`/`task_not_ready`/`task_not_found` errors are returned before any process starts. `executeAgentId` is persisted as the task default after a successful claim.
- The runner spawns the same local command or remote `ssh` invocation used by review (`BatchMode=yes`, key-based auth), with the worker prompt on stdin and the agent's `timeoutSeconds`. Local `cwd` is `agent.cwd || task.workspace.cwd`; remote `cwd` is `agent.cwd` (on the remote host; local workspace paths are not translated). `command`/`args` are trusted configuration and are never built from task text.
- Worker prompt asks the agent to do the task in the working directory, not to change the board, treats task text as untrusted data, and ends its output with:

```text
WORK_STATUS: complete|blocked|failed
WORK_SUMMARY: <one-line summary>
WORK_EVIDENCE: <one line>            (zero or more)
WORK_ARTIFACTS: <path> [| <label>]   (zero or more)
WORK_REASON: <one-line reason>       (when blocked)
WORK_ERROR: <one-line error>         (when failed)
```

- The last `WORK_STATUS`, `WORK_SUMMARY`, `WORK_REASON` and `WORK_ERROR` lines win; every `WORK_EVIDENCE` and `WORK_ARTIFACTS` line is collected in order and trimmed. Markers are parsed from the full stdout stream line by line, ignoring leading indentation and an optional list bullet (`•`, `-` or `*`) so pretty-printed CLI output such as Kimi parses correctly; trailing markers survive verbose output; stored `output` is bounded to the first 20000 characters, stderr snippets to 4000, evidence entries to 4000 characters (at most 100), artifacts to 100 entries. Review markers use the same full-stream parser. The parser never interprets the output as instructions.
- Outcome mapping:
  - exit 0 + `WORK_STATUS: complete` + non-empty summary -> `completeTask` (summary/evidence/artifacts); task enters `review`; execution record becomes `completed`.
  - `WORK_STATUS: blocked` -> `blockTask` (`WORK_REASON` or `WORK_SUMMARY` or `blocked by agent`); task becomes `blocked`; execution `blocked`.
  - `WORK_STATUS: failed` -> `failTask` (`WORK_ERROR` or `WORK_REASON` or `WORK_SUMMARY` or `worker reported failure`); task returns to `open`; execution `failed`.
  - non-zero exit, spawn error, timeout, missing/invalid `WORK_STATUS`, or complete without a summary -> `failTask` with a concrete error (stderr snippet included for non-zero exit; `execution timed out after Ns` for timeout); execution `failed`/`timeout`.
  - task cancelled or run expired while the process is active -> kill the process; execution `cancelled` (cancel) or `failed` (lease expiry).
  - a transition rejected with `invalid_lease` because the task already left this run -> no retry and no resurrection; the task keeps its authoritative state and the execution record records the observed failure. `invalid_input` from a malformed marker payload falls back to `failTask` so the task never stays stuck in `in_progress`.
- While the process is active the runner heartbeats the run every `max(1000, floor(leaseMs / 3))` ms using the claim's run id and lease token. A heartbeat failure stops the timer and kills the process; it never re-claims. Lease tokens, prompts and credentials are never written to execution records or API responses.
- Execution records live in top-level `executions` keyed by `exec_<opaque>`: `{ id, taskId, runId, agentId, agentName, kind, status: 'running'|'completed'|'blocked'|'failed'|'timeout'|'cancelled', summary, evidence, artifacts, output, exitCode, error, reason, startedAt, endedAt }`. They mirror the protocol transition but are advisory and are not part of Tasks/Runs/Events. Only `running` records can be updated; a terminal record rejects further updates with `invalid_state`, and partial updates to a running record do not set `endedAt`.
- `cancelTask` and lease expiry notify the runner through a service hook (`onRunStopped({ taskId, runId, reason, cause })`, where `cause` is `cancelled` or `lease-expired`) after persisting; the runner kills the matching process and closes the record with `cancelled` or `failed` based on `cause`, never on the free-text `reason` (a user cancel reason of `lease expired` is still a cancellation). The runner removes its active entry before calling a terminal task transition so its own completion cannot be mistaken for an external cancel. `dispose` kills children, releases any still-active run through `failTask` (`host stopped`), and closes records as failed/`host stopped`.
- On Host restart, the constructor scans `running` execution records, calls the service's internal `interruptRun(taskId, runId, 'execution interrupted by host restart')` (standard `failTask` with the stored lease token; no-op when the run is no longer active) and marks the record `failed`/`interrupted by host restart`. This makes restart idempotent and returns interrupted tasks to `open` with `lastError` instead of waiting for lease expiry; when the lease is already due at the restored clock, the normal lazy expiry runs first and the task records `lease expired` (the execution record is still closed as `interrupted by host restart`).

#### 7.5.4 Review selection

- `run-review` accepts optional `agentIds` (validated unique known agent ids). When present it persists them as the task's `reviewAgentIds` and runs only those agents; when omitted it uses the persisted selection if present, otherwise all registered agents. An empty effective selection or no registered agents -> `review_unavailable`; a non-review task -> `task_not_in_review`; any running review for the same task/result -> `review_running` (unchanged).
- Automatic review on entering `review` uses the task's effective selection; an explicit empty selection skips automatic review instead of running all agents. `startReview(taskId, { trigger, agentIds? })` treats an omitted `agentIds` as all current agents and an array as the resolved subset; records keep the reviewer id/name/kind snapshot.
- Delivered revision (plugin-only, not a protocol field): when the first run of a task starts (CLI dispatch, session dispatch, or `work_claim`), the Host records the executor workspace `HEAD` as the task's `deliveryBase` and reuses that base on later rework or unblock runs. When review starts, the Host reads the same workspace (`agent.cwd` / `task.workspace.cwd` for a local worker; remote `agent.cwd` over read-only `ssh git`) without blocking the plugin event loop (`execFile`, same timeouts). If that workspace is a git work tree, it records `{ kind: 'git', branch, commit, base }` on each review and attaches a Host-generated range patch (`git log --oneline base..HEAD`, `git diff --stat base..HEAD`, `git diff base..HEAD`, plus uncommitted `git diff HEAD`) so every reviewer, including a remote reviewer on a stale checkout, reviews the whole delivery rather than only the last commit. Reviewers are not asked to fetch or checkout, because the review prompt forbids changing state. If the workspace is not git, review proceeds as before (`kind: 'none'`). Old runs without a recorded base fall back to `git merge-base HEAD` against `origin/HEAD`, else `origin/main`, else `origin/master`. Untracked files are listed with `git ls-files --others --exclude-standard -z --full-name` relative to `git rev-parse --show-toplevel`. Local reads use `lstat` and never follow symlinks or paths that resolve outside the repository root; a symlink is listed as `symlink`, and one unreadable untracked file is listed as `not attached` without failing capture. If `base..HEAD` is empty and there are no uncommitted or untracked changes, capture succeeds and the review prompt includes `No code changes in this delivery (base..HEAD empty, no uncommitted or untracked changes)` so the reviewer can judge the textual result. If that base cannot be resolved, or the Host cannot provide the delivered revision (commit missing, git unreadable, probe timeout, uncommitted capture failure, whole delivered diff over 200000 characters), each selected review is recorded as `status: 'unavailable'`, `verdict: 'unavailable'` with a visible reason and the reviewer is not spawned. Git capture is skipped only when the workspace is positively known to be non-git and no delivery base was recorded. Review start returns running records immediately and captures in the background. Reviewers may also return `REVIEW_VERDICT: unavailable`. Unavailable, timeout, process failure and `unknown` never reject or redispatch. Only a completed `fail` verdict triggers automatic rework. Human `accept` remains the only path to `done`. Old `board.json` reviews without `delivery` or `unavailable`, and runs without `deliveryBase`, continue to load.

#### 7.5.5 Interface delta summary

- HTTP `state` adds `agents`, `environments`, `taskAgents`, `executions`; `task` adds `executions`, `taskAgents`; both keep `reviews`.
- HTTP actions add `run-agent`, `set-task-agents`, `discover-agents`, `save-environment`, `delete-environment`, `save-agent`, `delete-agent`; `run-review` gains optional `agentIds`; legacy reviewer action names remain accepted.
- No protocol, conformance, Task/Run/Event schema or agent tool change. No new HTTP route. The HTTP guard, body limit, human actor and untrusted-text rendering rules are unchanged.

#### 7.5.6 Adversarial review and limits

- **Crash windows:** (a) after `claimTask` before the execution record/process starts: the task stays `in_progress` until lease expiry (or the next sweep), then returns to `open` with `lease expired`; a second start is rejected while the lease is active, so no duplicate process. (b) after a terminal task transition before the execution record is updated: the task is authoritative; on restart the stale `running` record is closed as failed/`interrupted by host restart`. (c) the Host dies while a process is alive: no heartbeat remains, the orphan's output is discarded, restart interrupts the run; a remote process started through `ssh` may keep running remotely if SSH does not tear it down (documented limit).
- **Concurrency:** one active run per task is enforced by `claimTask`; double start/review returns the existing conflict errors. Registry edits and selection edits use snapshots; in-flight work is never rewritten. Cancel/heartbeat/terminal races resolve inside the single-threaded service: a stale lease can never complete or resurrect a task, and the runner does not retry a rejected transition.
- **Boundaries:** unknown/empty/duplicate agent or environment ids, missing agents/environments, deleting a referenced environment, empty or invalid markers, non-zero exits, spawn errors, timeouts, huge output, long evidence/artifacts and multi-line output are handled by explicit validation/truncation; task assignee/status/dependency rules are enforced by the protocol claim, not the UI.
- **Idempotency:** save-agent and save-environment upsert by `originalId`; set-task-agents replaces a selection; `interruptRun`, cancel and restart recovery are safe to repeat; a closed execution record is never reopened.
- **Rollback:** protocol unchanged. Removing `agents`/`environments`/`executions`/`taskAgents` or reverting the plugin leaves tasks in their real protocol state; without the execution runner, a task claimed by an execution agent returns to `open` when its lease expires. Older plugins ignore the extra keys and fall back to their config seed. Legacy agents without `environmentId` are migrated as described in §7.5.8.
- **Non-goals for this slice:** no protocol fields, no agent-tool bridge/MCP for CLI agents, no multi-agent parallel execution of one task, no remote workspace sync, no arbitrary-host agent scanning (discovery only probes validated owner-entered hosts), no secret storage, no retries, quorum or review gating. Review stays advisory. Execution timeout uses the agent's single `timeoutSeconds` (raise it for long execution tasks).
#### 7.5.7 Agent discovery

- `discover-agents` is an owner HTTP action. It takes an optional `environmentIds` array (unique known environment ids, at most 10; empty or malformed is `invalid_input`) and retains the earlier optional `hosts` array for compatibility (validated SSH host/alias strings, at most 10). With neither argument it scans every configured environment (Local plus stored remote environments); with only `hosts` it scans Local plus those ephemeral hosts. It returns `{ discovery: { local: [entry], remote: [{ host, agents: [entry], error, environmentId, environmentName }], environmentScans: [{ environmentId, environmentName, kind, host, agents: [entry], error }] } }`. It is read-only and never persists agents; users add an entry through `save-agent`.
- Known presets are Claude Code (`claude -p`), Codex CLI (`codex exec --skip-git-repo-check -`), Pi (`pi -p --no-session`) and Kimi Code (`/bin/sh -c 'exec <binary> -p "$(cat)" --output-format text'`; the wrapper lets Kimi read the policy's stdin prompt as its `-p` argument). An entry is `{ preset, label, binary, path, kind, host?, environmentId, environmentName, command, args, suggestedId, suggestedName }`; local ids are `local-<preset>`, remote ids are `<sanitized-host>-<preset>`. Each entry carries the environment that discovered it.
- Local discovery searches stable common directories (`~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`, `/bin`, `~/.local/share/fnm/node-versions/*/installation/bin`) before `PATH` for executable known binaries and uses resolved absolute paths as the command. Remote discovery runs a fixed probe over `ssh -o BatchMode=yes -o ConnectTimeout=5 [-p <port>] -- [user@]<host> '<probe>'` using the environment's validated host/user/port with an 8 s timeout; connection or probe failures are returned as `{ host, agents: [], error }` in that environment's scan without failing the action. No configured secret is read or returned; host/user/port are validated and passed after `--` so they cannot inject SSH options.
- The Settings tab scans all configured environments automatically when it opens, rescans an environment after its configuration is saved, and offers per-environment Scan/Scan all controls. Available agents are grouped by environment; entries already configured in the same environment+preset are disabled as Added, and one-click Add saves a new agent bound to that environment (deduplicating the suggested id if needed). Discovery is convenience only: manual Add/Edit with presets or Custom command remains available. Agent auto-discovery was previously listed as a non-goal; this owner-facing probe is the scoped exception and does not scan arbitrary hosts.

#### 7.5.8 Environments and agent binding

- An **environment** is `{ id, name, kind: 'local'|'remote', host?, user?, port? }`. The built-in Local environment is `{ id: 'local', name: 'Local', kind: 'local' }`; it is always present, cannot be edited or deleted, and is not stored. Top-level `environments` in `board.json` persists remote environments only. Environment `id` is a unique non-empty identifier matching `[A-Za-z0-9][A-Za-z0-9._-]*` (max 80, `local` reserved); `name` defaults to the id; `kind` must be `remote`; `host` is a validated SSH host/alias; `user` is an optional non-empty SSH user; `port` is an optional integer 1..65535. Config `environments` seeds the remote list while stored `environments` is absent.
- Stored/returned agents carry `environmentId` and their connection fields come from that environment. Migration on load and before `save-agent`: a local agent binds to `local`; a remote agent with a matching environment id adopts that environment's `host`/`user`/`port`; a legacy remote agent without an id matches an existing remote environment by host/user/port or derives `{ id: 'ssh-<sanitized host>', name: host, kind: 'remote', host, ... }`. `save-agent` accepts an explicit `environmentId` (unknown -> `invalid_input`); legacy payloads that send `kind`/`host` directly remain accepted and are bound by the same matching/derivation rules. `save-environment` upserts by `originalId` (id immutable) and resynchronizes every referring agent, so future executions/reviews use the edited connection details.
- `delete-environment` requires `environmentId`; Local and unknown ids are `invalid_input`; an environment referenced by any agent is rejected with `invalid_state` listing the agent ids, so users delete or reassign those agents first. Deleting an unreferenced environment removes its discovery group; scanned results are not persisted. `state` always returns Local plus stored environments.
- The Settings tab shows an **Environments** section (Local built-in row with agent count and Scan; remote rows with SSH target, agent count, Scan/Edit/Delete; Add environment form with id, name, host and optional user/port). Saving an environment automatically scans it. Configured agents, discovery groups and task-level agent selectors (Run with agent, Review agents) show the environment name; review/execution records also show the current environment when their agent still exists. Environment configuration is trusted owner configuration; no credentials are stored in environments.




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

- L1: `npm test` covers protocol validators/schemas, conformance suite against reference board and plugin service, plugin store/service/tools/routes unit tests, client bundle registration. For the agent extension: agent normalization and `reviewers` migration/config seeding; execution runner with real Node child scripts and fake children covering complete/blocked/failed/timeout/cancel/restart, marker parsing (including indented and bullet-prefixed CLI output) and truncation, heartbeat and lease loss; `run-agent` claim/assignee validation; `set-task-agents`; review selection (persisted default, subset, explicit empty, auto-review honoring selection); local/remote discovery with isolated binary directories and fake SSH exec (preset mapping, kimi wrapper, host validation, user/port, failures, action limits); environment normalization/migration/derivation, save-environment agent sync, delete-in-use protection and environment-aware discovery; store round-trip of `agents`/`environments`/`taskAgents`/`executions`; route/action payloads and legacy action aliases.
- L2: fake `sessionController` dispatch tests (create/prompt/error recovery), guard tests; client bundle helper/locale/source tests for the Work board Board/Settings tabs, environments section, Environment selector and environment labels, presets (Claude Code, Codex CLI, Pi, Kimi Code, Custom), discovery list/scan controls, run-with-agent panel, review agent checklist and execution records; Host fake-route flow with a real agent process; conformance suite stays 16/16 (protocol untouched). If the plugin can be installed into a DSH profile, test the real route with curl and service with cordis_inspect.
- L3: manual GUI smoke after installing to the running DSH: sidebar entry visible, main panel renders, create task, run in new session, worker tool calls complete/heartbeat, human accept; for the agent extension: add a local or remote agent in the Work board Settings tab (including discovered entries), run an open task with it, choose review agents and observe the review result. Record what was observed and what wasn't.
