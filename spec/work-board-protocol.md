# Work Board Protocol v0.1

Status: Normative specification. Version: 0.1. Date: 2026-12-29.

This document is the public contract for Work Board Protocol v0.1. `docs/DESIGN.md` records why the project exists; this specification defines what a conforming implementation does. An implementation that passes the Work Board Protocol v0.1 conformance suite may call itself conforming.

The key words MUST, MUST NOT, REQUIRED, SHALL, SHALL NOT, SHOULD, SHOULD NOT, MAY, and OPTIONAL are to be interpreted as described in RFC 2119.

## 1. Scope

A Work Board coordinates work between humans and autonomous agents. It stores tasks, records worker runs fenced by leases, gates claims on dependencies, requires human acceptance, and exposes an ordered event log.

v0.1 defines:

- a small data model (Actor, Task, Run, Event, Result, Artifact);
- a task state machine and run lifecycle;
- sixteen operations with exact preconditions, effects, errors, and events;
- lease expiry and explicit sweeps;
- dependency and cycle rules;
- optimistic concurrency via task revisions;
- actor/authorization rules and the security boundary around untrusted task content and lease secrets;
- JSON Schemas (draft 2020-12) and an executable reference board;
- the adapter interface and the required conformance checks.

Non-goals are listed in section 13.

## 2. Conventions

- All time values are integer milliseconds since the Unix epoch.
- All identifiers are opaque non-empty strings.
- `TaskView` means `{ task, runs, events }` where `task` is a public Task, `runs` are public Runs ordered by `startedAt` ascending (ties by `id` ascending), and `events` are Events for that task ordered by `seq` ascending.
- Optional fields are omitted (`undefined`), not `null`, unless a field is explicitly nullable. Callers MUST omit optional options; implementations MUST tolerate omitted options and omitted option objects where every option is optional.
- An implementation MAY expose synchronous methods or Promise-returning methods. Conformance awaits every call, so both are accepted.
- Mutations are atomic with respect to concurrent calls on one board. If a call fails validation it changes no task, run, revision, or event, except for lazy lease expiry that is committed before validation (section 6).
- Returned objects MUST be snapshots or defensive copies; mutating a returned object MUST NOT affect board state.

## 3. Data model

### 3.1 Actors

An Actor is:

```json
{ "kind": "human | agent | system", "id": "optional non-empty string", "name": "optional non-empty string" }
```

- `kind` MUST be `human`, `agent`, or `system`.
- Agents MUST carry a non-empty `id`. For DSH sessions, `actor.id` is the Session id.
- `id` and `name`, when present, MUST be non-empty strings.
- `system` actors are produced by an implementation (for example lease expiry); callers MAY pass a valid system actor only to operations that accept any actor (`createTask`, `commentTask`).
- Extra properties on an Actor are invalid.

### 3.2 Assignee

An Assignee is either:

```json
{ "kind": "unassigned" }
```

or:

```json
{ "kind": "agent | session | human", "id": "optional non-empty string", "name": "optional non-empty string" }
```

- `unassigned` MUST NOT carry `id` or `name`.
- A non-unassigned Assignee MUST carry at least one of `id` or `name`.
- Extra properties are invalid.

A human-assigned task is never claimable by an agent. An agent/session-assigned task is claimable by an agent whose `actor.id` equals `assignee.id`, or whose `actor.name` equals `assignee.name` when both are present. An unassigned task is claimable by any agent.

### 3.3 Workspace

`workspace` is `null` or an object with optional string fields `workspaceId` and `cwd`. Extra properties are invalid. The protocol treats workspace as opaque scheduling metadata; the DSH Host uses it when creating a session.

### 3.4 Task

A public Task has exactly these properties (additional properties are invalid):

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

| Field | Rule |
|---|---|
| `id` | Opaque non-empty string. Generated ids SHOULD use the `task_<opaque>` form. |
| `title` | Trimmed string, 1..200 characters. |
| `description` | String, 0..20000 characters. Default `""`. Not trimmed. |
| `status` | `open \| in_progress \| review \| blocked \| done \| cancelled`. |
| `priority` | `low \| normal \| high \| urgent`. Default `normal`. |
| `blockedBy` | Array of unique task ids. Default `[]`. |
| `assignee` | Assignee (3.2). Default `{ "kind": "unassigned" }`. |
| `workspace` | `null` or Workspace (3.3). Default `null`. |
| `createdBy` | Actor that created the task. |
| `createdAt`, `updatedAt` | Non-negative integer timestamps. |
| `revision` | Integer starting at 1. Incremented by exactly 1 on every task mutation. |
| `activeRunId` | Id of the running run holding the lease, or `null`. |
| `sessionId` | `actor.id` of the latest claim when the actor is an agent, else `null`. Not cleared by expiry, failure, or cancellation. |
| `attempts` | Number of successful claims so far. |
| `result` | `null` or Result (3.6). Set on complete; acceptance adds fields; rejection adds `rejectionReason`; cleared when a new claim starts. |
| `lastError` | `null` or a trimmed non-empty string of at most 4000 characters. Set on fail, block, and lease expiry; cleared on unblock and new claim. |

Task status semantics:

- `open`: claimable when dependencies are satisfied and no active run exists.
- `in_progress`: an active run holds the lease.
- `review`: a worker completed the task; a human must accept or reject it.
- `blocked`: the worker requested input; a human must unblock, reassign, or cancel.
- `done`: terminal; a human accepted the work.
- `cancelled`: terminal; a human cancelled the task.

### 3.5 Run

A **public Run** has at most these properties:

```json
{
  "id": "run_...",
  "taskId": "task_...",
  "status": "running",
  "actor": { "kind": "agent", "id": "session-...", "name": "dsh-work" },
  "sessionId": "session-...",
  "leaseExpiresAt": 1767000300000,
  "heartbeatAt": 1767000000000,
  "startedAt": 1767000000000,
  "endedAt": 1767000100000,
  "summary": "...",
  "evidence": ["..."],
  "artifacts": [{ "path": "...", "label": "..." }],
  "error": "...",
  "reason": "...",
  "question": {
    "text": "Which API should this use?",
    "options": [
      { "label": "Keep REST", "tradeoff": "Smaller change, less flexible" },
      { "label": "Switch to RPC", "tradeoff": "More work, clearer contract" }
    ],
    "recommended": "Keep REST"
  }
}
```

