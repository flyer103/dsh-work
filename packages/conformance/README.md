# @flyer103/work-board-conformance

Executable conformance suite and CLI for Work Board Protocol v0.1. Any implementation that passes all checks can claim compatibility with the protocol. The normative contract lives in [spec/work-board-protocol.md](../../spec/work-board-protocol.md); this package turns the adapter interface and the required checks into runnable assertions.

- Zero runtime dependencies (Node builtins only). Node >= 20.
- No DSH dependency. The suite is adapter-driven and never imports the reference plugin.
- Works with synchronous or asynchronous adapter methods; every call is awaited.

## Quick start

Until `@flyer103/work-board-conformance` is published, run the CLI from this repository or link the package. Once published, `npx work-board-conformance` works as shown.

```bash
# run against the reference in-memory board
npx work-board-conformance --reference

# machine-readable output
npx work-board-conformance --reference --json

# run against any implementation module
npx work-board-conformance --adapter ./my-board-adapter.mjs --json

# override the lease duration used by the suite (default 30000 ms)
npx work-board-conformance --reference --lease-ms 5000
```

From this repository:

```bash
npm run test:conformance -- --reference
npm test
```

Exit codes: `0` every check passed, `1` at least one check failed, `2` usage or adapter-loading error (bad flags, missing/invalid module, module that does not export an adapter, missing adapter methods). `--help` exits `0`.

## CLI

```
work-board-conformance (--reference | --adapter <path>) [--json] [--lease-ms <ms>]
```

- `--reference` imports `@flyer103/work-board-protocol` and runs `createReferenceBoard()`.
- `--adapter <path>` dynamically imports a module resolved from the current working directory. The first usable export wins:
  - the module namespace itself when it directly exposes `createTask` and the other adapter methods (named exports);
  - `default`: an adapter object, a factory function, or an object with `createAdapter()`;
  - `createAdapter`: a factory function (or an object with `createAdapter()`);
  - `adapter`: an adapter object.
  - Factories are called with no arguments and awaited.
- `--json` prints exact `JSON.stringify(result, null, 2)` where `result` is the return value of `runConformance`.
- `--lease-ms <ms>` must be a positive integer.

Minimum adapter module (factory form):

```js
import { createReferenceBoard } from '@flyer103/work-board-protocol'

export function createAdapter() {
  return createReferenceBoard()
}
```

Default export form:

```js
export default {
  createTask(input, options) { /* ... */ },
  getTask(taskId) { /* ... */ },
  // ...all 16 methods
}
```

## Library API

```js
import { runConformance, formatResult, CONFORMANCE_TEST_NAMES } from '@flyer103/work-board-conformance'

const result = await runConformance(adapter, { leaseMs: 30000 })
console.log(formatResult(result, { target: 'my board', leaseMs: 30000 }))
```

`runConformance(adapter, options?)` returns:

```js
{
  ok: boolean,
  passed: number,
  failed: number,
  tests: [{ name: string, ok: boolean, error?: string }],
}
```

- Failed assertions never throw out of `runConformance`; each check is caught independently and reported in `tests`. All 16 checks always appear in declaration order.
- A missing/invalid adapter object or missing adapter methods is reported as 16 failed tests (with the missing method list) instead of throwing.
- `options.leaseMs` defaults to `30000`. A non-positive, non-finite or non-number value rejects with `RangeError`.
- `options.actors` overrides the fixture actors: `{ human?, agentA?, agentB? }`. Defaults are:
  - human `{ kind: 'human', id: 'human-1', name: 'Human One' }`
  - agentA `{ kind: 'agent', id: 'agent-a', name: 'Agent A' }`
  - agentB `{ kind: 'agent', id: 'agent-b', name: 'Agent B' }`

Additional exports: `CONFORMANCE_TEST_NAMES` (ordered 16 check names), `REQUIRED_ADAPTER_METHODS`, `DEFAULT_ACTORS`, `DEFAULT_LEASE_MS`, `missingAdapterMethods(adapter)`, `formatResult(result, meta?)`.

## Adapter contract

An adapter is an object exposing these methods (sync return or Promise; optional fields may be omitted by callers):

