# `@flyer103/work-board-protocol`

Work Board Protocol v0.1: constants, validators, JSON Schemas, and a zero-dependency in-memory reference board for coordinating tasks between humans and agents.

**The normative contract is [spec/work-board-protocol.md](../../spec/work-board-protocol.md).** This README is a map and quick start; it does not redefine semantics.

## What is in the package

| Export | Purpose |
|---|---|
| `createReferenceBoard({ now?, defaultLeaseMs? })` | In-memory implementation of the Work Board adapter contract (task/run/lease/event state machine, dependencies, CAS, leasing). Methods are synchronous and safe to `await`. |
| `WorkBoardError`, `isWorkBoardError` | Error type with string `.code` matching the spec's error table and a message. |
| `validateActor`, `validateAssignee`, `validateWorkspace`, `validateResult`, `validateTask`, `validateRun`, `validateEvent`, `validateCreateInput`, `validateUpdateInput`, `validateQuestion` | Pure shape validators returning `{ ok, errors: [{ path, message }] }`; they never throw on hostile input. |
| `TASK_STATUSES`, `RUN_STATUSES`, `PRIORITIES`, `ACTOR_KINDS`, `ASSIGNEE_KINDS`, `EVENT_TYPES`, `RUN_EVENT_TYPES`, `ERROR_CODES`, `BOUNDS`, `DEFAULT_LEASE_MS`, `MIN_LEASE_TOKEN_LENGTH`, `EXPLICIT_TASK_ID_PATTERN`, `PROTOCOL_VERSION`, ... | Constants and documented bounds. |
| `schemas/*.schema.json` | JSON Schema draft 2020-12 for actor, task, public run, event, create-task input, and update-task input. Exported as `@flyer103/work-board-protocol/schemas/<name>`. |

Node 20+ ESM. No third-party dependencies, no build step. The board is in memory only.

## Quick start

```js
import { createReferenceBoard } from '@flyer103/work-board-protocol'

const board = createReferenceBoard({ defaultLeaseMs: 300000 })
const human = { kind: 'human', id: 'local-owner', name: 'Owner' }
const agent = { kind: 'agent', id: 'session-1', name: 'dsh-work worker' }

const { task } = board.createTask(
  { title: 'Implement X', description: 'Acceptance criteria here' },
  { actor: human },
)

const claim = await board.claimTask(task.id, { actor: agent, leaseMs: 60000 })
const runId = claim.task.activeRunId

await board.heartbeatTask(task.id, {
  runId,
  leaseToken: claim.leaseToken,
  leaseMs: 60000,
})

await board.completeTask(task.id, {
  runId,
  leaseToken: claim.leaseToken,
  summary: 'Implemented and tested',
  evidence: ['npm test passes'],
  artifacts: [{ path: 'src/x.js', label: 'Implementation' }],
})

const accepted = await board.acceptTask(task.id, {
  actor: human,
  expectedRevision: 3,
})
console.log(accepted.task.status) // 'done'
```

Notes:

- `claimTask` returns `leaseToken` at the top level and nowhere else. Public runs, task views, task lists, and events never contain `leaseToken` or `leaseMs`.
- Worker calls (`heartbeatTask`, `completeTask`, `blockTask`, `failTask`) require the active `runId` and matching `leaseToken`; stale or expired tokens fail with `invalid_lease`.
- Only a human actor may `updateTask`, `acceptTask`, `unblockTask`, `cancelTask`. A human or system actor may `assignTask` or `rejectTask`. Only an agent can claim. `updateTask` partially updates title, description, priority, workspace, and `blockedBy` (with cycle rejection).
- Due leases are expired lazily before every operation. `sweep(at?)` expires deterministically with an explicit timestamp, which is how tests avoid sleeps.
- A worker `completeTask` moves the task to `review`; only a human `acceptTask` moves it to `done`.

## Validators and schemas

Each validator returns `{ ok: true, errors: [] }` or `{ ok: false, errors: [{ path, message }] }`:

```js
import { validateCreateInput, validateTask, validateRun, validateEvent } from '@flyer103/work-board-protocol'

validateCreateInput({ title: 'Build it', priority: 'high' }) // { ok: true, errors: [] }
validateCreateInput({ title: '' }).ok // false
```

When reading public objects from another implementation, call `validateRun` and treat any `leaseToken`/`leaseMs` property as a failure; `validateTask` and `validateEvent` reject unexpected properties and sensitive event data keys at any depth. The JSON Schemas in `schemas/` encode the same closed shapes for draft 2020-12 tooling. Schemas are structural; validators additionally apply trimming and board-context rules (uniqueness, dependency existence, cycles) described in the spec.

## Relation to conformance

`@flyer103/work-board-conformance` runs the executable conformance checks from spec section 10.3 against any adapter object matching the interface in spec section 10.1. This package's `createReferenceBoard()` is the reference adapter:

```bash
npm run test:conformance -- --reference
```

Conformance is the compatibility claim; the reference board is the executable reference. The DSH plugin (`@flyer103/dsh-work`) implements the same contract independently with no import from this package, which keeps the suite implementation-independent.

## Limitations

- In-memory only: no persistence, crash recovery, authentication, or multi-process coordination. One board lives in one process.
- No remote transport, multi-user identity, or multi-host storage; actors are host-asserted.
- Board-level quotas (task/event count) are not enforced; per-field bounds are enforced.
- Event `data` is an open bag (except sensitive keys); conformance only relies on the fields the spec marks normative.
- Explicit task ids are supported for imports and self-dependency tests; the reference board does not implement task deletion.
- `now` and `sweep(at)` trust the caller's clock; skew handling and timer scheduling belong to the host.
- TypeScript declarations are not shipped; the API is plain ESM JavaScript.