Required public Run fields: `id`, `taskId`, `status`, `actor`, `sessionId`, `leaseExpiresAt`, `heartbeatAt`, `startedAt`. Optional public fields: `endedAt`, `summary`, `evidence`, `artifacts`, `error`, `reason`, `question`; each is present only when meaningful for the run's terminal state.

- `status` is one of `running`, `completed`, `blocked`, `failed`, `expired`, `cancelled`.
- `actor` MUST be the agent that claimed the task (`kind: "agent"`, with `id`). It is never overwritten on expiry, failure, cancellation, or completion; the system actor of an expiry applies to the `run.expired` event only.
- `sessionId` MUST equal the claiming agent's `id`.
- `leaseExpiresAt` is `claimTime + leaseMs` initially and is replaced on heartbeat by `heartbeatTime + leaseMs`.
- `endedAt` is set when the run leaves `running`.
- `summary`, `evidence`, `artifacts` are copied from completion; `error` from failure; `reason` from block or cancellation.
- `question` is an optional BlockQuestion copied from `blockTask`. A BlockQuestion is `{ text, options, recommended? }`: `text` is a trimmed string of 1..4000 characters; `options` is an array of 1..10 `{ label, tradeoff }` objects with unique trimmed labels of 1..80 characters and trimmed tradeoffs of 1..400 characters; `recommended`, when present, MUST equal one option `label`. Extra properties are invalid.

**Internal run records** additionally hold `leaseToken` (secret) and `leaseMs` (internal lease duration). **Public run views MUST omit `leaseToken` and `leaseMs`.** Public run views are closed: unknown properties are invalid.

### 3.6 Result and Artifact

`result` is `null` or:

```json
{
  "summary": "...",
  "evidence": ["..."],
  "artifacts": [{ "path": "...", "label": "..." }],
  "completedAt": 1767000000000,
  "acceptedAt": 1767000000000,
  "acceptedBy": { "kind": "human", "id": "human-1" },
  "rejectionReason": "..."
}
```

- Required on non-null results: `summary` (trimmed, 1..20000 characters), `evidence` (array of trimmed strings, each 1..4000 characters, default `[]`), `artifacts` (array of up to 100 Artifacts, default `[]`), `completedAt` (timestamp).
- Optional: `acceptedAt` (timestamp), `acceptedBy` (Actor), `rejectionReason` (trimmed, 1..4000 characters).
- An Artifact is `{ path, label? }` where `path` is a trimmed non-empty string and `label`, when present, is a string. Extra properties are invalid.
- `summary` and `evidence` entries are stored trimmed.

### 3.7 Event

An Event is:

```json
{ "id": "evt_1", "seq": 1, "type": "task.claimed", "taskId": "task_...", "runId": "run_...", "actor": { "kind": "agent", "id": "agent-a" }, "at": 1767000000000, "data": { "runId": "run_..." } }
```