```js
{
  createTask(input, { actor }),            // -> TaskView; input: { id?, title, description?, priority?, blockedBy?, assignee?, workspace? }
  getTask(taskId),                         // -> TaskView
  listTasks(filter?),                      // -> Task[]; filter: { status?, assigneeId? }
  assignTask(taskId, { actor, assignee, expectedRevision? }), // -> TaskView
  updateTask(taskId, { actor, title?, description?, priority?, workspace?, blockedBy?, expectedRevision? }), // -> TaskView
  claimTask(taskId, { actor, leaseMs?, expectedRevision? }),  // -> TaskView & { leaseToken }
  heartbeatTask(taskId, { runId, leaseToken, leaseMs? }),     // -> TaskView
  completeTask(taskId, { runId, leaseToken, summary, evidence?, artifacts? }), // -> TaskView
  blockTask(taskId, { runId, leaseToken, reason, question? }), // -> TaskView
  failTask(taskId, { runId, leaseToken, error }),             // -> TaskView
  acceptTask(taskId, { actor, expectedRevision? }),           // -> TaskView
  rejectTask(taskId, { actor, reason?, expectedRevision? }),  // -> TaskView
  unblockTask(taskId, { actor, expectedRevision? }),          // -> TaskView
  cancelTask(taskId, { actor, reason?, expectedRevision? }),  // -> TaskView
  commentTask(taskId, { actor, body }),                       // -> TaskView
  sweep(at?),                              // -> { expiredTaskIds: string[] }
}
```

- TaskView is `{ task, runs, events }`; `claimTask` adds a top-level `leaseToken` (32+ chars). Public runs must omit `leaseToken` and `leaseMs`.
- Errors must be thrown/rejected as objects with a string `code` matching DESIGN §5 exactly: `invalid_input`, `task_not_found`, `not_claimable`, `task_not_ready`, `invalid_lease`, `task_not_in_review`, `task_not_blocked`, `revision_conflict`, `forbidden`, `invalid_state`. Error message text is not asserted.
- `createTask` accepts an optional explicit `id` matching `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$`, unique across the board; omitted ids are generated by the implementation. Task/run ids are otherwise treated as opaque unique strings.

Wrapping an existing implementation:

```js
import { createReferenceBoard } from '@flyer103/work-board-protocol'

const board = createReferenceBoard()

export function createAdapter() {
  return {
    ...board,
    // override only the methods your wrapper changes
  }
}
```

## Coverage (16 checks)

1. `create`: open task, revision 1, defaults, trimmed title, explicit id honored, `task.created` event, public views, `getTask`/`listTasks` shapes and filtering, unknown id -> `task_not_found`, sorted list.
2. `claim`: status `in_progress`, revision/attempts, `activeRunId`, running run shape, sessionId, lease math, `leaseToken` >= 32 chars, no token leak in read views, `task.claimed` event, default (omitted `leaseMs`).
3. Second claim on `in_progress` -> `not_claimable` with no side effects; claim on `review`/`blocked` -> `not_claimable`.
4. Assignee: wrong agent -> `not_claimable`; assigned agent claims; unassigned claims; human assignee rejected; name-based match; `listTasks({assigneeId})` filter.
5. Dependencies: open blocker -> `task_not_ready`; review still blocks; accepted done allows; cancelled allows; failed blocker blocks; multiple blockers gate correctly.
6. Invalid input/dependencies: unknown/self/duplicate blockers, duplicate and malformed explicit ids, title/description/priority/assignee/workspace bounds, invalid assign/comment fields, mutations on unknown tasks -> exact codes, failed creates persist nothing; self-dependency is tested with an explicit `createTask` id.
7. Lease fencing: wrong/missing/empty token or run id on heartbeat/complete/block/fail -> `invalid_lease`; cross-task tokens rejected; no state mutation; task with no active run -> `invalid_lease`; valid token still works afterwards.
8. Heartbeat: extends `leaseExpiresAt` to `heartbeatAt + leaseMs`, bumps revision and appends one `run.heartbeat` event; old expiry does not expire the task; default lease uses stored run `leaseMs`.
9. Complete: missing token/run -> `invalid_lease`; summary/evidence/artifact validation -> `invalid_input`; moves to `review` (not `done`), stores result/evidence/artifacts, run completed with `endedAt`, `run.completed` event, list filters; completion with no active run -> `invalid_lease`.
10. `sweep(leaseExpiresAt)` expiry at the inclusive boundary: task returns to `open`, `lastError='lease expired'`, run expired, system `lease-sweep` `run.expired` event, revision/events exactly once, idempotent repeat, other statuses untouched; stale token rejected; re-claim succeeds with attempts 2, new token/run, cleared error/result.
11. Accept/reject: agent accept/reject and system accept forbidden; human or system reject allowed; non-review -> `task_not_in_review`; reject returns to `open` with reason/default; re-claim clears result; accept records `acceptedAt`/`acceptedBy` and moves to `done`; invalid reason -> `invalid_input`.
12. Block/unblock/fail/cancel: block validation and state, worker calls after block -> `invalid_lease`, agent unblock -> `forbidden`, unblock non-blocked -> `task_not_blocked`, assign while blocked allowed; fail -> `open` with `lastError` and re-claim clears it; cancel active run -> run cancelled, cancel open/review/blocked, cancel done/already cancelled -> `invalid_state`; assign in `in_progress`/`review`/`done` -> `invalid_state`.
13. Revision CAS: `expectedRevision` mismatch on assign/update/claim/accept/reject/unblock/cancel -> `revision_conflict` with no change; matching succeeds; every mutation increments revision and appends one event; full sequence ends at revision 14; comments append events without changing status; specified `event.data` fields checked.
14. Actor rules: human/system claim -> `forbidden`; agent create/comment and system comment allowed; `accept`/`unblock`/`cancel`/`update` reject agents and system actors; `assign`/`reject` reject agents and allow system actors; malformed actors -> `invalid_input`; events carry the acting actor through a lifecycle.
15. Lazy expiry: without an explicit sweep, `getTask`, `listTasks`, `claimTask`, `completeTask`, `heartbeatTask`, `blockTask` and `failTask` all expire due leases and observe the expired run/system event/attempts; uses a short (25 ms) lease and a bounded spin wait rather than `setTimeout`. All other expiry checks use explicit `sweep(at)` derived from the returned `leaseExpiresAt`, so there are no wall-clock sleeps or ordering dependencies.
16. Update: human-only partial `title`/`description`/`priority`/`workspace`/`blockedBy` updates with normalization, `task.updated` event and `data.changes`, revision increment, unchanged status/assignee/active run; invalid/empty/unknown fields, unknown/self/duplicate/cyclic blockers -> `invalid_input` with no change; agent/system -> `forbidden`; terminal -> `invalid_state`; CAS conflict -> `revision_conflict`; updates allowed in `open`, `in_progress`, `review`, `blocked`.