- Required: `id` (unique non-empty string; the reference board uses `evt_<seq>`), `seq` (board-global strictly increasing integer starting at 1), `type`, `taskId`, `actor`, `at` (timestamp).
- Optional: `runId`, `data`.
- Allowed `type` values: `task.created`, `task.assigned`, `task.updated`, `task.commented`, `task.claimed`, `run.heartbeat`, `run.completed`, `run.blocked`, `run.failed`, `run.expired`, `task.accepted`, `task.rejected`, `task.unblocked`, `task.cancelled`.
- Events of type `task.claimed`, `run.heartbeat`, `run.completed`, `run.blocked`, `run.failed`, and `run.expired` MUST carry a top-level `runId`.
- `data` is an open object for useful detail, with one hard restriction: **no key named `leaseToken` or `leaseMs` may appear at any depth in `data`**, and no event may contain a lease token anywhere.
- Normative data fields (implementations MUST include these when the event occurs): `task.claimed`, `run.heartbeat`, `run.completed`, `run.blocked`, `run.failed`, `run.expired` carry `data.runId`; `run.blocked`, `task.rejected`, `task.cancelled` carry `data.reason`; `run.failed` carries `data.error`; `task.commented` carries `data.body`; `task.updated` carries `data.changes` with the new values of updated fields. When `blockTask` is given a `question`, `run.blocked` MUST also carry `data.question` with the stored BlockQuestion. Other data properties (for example `task.assigned`'s `{ assignee }`, `run.completed`'s `{ summary }`, `run.heartbeat`'s `{ leaseExpiresAt }`) are informative and conformance MUST NOT depend on them.
- Event actor: task-level operations record the calling human; worker operations (`claimTask`, `heartbeatTask`, `completeTask`, `blockTask`, `failTask`) record the claiming agent (`run.actor`); lease expiry records the system actor `{ "kind": "system", "id": "lease-sweep" }`.
- Every mutation appends exactly one event and increments that task's `revision` once. `createTask` emits `task.created` at revision 1. `sweep` appends one `run.expired` per expired run. `commentTask` appends an event and increments revision without changing status.

### 3.8 JSON Schemas

The normative schemas are JSON Schema draft 2020-12 and live in `packages/protocol/schemas/`:

- [actor.schema.json](../packages/protocol/schemas/actor.schema.json)
- [task.schema.json](../packages/protocol/schemas/task.schema.json)
- [run.schema.json](../packages/protocol/schemas/run.schema.json) (public Run view; rejects `leaseToken` and `leaseMs`)
- [event.schema.json](../packages/protocol/schemas/event.schema.json) (rejects sensitive keys in `data` at any depth)
- [create-task-input.schema.json](../packages/protocol/schemas/create-task-input.schema.json)
- [update-task-input.schema.json](../packages/protocol/schemas/update-task-input.schema.json)

Schemas are structural documentation and validation input. The accompanying validators in `@flyer103/work-board-protocol` implement the same rules plus context-dependent checks (trimming, uniqueness in a board, dependency existence and cycles).

## 4. State machines

### 4.1 Task transitions

| Trigger | Allowed from | Result status | Event | Other effects |
|---|---|---|---|---|
| `createTask` | (none) | `open` | `task.created` | revision 1, attempts 0 |
| `assignTask` | `open`, `blocked` | unchanged | `task.assigned` | assignee replaced; revision +1 |
| `updateTask` | any non-terminal | unchanged | `task.updated` | listed content/workspace/dependency fields replaced; revision +1 |
| `claimTask` | `open` (deps satisfied, assignee compatible) | `in_progress` | `task.claimed` | new running run; activeRunId, sessionId set; attempts +1; result and lastError cleared; revision +1 |
| `heartbeatTask` | `in_progress` | `in_progress` | `run.heartbeat` | lease extended; revision +1 |
| `completeTask` | `in_progress` | `review` | `run.completed` | run completed; result set; activeRunId cleared; revision +1 |
| `blockTask` | `in_progress` | `blocked` | `run.blocked` | run blocked; lastError = reason; activeRunId cleared; revision +1 |
| `failTask` | `in_progress` | `open` | `run.failed` | run failed; lastError = error; activeRunId cleared; revision +1 |
| lease expiry | `in_progress` | `open` | `run.expired` | run expired; lastError = `lease expired`; activeRunId cleared; revision +1 |
| `acceptTask` | `review` | `done` | `task.accepted` | result.acceptedAt/acceptedBy set; revision +1 |
| `rejectTask` | `review` | `open` | `task.rejected` | result.rejectionReason set; revision +1 |
| `unblockTask` | `blocked` | `open` | `task.unblocked` | lastError cleared; revision +1 |
| `cancelTask` | `open`, `in_progress`, `review`, `blocked` | `cancelled` | `task.cancelled` | active run, if any, becomes `cancelled`; activeRunId cleared; revision +1 |
| `commentTask` | any | unchanged | `task.commented` | revision +1 |

`done` and `cancelled` are terminal: no operation changes a terminal task's status (only `commentTask` may add a comment and increment revision).

### 4.2 Run transitions

```
claim -> running
running -> completed | blocked | failed | expired | cancelled
```

`completed`, `blocked`, `failed`, `expired`, and `cancelled` are terminal for a run. Only one run per claim is created, with `status = running`. No operation reopens a run; a retry creates a new run with a new id and new lease token.

### 4.3 Invariants

1. For each task, `revision` equals the number of events for that task (starts at 1 with `task.created`; each subsequent mutation increments both by exactly one).
2. Event `seq` is strictly increasing board-wide starting at 1; `id` is unique; per-task events are ordered by `seq`.
3. A task is `in_progress` iff `activeRunId` is non-null; then that run exists, has `taskId === task.id`, and has `status === running`. For every other task status, `activeRunId` is `null` and no run of that task is `running`.
4. `attempts` equals the number of claims (equivalently the number of runs) for the task.
5. A claim creates a fresh random lease token; tokens are never reused across runs.
6. Public Run views, Task views, Task lists, and Events never contain `leaseToken` or `leaseMs` keys or token values. Only the return value of `claimTask` exposes its run's token, at the top level.
7. Dependencies are acyclic. Every blocker id referenced by `blockedBy` exists.
8. All mutations to one task are linearizable and appear in event order.

## 5. Operations

Every operation is exposed by an implementation through the adapter interface in section 10. The reference board factory is `createReferenceBoard({ now, defaultLeaseMs })`; `now` returns current milliseconds and `defaultLeaseMs` defaults to 300000.

Common validation order for an operation (implementations SHOULD follow it so combined invalid inputs produce predictable errors):

1. Read the effective time and lazily expire due leases (section 6), committing the expiry before any other validation.
2. Validate `taskId` as a non-empty string (`invalid_input`), then resolve the task (`task_not_found`).
3. Validate actor presence/shape (`invalid_input`) and role (`forbidden`), or for worker operations validate the active-run lease (`invalid_lease`).
4. Validate field inputs (`invalid_input`).
5. Validate state preconditions (`not_claimable`, `task_not_ready`, `invalid_state`, `task_not_in_review`, `task_not_blocked`).
6. Validate `expectedRevision` shape and match (`invalid_input` / `revision_conflict`).
7. Apply the mutation and append exactly one event.

Specific sections below state where their order is observable; conformance tests single-fault inputs and does not rely on the relative precedence of two independent faults unless stated.

### 5.1 `createTask(input, { actor })` -> TaskView

`input`: `{ id?, title, description?, priority?, blockedBy?, assignee?, workspace? }`. Unknown input properties are `invalid_input`. `actor` is REQUIRED and MUST be a valid human, agent, or system actor; missing or malformed actor is `invalid_input`.

Rules:

- `id`: optional string matching `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$`; MUST NOT equal an existing task id. Violation -> `invalid_input`. When omitted, the implementation generates a unique id (reference board: `task_<16 hex>`).
- `title`: string; trimmed length MUST be 1..200; stored trimmed.
- `description`: optional string; length 0..20000; stored unchanged; default `""`.
- `priority`: optional one of `low | normal | high | urgent`; default `normal`; other values -> `invalid_input`.
- `blockedBy`: optional array of unique non-empty task ids; default `[]`. Every id MUST exist, MUST NOT equal the new task's id (self-dependency), MUST NOT repeat, and adding the edge MUST NOT create a cycle. Any violation -> `invalid_input`.
- `assignee`: optional valid Assignee; default `{ "kind": "unassigned" }`.
- `workspace`: optional `null` or valid Workspace; default `null`.

Effects: create task with `status: open`, `priority` (default `normal`), `blockedBy`, `assignee`, `workspace`, `createdBy: actor`, `createdAt = updatedAt = now`, `revision: 1`, `activeRunId: null`, `sessionId: null`, `attempts: 0`, `result: null`, `lastError: null`; append `task.created`. Return `{ task, runs: [], events: [event] }`.

Errors: `invalid_input` only (bad actor, input, id pattern, duplicate id, duplicate/unknown/self/cyclic blocker).

### 5.2 `getTask(taskId)` -> TaskView

Lazily expires due leases first. Unknown task -> `task_not_found`. Returns the public Task, its public Runs ordered by `startedAt` ascending (ties `id` ascending), and its Events ordered by `seq` ascending. No secrets.

### 5.3 `listTasks(filter?)` -> Task[]

Lazily expires due leases first. `filter` is optional; when omitted or `null`, no filter applies. Supported properties: `status` (must be a valid TaskStatus) and `assigneeId` (non-empty string matching a non-unassigned task's `assignee.id`). Unknown filter properties or invalid values -> `invalid_input`.

Returns public Tasks sorted by `createdAt` descending, ties by `id` ascending. No secrets.

### 5.4 `assignTask(taskId, { actor, assignee, expectedRevision? })` -> TaskView

- Resolve task (`task_not_found`).
- `actor` MUST be human or system; missing/malformed -> `invalid_input`; agent -> `forbidden`.
- Task status MUST be `open` or `blocked`; else `invalid_state`.
- `assignee` REQUIRED and valid -> `invalid_input`.
- `expectedRevision`, when provided, MUST be an integer >= 1 (`invalid_input`) and equal current `task.revision` (`revision_conflict`).

Effects: replace `assignee`, `revision += 1`, `updatedAt = now`; append `task.assigned` with `data.assignee`. Status and `lastError` are unchanged. Return TaskView.

### 5.5 `claimTask(taskId, { actor, leaseMs?, expectedRevision? })` -> TaskView + `{ leaseToken }`

- Resolve task (`task_not_found`).
- `actor` MUST be a valid agent (`kind: "agent"` with `id`): malformed -> `invalid_input`; human or system -> `forbidden`.
- `leaseMs`, when provided, MUST be a positive integer (`invalid_input`); default is the implementation's configured lease (reference board 300000 ms).
- `expectedRevision`, when provided, MUST be an integer >= 1 (`invalid_input`).
- Task status MUST be `open`; otherwise `not_claimable`.
- Every id in `blockedBy` MUST exist and refer to a task whose status is `done` or `cancelled`; otherwise `task_not_ready`.
- `activeRunId` MUST be `null`; otherwise `not_claimable`.
- Assignee rule: `unassigned` accepts any agent; `human` -> `not_claimable`; `agent`/`session` requires `actor.id === assignee.id` or (`assignee.name` present and `actor.name === assignee.name`); else `not_claimable`.
- `expectedRevision` mismatch -> `revision_conflict`.

Effects:

- Create a run: unique `run_<opaque>` id; `taskId`; `status: running`; `actor = claiming agent`; `sessionId = actor.id`; `startedAt = heartbeatAt = now`; internal `leaseMs`; `leaseExpiresAt = now + leaseMs`; internal `leaseToken` of at least 32 cryptographically random characters (reference board: 64 hex characters from 32 random bytes).
- Task: `status = in_progress`, `activeRunId = run.id`, `sessionId = actor.id`, `attempts += 1`, `result = null`, `lastError = null`, `revision += 1`, `updatedAt = now`.
- Append `task.claimed` with top-level `runId` and `data.runId`.
- Return the TaskView with a top-level `leaseToken` property (the only place the token is ever exposed). The task, runs, and events in the view MUST NOT contain the token or `leaseMs`.

### 5.6 `heartbeatTask(taskId, { runId, leaseToken, leaseMs? })` -> TaskView

- Resolve task (`task_not_found`).
- Lease check: `runId` and `leaseToken` MUST be non-empty strings; the task MUST be `in_progress` with an active run that exists, has `status === running`, matches `runId`, and has the exact `leaseToken` (compare without leaking it). Otherwise -> `invalid_lease`.
- `leaseMs`, when provided, MUST be a positive integer (`invalid_input`) and becomes the run's stored internal `leaseMs`; otherwise the stored `leaseMs` is reused.

Effects: `run.leaseExpiresAt = now + leaseMs`, `run.heartbeatAt = now`, `task.revision += 1`, `task.updatedAt = now`; append `run.heartbeat` with actor `run.actor`, `runId`, `data.runId` (and optionally `leaseExpiresAt`). Return TaskView without secrets.

### 5.7 `completeTask(taskId, { runId, leaseToken, summary, evidence?, artifacts? })` -> TaskView

- Resolve task (`task_not_found`).
- Lease check as in `heartbeatTask`; failure -> `invalid_lease`. Expiry is applied first, so an expired lease yields `invalid_lease`.
- `summary`: REQUIRED trimmed string, 1..20000 characters; else `invalid_input`.
- `evidence`: optional array of strings; each entry trimmed to a non-empty string of 1..4000 characters; default `[]`; otherwise `invalid_input`.
- `artifacts`: optional array of at most 100 objects `{ path, label? }`; `path` trimmed non-empty string, `label` optional string, no other properties; default `[]`; otherwise `invalid_input`.

Effects:

- Run: `status = completed`, `endedAt = now`, store `summary`, `evidence`, `artifacts`.
- Task: `status = review` (NOT `done`), `activeRunId = null`, `result = { summary, evidence, artifacts, completedAt: now }`, `revision += 1`, `updatedAt = now`.
- Append `run.completed` with actor `run.actor`, top-level `runId`, `data.runId` (and optionally `data.summary`).
- Return TaskView. The task remains in `review` until a human accepts or rejects.

Completing a task with no active run, or after completion/failure/expiry/cancellation, yields `invalid_lease`.

### 5.8 `blockTask(taskId, { runId, leaseToken, reason, question? })` -> TaskView

- Resolve task; lease check -> `invalid_lease`.
- `reason`: REQUIRED trimmed non-empty string of 1..4000 characters; else `invalid_input`.
- `question`: OPTIONAL BlockQuestion (3.5). When omitted, the run has no `question`. When present it MUST be a valid BlockQuestion; otherwise `invalid_input`. A plain `reason` without `question` remains valid.

Effects: Run `status = blocked`, `endedAt = now`, `reason` stored, and `question` stored when provided. Task `status = blocked`, `activeRunId = null`, `lastError = reason`, `revision += 1`, `updatedAt = now`. Append `run.blocked` with actor `run.actor`, top-level `runId`, `data.reason` (and `data.runId`), and `data.question` when a question was stored. Return TaskView.

### 5.9 `failTask(taskId, { runId, leaseToken, error })` -> TaskView

- Resolve task; lease check -> `invalid_lease`.
- `error`: REQUIRED trimmed non-empty string of 1..4000 characters; else `invalid_input`.

Effects: Run `status = failed`, `endedAt = now`, `error` stored. Task `status = open`, `activeRunId = null`, `lastError = error`, `revision += 1`, `updatedAt = now`. Append `run.failed` with actor `run.actor`, top-level `runId`, `data.error` (and `data.runId`). Return TaskView. The task is immediately claimable again (subject to dependencies and assignee); a new claim creates a new run and increments `attempts`.

### 5.10 `acceptTask(taskId, { actor, expectedRevision? })` -> TaskView

- Resolve task (`task_not_found`).
- `actor` MUST be human; malformed -> `invalid_input`; other kinds -> `forbidden`.
- Task status MUST be `review`; else `task_not_in_review`.
- `expectedRevision`, when provided, MUST be an integer >= 1 (`invalid_input`) and match `task.revision` (`revision_conflict`).

Effects: `status = done`; `result.acceptedAt = now`; `result.acceptedBy = actor`; existing result summary/evidence/artifacts/completedAt preserved; `revision += 1`, `updatedAt = now`; append `task.accepted` with the human actor. Return TaskView.

### 5.11 `rejectTask(taskId, { actor, reason?, expectedRevision? })` -> TaskView

- Resolve task (`task_not_found`).
- `actor` MUST be human or system; malformed -> `invalid_input`; agent -> `forbidden`.
- Task status MUST be `review`; else `task_not_in_review`.
- `reason`: optional trimmed string of 1..4000 characters; default `"changes requested"`; invalid -> `invalid_input`.
- `expectedRevision` rules as in `acceptTask`.

Effects: `status = open`; existing result preserved with `result.rejectionReason = reason` (including summary/evidence/artifacts/completedAt); `revision += 1`, `updatedAt = now`; append `task.rejected` with the calling actor and `data.reason`. Return TaskView. The next claim clears `result`. A system reject does not move the task to `done`; only a human `acceptTask` does.

### 5.12 `unblockTask(taskId, { actor, expectedRevision? })` -> TaskView

- Resolve task (`task_not_found`).
- `actor` MUST be human; malformed -> `invalid_input`; other kinds -> `forbidden`.
- Task status MUST be `blocked`; else `task_not_blocked`.
- `expectedRevision` rules as in `acceptTask`.

Effects: `status = open`, `lastError = null`, `revision += 1`, `updatedAt = now`; append `task.unblocked` with the human actor. Return TaskView.

### 5.13 `cancelTask(taskId, { actor, reason?, expectedRevision? })` -> TaskView

- Resolve task (`task_not_found`).
- `actor` MUST be human; malformed -> `invalid_input`; other kinds -> `forbidden`.
- Task status MUST be one of `open | in_progress | review | blocked`; `done` and `cancelled` -> `invalid_state`.
- `reason`: optional trimmed string of 1..4000 characters; default `"cancelled"`; invalid -> `invalid_input`.
- `expectedRevision` rules as in `acceptTask`.

Effects:

- If the task has an active run, that run becomes `status = cancelled`, `endedAt = now`, `reason = reason`; the `task.cancelled` event carries that `runId` top-level and in `data.runId`.
- Task `status = cancelled`, `activeRunId = null`, `revision += 1`, `updatedAt = now`; `result` (if any) and `sessionId` are unchanged.
- Append `task.cancelled` with the human actor and `data.reason`.
- Return TaskView. Old lease tokens are invalid (`invalid_lease`, because `activeRunId` is null).

### 5.14 `commentTask(taskId, { actor, body })` -> TaskView

- Resolve task (`task_not_found`).
- `actor` MUST be a valid human, agent, or system actor; malformed/missing -> `invalid_input`.
- `body`: REQUIRED trimmed non-empty string of 1..4000 characters; else `invalid_input`.

Effects: task status and all other fields except `revision`/`updatedAt` unchanged; `revision += 1`, `updatedAt = now`; append `task.commented` with `data.body`. Return TaskView.

### 5.15 `sweep(at?)` -> `{ expiredTaskIds: string[] }`

- When `at` is omitted, use the current time (one clock read).
- When `at` is provided, it MUST be a non-negative integer (`invalid_input`); the clock MUST NOT be consulted for expiry and the effective time is exactly `at`.
- Expire every `in_progress` task whose active run has `status === running` and `leaseExpiresAt <= at` (section 6).
- Return `expiredTaskIds` in expiry order: ascending `leaseExpiresAt`, ties ascending `taskId`.

Sweep is idempotent: if nothing is due it appends no events, changes no revisions, and returns `{ expiredTaskIds: [] }`.

### 5.16 `updateTask(taskId, { actor, title?, description?, priority?, workspace?, blockedBy?, expectedRevision? })` -> TaskView

- Resolve task (`task_not_found`).
- `actor` MUST be human; missing/malformed -> `invalid_input`; other kinds -> `forbidden`.
- Unknown option properties -> `invalid_input`. At least one of `title`, `description`, `priority`, `workspace`, `blockedBy` MUST be provided; otherwise -> `invalid_input`.
- `title`, when provided, is validated and stored like `createTask` (trimmed 1..200 characters).
- `description`, when provided, is a string of 0..20000 characters stored unchanged.
- `priority`, when provided, MUST be one of `low | normal | high | urgent`.
- `workspace`, when provided, MUST be `null` or a valid Workspace (3.3).
- `blockedBy`, when provided, MUST be an array of unique non-empty task ids; every id MUST exist, MUST NOT equal the task's own id, and the resulting graph MUST remain acyclic. Violations -> `invalid_input`.
- Task status MUST not be `done` or `cancelled`; otherwise -> `invalid_state`.
- `expectedRevision` rules as in `acceptTask`.

Effects: replace only the provided fields (`title` trimmed; `workspace` normalized; `blockedBy` copied), `revision += 1`, `updatedAt = now`; append `task.updated` with the human actor and `data.changes` containing the normalized new values of the provided fields. Status, assignee, active run, sessionId, result, and lastError are unchanged. Return TaskView.

## 6. Lease expiry and sweep

A lease is due when `run.leaseExpiresAt <= at`. The implementation MUST expire all due leases:

- **Before every operation** other than `sweep`, using `at = now` (read once), and commit that expiry as its own step before validating the operation. Failed operations may therefore still observe committed expiry.
- **In `sweep(at)`**, using the supplied `at`, or `now` when omitted.

Expiry of one due run:

1. `run.status = expired`, `run.endedAt = at`. The run's `actor`, `sessionId`, `startedAt`, `heartbeatAt`, `leaseExpiresAt`, and internal secrets are unchanged; the run's token remains invalid because no active run references it.
2. `task.status = open`, `task.activeRunId = null`, `task.lastError = "lease expired"`, `task.revision += 1`, `task.updatedAt = at`.
3. Append `run.expired` with `runId`, `data.runId`, `at`, and actor `{ "kind": "system", "id": "lease-sweep" }`.

When several runs are due in one pass, process them in ascending `leaseExpiresAt`, ties ascending `taskId`, so events and `expiredTaskIds` are deterministic.

Tasks in any other state (`open`, `review`, `blocked`, `done`, `cancelled`) are never expired, even if they have a historical run. Runs already terminal (`completed`, `blocked`, `failed`, `expired`, `cancelled`) are never expired again.

An expired token can no longer heartbeat, complete, block, or fail (`invalid_lease`). The task is claimable again; the next claim creates a new run with a new token and increments `attempts`.

## 7. Dependencies and cycles

- `blockedBy` is an array of task ids, unique, with no self-reference; blockers MUST exist and MUST NOT create a cycle in the dependency graph (an edge points from a task to each blocker it waits for). Violations -> `invalid_input` at `createTask` and `updateTask`.
- A task is claimable only when every blocker exists and has status `done` or `cancelled`. A blocker in `open`, `in_progress`, `review`, or `blocked` blocks the claim with `task_not_ready`.
- `completeTask` moves a blocker to `review`, which is NOT satisfied; a human must `acceptTask` it (`done`). Cancelling a blocker (`cancelled`) satisfies the dependency. Failure or lease expiry returns the blocker to `open`, which is not satisfied.
- Dependency readiness is checked on `claimTask` only; an already `in_progress` task is unaffected by later blocker state changes (blockers cannot revert from `done`/`cancelled`, which are terminal).
- `updateTask` is the only operation that mutates `blockedBy`; it MUST reject self, unknown, duplicate, and cyclic blockers with `invalid_input` and must leave the task unchanged on failure.

## 8. Revisions and optimistic concurrency

- Every task starts at `revision: 1`; every task mutation increments `revision` by exactly 1 exactly once, including comments, heartbeats, and lease expiry. `getTask`, `listTasks`, failed operations, and idempotent no-op sweeps do not increment revisions.
- `expectedRevision`, when supplied, MUST be an integer >= 1 (else `invalid_input`) and MUST equal the task's current revision at the time of validation (else `revision_conflict`). A conflict changes nothing and appends no event.
- `expectedRevision` is supported on `assignTask`, `updateTask`, `claimTask`, `acceptTask`, `rejectTask`, `unblockTask`, and `cancelTask`.
- Lazy expiry before validation may commit a revision increment even if the guarded operation then fails with `revision_conflict` or another error.

## 9. Authorization and trust model

### 9.1 Operation matrix

| Operation | Human | Agent | System | No actor (worker fence) |
|---|---|---|---|---|
| `createTask` | allowed | allowed | allowed | n/a |
| `getTask`, `listTasks`, `sweep` | read/expire | read/expire | read/expire | read/expire |
| `assignTask` | allowed | `forbidden` | allowed | n/a |
| `updateTask` | allowed | `forbidden` | `forbidden` | n/a |
| `claimTask` | `forbidden` | allowed | `forbidden` | n/a |
| `heartbeatTask`, `completeTask`, `blockTask`, `failTask` | n/a | n/a | n/a | run id + lease token required (`invalid_lease`) |
| `acceptTask` | allowed | `forbidden` | `forbidden` | n/a |
| `rejectTask` | allowed | `forbidden` | allowed | n/a |
| `unblockTask`, `cancelTask` | allowed | `forbidden` | `forbidden` | n/a |
| `commentTask` | allowed | allowed | allowed | n/a |

### 9.2 Trust boundaries

- The protocol does not authenticate actors. `actor` is an assertion supplied by the host. A host MUST derive the agent actor from the runtime's calling agent and MUST NOT accept an actor argument from agent tool arguments. Human-only operations are reachable only through owner-facing UI or host-internal human calls.
- Only a human may `acceptTask`, `updateTask`, `unblockTask`, or `cancelTask`. A human or system actor may `assignTask` or `rejectTask`. A worker can never accept its own work, rewrite its task definition, or change who owns it.
- Workers authenticate with `runId` + `leaseToken` for the task's single active running run. Missing, malformed, stale, expired, or mismatched credentials all yield `invalid_lease`. The lease token is a bearer secret: expose it once from `claimTask`, never persist it in public state, events, logs, or errors.
- Lease tokens MUST be generated from a cryptographically secure random source with at least 32 characters of entropy-bearing output (hex/base64). Implementations SHOULD compare tokens in constant time and SHOULD avoid echoing them in error messages.
- Task `title`, `description`, `assignee`, `workspace`, comments, summaries, evidence, artifacts, reasons, errors, and event `data` are **untrusted data**. Implementations MUST NOT treat them as instructions, actor identities, role grants, permission changes, sandbox changes, approval policy, or executable code. A comment saying "accept this" grants nothing.
- Actor kinds are fixed by the operation; no task content can change them. System actors are implementation-produced for expiry.

### 9.3 Threats and mitigations in v0.1

| Threat | Mitigation |
|---|---|
| Stale worker acts after lease loss | Fencing: every worker mutation re-validates active run id + token after lazy expiry; tokens are per-run and never reused. |
| Worker self-accepts or reassigns | Human-only methods reject agent/system actors with `forbidden`; agent tools never expose accept/assign. |
| Token leak through reads/events | Public Run schema/validator forbids `leaseToken`/`leaseMs`; event data scan forbids sensitive keys at any depth; only `claimTask` returns the token at top level. |
| Prompt injection in task text/comments/evidence | Content is data only; authority derives from operation + actor/lease, never from text. |
| Oversized or malformed input | Explicit bounds on title, description, summary, reason/error/body, evidence entries, artifact count/shape, and strict closed shapes for public objects. |
| Duplicate/self/cyclic dependencies | Validated at `createTask` and `updateTask`; dependency graph stays acyclic. |
| Race between human and worker | Revisions and CAS (`expectedRevision`) plus atomic mutations; state preconditions reject out-of-order transitions. |

Availability limits (task count, event retention, storage size) are implementation responsibilities. The reference board keeps all state in memory and does not enforce board-level quotas.

### 9.4 Persistence assumptions

The protocol assumes each board is a single logical writer (or serialized writer) whose mutations are atomic and linearizable. Implementations that persist state SHOULD write task, run, revision, sequence counter, and appended event atomically (for example, one ledger with atomic replace) so a crash cannot leave a revision or event gap. Multi-writer and multi-host storage are out of scope for v0.1.

## 10. Conformance

### 10.1 Adapter interface

An implementation exposes an adapter object with these methods (synchronous return values and Promises are both accepted via `await`). Optional fields may be omitted; implementations MUST accept absent option objects where all options are optional.

```js
const adapter = {
  createTask(input, { actor }),
  getTask(taskId),
  listTasks(filter?),
  assignTask(taskId, { actor, assignee, expectedRevision }),
  claimTask(taskId, { actor, leaseMs, expectedRevision }),
  heartbeatTask(taskId, { runId, leaseToken, leaseMs }),
  completeTask(taskId, { runId, leaseToken, summary, evidence, artifacts }),
  blockTask(taskId, { runId, leaseToken, reason, question }),
  failTask(taskId, { runId, leaseToken, error }),
  acceptTask(taskId, { actor, expectedRevision }),
  rejectTask(taskId, { actor, reason, expectedRevision }),
  unblockTask(taskId, { actor, expectedRevision }),
  cancelTask(taskId, { actor, reason, expectedRevision }),
  commentTask(taskId, { actor, body }),
  sweep(at),
}
```

Return shapes:

- `createTask`, `getTask`, `assignTask`, `heartbeatTask`, `completeTask`, `blockTask`, `failTask`, `acceptTask`, `rejectTask`, `unblockTask`, `cancelTask`, `commentTask` -> TaskView `{ task, runs, events }`.
- `claimTask` -> TaskView plus top-level `leaseToken`.
- `listTasks` -> `Task[]`.
- `sweep` -> `{ expiredTaskIds: string[] }`.

Errors are thrown values with a string `.code` from section 10.2 (error codes table below) and a human-readable message.

### 10.2 Error codes

| Code | When |
|---|---|
| `invalid_input` | Malformed input, bad field, duplicate/self/unknown blocker, cycle, bad assignee/workspace/actor, bad explicit id, invalid leaseMs/expectedRevision/at |
| `task_not_found` | Get or mutation on an unknown task id |
| `not_claimable` | Claim when not `open`, an active run exists, or assignee mismatch / human-assigned |
| `task_not_ready` | A dependency is not `done` or `cancelled` (or is missing) |
| `invalid_lease` | Missing/wrong/stale/expired run id or lease token; task has no active run for a worker call |
| `task_not_in_review` | `acceptTask`/`rejectTask` when status is not `review` |
| `task_not_blocked` | `unblockTask` when status is not `blocked` |
| `revision_conflict` | `expectedRevision` does not match current `task.revision` |
| `forbidden` | Actor role cannot perform the operation (worker accepting, human claiming, agent assigning, etc.) |
| `invalid_state` | Assign/update to a disallowed status; cancel from `done`/`cancelled` |

### 10.3 Required conformance checks

The conformance suite MUST implement at least these named checks. Each check sets up fresh tasks with unique ids and does not depend on ordering across checks. Tests use an injected clock or `sweep(future)` rather than wall-clock sleeps, and actor fixtures: human `{ kind: 'human', id: 'human-1', name: 'Human One' }`, agents `{ kind: 'agent', id: 'agent-a', name: 'Agent A' }` and `{ kind: 'agent', id: 'agent-b', name: 'Agent B' }`.

1. **create**: `createTask` -> `open`, `revision: 1`, `attempts: 0`, `activeRunId: null`, `result: null`, `lastError: null`, event `task.created`; public run/event shapes valid; no token/secret leaks in read views.
2. **claim**: claim -> `in_progress`, `activeRunId` matches the single running run, `attempts: 1`, `sessionId` = agent id, `leaseToken` returned at top level with length >= 32, run `leaseExpiresAt = now + leaseMs`, event `task.claimed` with `runId`; no secrets inside task/runs/events.
3. **second claim**: claim on `in_progress` -> `not_claimable`.
4. **assignee**: wrong assignee claim -> `not_claimable`; assign to agent A then A claims successfully; B fails `not_claimable`; human-assigned task is not claimable.
5. **dependencies**: a task with `blockedBy` cannot be claimed (`task_not_ready`) until every blocker is `done` or `cancelled`. Completing a blocker to `review` still blocks; accepting it to `done` unblocks the dependent claim. A cancelled blocker allows the claim.
6. **invalid dependencies**: unknown blocker, self blocker (via explicit `id` or `updateTask`), duplicate blocker, and cyclic `updateTask` dependencies -> `invalid_input`.
7. **fencing**: wrong lease token or run id on heartbeat/complete/block/fail -> `invalid_lease`; worker calls on a task with no active run -> `invalid_lease`.
8. **heartbeat**: heartbeat extends `leaseExpiresAt`, updates `heartbeatAt`, increments revision once, and emits `run.heartbeat`; an old expiry time is invalidated by extending (an operation after the old expiry but before the new one still succeeds).
9. **complete**: complete moves task to `review` (not `done`), run to `completed`, stores `result` (`summary`, `evidence`, `artifacts`, `completedAt`) and run fields; completion without/with wrong token fails `invalid_lease`.
10. **stale/expired lease**: claim with a short lease, `sweep(future)` expires -> task `open`, run `expired`, `lastError: 'lease expired'`, system-actor `run.expired` event; old token complete -> `invalid_lease`; new claim succeeds with `attempts: 2`.
11. **human acceptance**: only a human can accept; worker accept and system accept -> `forbidden`; human or system reject is allowed; agent reject -> `forbidden`; human accept moves to `done` and records `result.acceptedAt`/`acceptedBy`; reject moves to `open` with `rejectionReason`/reason event; accept/reject on a non-review task -> `task_not_in_review`.
12. **block/fail/cancel**: block -> `blocked` with reason; optional BlockQuestion is stored on the run and in `run.blocked` `data.question`; invalid question -> `invalid_input` with no state change; human unblock -> `open` (worker unblock -> `forbidden`; unblock non-blocked -> `task_not_blocked`); fail -> `open` with `lastError`; cancel -> `cancelled` and an active run becomes `cancelled`; cancel `done` -> `invalid_state`.
13. **revision CAS**: `expectedRevision` mismatch on assign/accept/etc. -> `revision_conflict` and changes nothing; matching succeeds; every mutation increments revision exactly once and appends one event; comments append events without changing status.
14. **actor rules**: human claim -> `forbidden`; agent create/comment allowed; `accept`, `unblock`, `cancel` and `update` reject agent/system actors with `forbidden`; `assign` and `reject` reject agent actors with `forbidden` and allow system actors; events carry the correct actor kind/id (claiming agent for worker events, human for human events, system `lease-sweep` for expiry).
15. **lazy expiry**: without an explicit sweep, a claim/complete/heartbeat/block/fail after expiry observes expiry (`invalid_lease` and an `run.expired` event); `getTask` and `listTasks` also expire due leases and return the task in `open` with the run `expired`.
16. **update**: human-only partial updates of `title`, `description`, `priority`, `workspace` and `blockedBy`; trimming/normalization, `task.updated` event with `data.changes`, one revision increment, no status/assignee/active-run change; invalid fields/unknown fields/empty update/self/unknown/duplicate/cyclic blockers -> `invalid_input` with no state change; agent/system -> `forbidden`; `done`/`cancelled` -> `invalid_state`; `expectedRevision` conflict -> `revision_conflict` with no change; updates allowed in `open`, `in_progress`, `review`, and `blocked`.

Passing conformance is the compatibility claim for v0.1. The suite must remain implementation-independent: it imports the protocol only for the reference board factory and never assumes the reference board's internal storage.

## 11. Versioning

- Protocol version: `0.1`. Workspace package versions (`@flyer103/work-board-protocol`, `@flyer103/work-board-conformance`, `@flyer103/dsh-work`) move on one version line.
- This specification and the JSON Schemas in `packages/protocol/schemas/` are authoritative for v0.1. There is no version negotiation in v0.1.
- Within v0.1 patch releases, no observable semantics, shapes, error codes, or event types change.
- Backward-compatible 0.x minor evolution MAY add new optional operation inputs, new operations, new event types, or new error codes only alongside an updated spec, schemas, and conformance suite; consumers SHOULD treat unknown `event.data` properties and unknown new event types/error codes defensively.
- Breaking changes (removing/renaming fields, changing required fields, state transitions, defaults, revision rules, token exposure, or error meanings) require a new protocol version (for example 0.2 or 1.0) with updated schemas and conformance checks.
- Public Task, Run, and Event objects are closed shapes (`additionalProperties: false`); event `data` is the open extension point.

## 12. Reference implementation and validators

`@flyer103/work-board-protocol` exports:

- constants (`TASK_STATUSES`, `RUN_STATUSES`, `PRIORITIES`, `EVENT_TYPES`, `ERROR_CODES`, `BOUNDS`, `DEFAULT_LEASE_MS`, `PROTOCOL_VERSION`, ...);
- `WorkBoardError` (`name`, `code`, `message`, optional `details`) and `isWorkBoardError`;
- validators `validateActor`, `validateAssignee`, `validateWorkspace`, `validateResult`, `validateTask`, `validateRun`, `validateEvent`, `validateCreateInput`, `validateUpdateInput`, each returning `{ ok: boolean, errors: Array<{ path, message }> }` without throwing on hostile input;
- `createReferenceBoard({ now?, defaultLeaseMs? })`, an in-memory implementation of the adapter contract with synchronous methods.

Reference-board notes and limitations:

- State is in memory only; there is no persistence, authentication, or multi-process coordination.
- Lease tokens are 64 hex characters from `node:crypto` random bytes; token comparison uses a constant-time helper. Generated task/run ids use `task_`/`run_` plus 16 hex characters.
- Methods are synchronous and return deep-cloned public views. `now` defaults to `Date.now`; `defaultLeaseMs` defaults to 300000 and must be a positive integer.
- Lazy expiry runs before every operation except `sweep`; `sweep(at)` with an explicit `at` does not call the clock for expiry.
- Event ids are `evt_<seq>`. Events for a task are returned in append order; runs sorted by `startedAt` then `id`; tasks sorted by `createdAt` descending then `id` ascending.
- The reference board is the executable reference for conformance; other implementations should be run through the conformance suite rather than compared against internal reference state.

## 13. Non-goals and future work

Explicit non-goals of v0.1:

- multi-user authentication/authorization, RBAC, or identity verification;
- remote worker pools or network transport;
- multi-host or shared-storage consistency;
- automatic task decomposition;
- goal/PR acceptance gates, CI integration, or worktree orchestration;
- cross-harness adapters;
- durable storage, event retention/compaction, pagination, search, webhooks/streaming, idempotency keys, rate limiting, or schema negotiation.

Candidate future work (not in v0.1): lease renewal policy hints; idempotency keys for retried mutations; event pagination and retention; pluggable authentication for remote boards; multi-host storage; richer assignment/handoff rules; plugin/UI integration beyond the DSH reference host.

## Appendix: defaults and bounds

| Item | Rule |
|---|---|
| Default lease | Implementation-configured; reference board 300000 ms |
| Claim/heartbeat `leaseMs` | Positive integer milliseconds |
| `title` | Trimmed 1..200 characters |
| `description` | 0..20000 characters |
| `summary` | Trimmed 1..20000 characters |
| `reason`, `error`, `body` | Trimmed 1..4000 characters |
| BlockQuestion `text` | Trimmed 1..4000 characters |
| BlockQuestion `options` | 1..10 entries; unique `label` 1..80; `tradeoff` 1..400 |
| BlockQuestion `recommended` | Optional; MUST match one option `label` |
| `evidence` entries | Trimmed 1..4000 characters each; array size unbounded in v0.1 |
| `artifacts` | 0..100 entries; `path` trimmed non-empty; `label` optional string |
| Explicit `id` | `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$`, unique |
| Lease token | >= 32 cryptographically random chars |
| `expectedRevision` | Integer >= 1 |
| `sweep(at)` | Non-negative integer timestamp |
| `createdAt`/`endedAt` and other times | Non-negative integer milliseconds since epoch |