Each check creates fresh tasks on the shared adapter. Tasks are looked up by the ids returned from the adapter; no task/run id format is assumed beyond non-empty unique strings.

## Tests in this package

```bash
node --test packages/conformance/test/*.test.mjs
```

- `test/conformance.test.mjs` runs the suite against the protocol reference board and against the real `WorkBoardService` (in-memory store and file-backed `FileStore` in a temp dir), exercises async adapters and custom actors, and includes negative tests proving deliberately broken adapters fail the specific checks (dropped heartbeat `leaseMs`, leaked `leaseToken`, wrong error code, agent accept allowed).
- `test/cli.test.mjs` spawns the CLI and asserts exit codes, JSON shape, human output, adapter discovery (factory/default), failure exit 1, and usage errors exit 2.
- `fixtures/` contains CLI adapter fixtures; it sits outside `test/` so Node 20's test discovery does not treat them as test files.

## Verification level and limits

- L1/L2: suite behavior is covered against the in-memory reference board and the real plugin service with in-memory and file stores. No browser, DSH Host, HTTP routes, agent tools, dispatcher, or Session integration is exercised here; those are covered by `@flyer103/dsh-work` tests and manual GUI smoke.
- The suite verifies behavior through the adapter only. It does not inspect private storage, durability/atomicity of a file store, crash recovery, multi-process concurrency, token randomness quality, HTTP guards, or performance.
- It does not test future work (multi-host storage, remote workers, auth, goal/PR gates).
- Not every malformed-input permutation is enumerated; the suite asserts the specified codes and bounds in DESIGN §4 and the listed sub-assertions. Event `data` is asserted only where DESIGN specifies it (`reason`, `error`, `body`); optional extra fields are ignored.

## Adding a new implementation

1. Implement the 16 adapter methods (wrapping a service or store) with the exact error codes from DESIGN §5.
2. Add a test that imports your adapter and asserts `(await runConformance(adapter)).ok === true` (use `formatResult` in the failure message).
3. Optionally export a module with `createAdapter()` or a default adapter and run `work-board-conformance --adapter <file> --json` in CI.
4. Run `node --test packages/conformance/test/*.test.mjs` and `npm run check` from the repository root.
