import { isDeepStrictEqual } from 'node:util'

export const DEFAULT_LEASE_MS = 30000

export const REQUIRED_ADAPTER_METHODS = Object.freeze([
  'createTask',
  'getTask',
  'listTasks',
  'assignTask',
  'updateTask',
  'claimTask',
  'heartbeatTask',
  'completeTask',
  'blockTask',
  'failTask',
  'acceptTask',
  'rejectTask',
  'unblockTask',
  'cancelTask',
  'commentTask',
  'sweep',
])

export const CONFORMANCE_TEST_NAMES = Object.freeze([
  'create: open task, revision 1, task.created event and public views',
  'claim: in_progress task with fenced running run, leaseToken and attempts 1',
  'second claim on in_progress is rejected with not_claimable',
  'assignee rules: wrong assignee is not_claimable, assigned agent claims',
  'dependencies: blocker must be done or cancelled before claim succeeds',
  'invalid dependencies and malformed input return invalid_input',
  'wrong lease token or run id returns invalid_lease',
  'heartbeat extends the lease and increments revision once',
  'complete moves task to review with result stored and missing token fails',
  'lease expiry via sweep: task returns to open, stale token invalid, re-claim attempts 2',
  'accept and reject: human accept, human or system reject, task_not_in_review',
  'block, unblock, fail and cancel state transitions and error codes',
  'revision CAS, one revision per mutation and comment events',
  'actor rules and event actors',
  'lease expiry is applied lazily by reads and operations',
  'update: partial content, dependencies, validation, terminal state and CAS',
])

export const DEFAULT_ACTORS = Object.freeze({
  human: Object.freeze({ kind: 'human', id: 'human-1', name: 'Human One' }),
  agentA: Object.freeze({ kind: 'agent', id: 'agent-a', name: 'Agent A' }),
  agentB: Object.freeze({ kind: 'agent', id: 'agent-b', name: 'Agent B' }),
})

const TASK_STATUSES = Object.freeze(['open', 'in_progress', 'review', 'blocked', 'done', 'cancelled'])
const RUN_STATUSES = Object.freeze(['running', 'completed', 'blocked', 'failed', 'expired', 'cancelled'])
const PRIORITIES = Object.freeze(['low', 'normal', 'high', 'urgent'])
const ASSIGNEE_KINDS = Object.freeze(['unassigned', 'agent', 'session', 'human'])
const ACTOR_KINDS = Object.freeze(['human', 'agent', 'system'])
const EVENT_TYPES = Object.freeze([
  'task.created',
  'task.assigned',
  'task.updated',
  'task.commented',
  'task.claimed',
  'run.heartbeat',
  'run.completed',
  'run.blocked',
  'run.failed',
  'run.expired',
  'task.accepted',
  'task.rejected',
  'task.unblocked',
  'task.cancelled',
])
const EVENT_TYPE_SET = new Set(EVENT_TYPES)

export function missingAdapterMethods(adapter) {
  if (!adapter || typeof adapter !== 'object') return [...REQUIRED_ADAPTER_METHODS]
  return REQUIRED_ADAPTER_METHODS.filter((name) => typeof adapter[name] !== 'function')
}

function fail(message) {
  throw new Error(message)
}

function formatValue(value) {
  if (typeof value === 'string') return JSON.stringify(value)
  try {
    const text = JSON.stringify(value)
    if (text === undefined) return String(value)
    return text.length > 240 ? text.slice(0, 240) + '...' : text
  } catch {
    return String(value)
  }
}

function assert(condition, message) {
  if (!condition) fail(message)
}

function assertEqual(actual, expected, label) {
  if (!isDeepStrictEqual(actual, expected)) {
    fail(label + ': expected ' + formatValue(expected) + ', got ' + formatValue(actual))
  }
}

function assertString(value, label, options) {
  const minLength = options && options.minLength !== undefined ? options.minLength : 1
  assert(
    typeof value === 'string' && value.length >= minLength,
    label + ': expected a string' + (minLength > 1 ? ' of at least ' + minLength + ' characters' : '') + ', got ' + formatValue(value),
  )
}

function assertNumber(value, label) {
  assert(typeof value === 'number' && Number.isFinite(value), label + ': expected a finite number, got ' + formatValue(value))
}

function assertActorShape(actor, label) {
  assert(actor && typeof actor === 'object' && !Array.isArray(actor), label + ': expected an actor object, got ' + formatValue(actor))
  assert(ACTOR_KINDS.includes(actor.kind), label + '.kind: expected human, agent or system, got ' + formatValue(actor.kind))
  if (actor.kind === 'agent') {
    assert(typeof actor.id === 'string' && actor.id.length > 0, label + ': agent actors must carry a non-empty id')
  }
  if (actor.id !== undefined) assert(typeof actor.id === 'string', label + '.id: expected a string, got ' + formatValue(actor.id))
  if (actor.name !== undefined) assert(typeof actor.name === 'string', label + '.name: expected a string, got ' + formatValue(actor.name))
}

function actorMatches(actual, expected, label) {
  assertActorShape(actual, label)
  assertEqual(actual.kind, expected.kind, label + '.kind')
  if (expected.id !== undefined) assertEqual(actual.id, expected.id, label + '.id')
  if (expected.name !== undefined) assertEqual(actual.name, expected.name, label + '.name')
}

function assertAssigneeShape(assignee, label) {
  assert(assignee && typeof assignee === 'object' && !Array.isArray(assignee), label + ': expected an assignee object, got ' + formatValue(assignee))
  assert(ASSIGNEE_KINDS.includes(assignee.kind), label + '.kind: expected unassigned, agent, session or human, got ' + formatValue(assignee.kind))
  if (assignee.id !== undefined) assert(typeof assignee.id === 'string', label + '.id: expected a string, got ' + formatValue(assignee.id))
  if (assignee.name !== undefined) assert(typeof assignee.name === 'string', label + '.name: expected a string, got ' + formatValue(assignee.name))
  if (assignee.kind !== 'unassigned') {
    const hasId = typeof assignee.id === 'string' && assignee.id.length > 0
    const hasName = typeof assignee.name === 'string' && assignee.name.length > 0
    assert(hasId || hasName, label + ': non-unassigned assignee must carry a non-empty id or name')
  }
}

function assertTaskShape(task, label) {
  assert(task && typeof task === 'object' && !Array.isArray(task), label + ': expected a task object, got ' + formatValue(task))
  assertString(task.id, label + '.id')
  assert(typeof task.title === 'string', label + '.title: expected a string, got ' + formatValue(task.title))
  assert(typeof task.description === 'string', label + '.description: expected a string, got ' + formatValue(task.description))
  assert(TASK_STATUSES.includes(task.status), label + '.status: expected one of ' + TASK_STATUSES.join(', ') + ', got ' + formatValue(task.status))
  assert(PRIORITIES.includes(task.priority), label + '.priority: expected one of ' + PRIORITIES.join(', ') + ', got ' + formatValue(task.priority))
  assert(
    Array.isArray(task.blockedBy) && task.blockedBy.every((id) => typeof id === 'string'),
    label + '.blockedBy: expected an array of task id strings, got ' + formatValue(task.blockedBy),
  )
  assertAssigneeShape(task.assignee, label + '.assignee')
  assert(
    task.workspace === null || (task.workspace && typeof task.workspace === 'object' && !Array.isArray(task.workspace)),
    label + '.workspace: expected null or an object, got ' + formatValue(task.workspace),
  )
  assertActorShape(task.createdBy, label + '.createdBy')
  assertNumber(task.createdAt, label + '.createdAt')
  assertNumber(task.updatedAt, label + '.updatedAt')
  assert(Number.isInteger(task.revision) && task.revision >= 1, label + '.revision: expected an integer >= 1, got ' + formatValue(task.revision))
  assert(Number.isInteger(task.attempts) && task.attempts >= 0, label + '.attempts: expected an integer >= 0, got ' + formatValue(task.attempts))
  assert(task.activeRunId === null || typeof task.activeRunId === 'string', label + '.activeRunId: expected null or a string, got ' + formatValue(task.activeRunId))
  assert(task.sessionId === null || typeof task.sessionId === 'string', label + '.sessionId: expected null or a string, got ' + formatValue(task.sessionId))
  assert(task.result === null || (task.result && typeof task.result === 'object' && !Array.isArray(task.result)), label + '.result: expected null or an object, got ' + formatValue(task.result))
  assert(task.lastError === null || typeof task.lastError === 'string', label + '.lastError: expected null or a string, got ' + formatValue(task.lastError))
}

function assertRunShape(run, label) {
  assert(run && typeof run === 'object' && !Array.isArray(run), label + ': expected a run object, got ' + formatValue(run))
  assert(!Object.prototype.hasOwnProperty.call(run, 'leaseToken'), label + ': public run view must omit leaseToken')
  assert(!Object.prototype.hasOwnProperty.call(run, 'leaseMs'), label + ': public run view must omit leaseMs')
  assertString(run.id, label + '.id')
  assertString(run.taskId, label + '.taskId')
  assert(RUN_STATUSES.includes(run.status), label + '.status: expected one of ' + RUN_STATUSES.join(', ') + ', got ' + formatValue(run.status))
  assertActorShape(run.actor, label + '.actor')
  assert(run.sessionId === null || typeof run.sessionId === 'string', label + '.sessionId: expected null or a string, got ' + formatValue(run.sessionId))
  assertNumber(run.leaseExpiresAt, label + '.leaseExpiresAt')
  assertNumber(run.heartbeatAt, label + '.heartbeatAt')
  assertNumber(run.startedAt, label + '.startedAt')
  if (run.endedAt !== undefined && run.endedAt !== null) assertNumber(run.endedAt, label + '.endedAt')
}

function assertEventShape(event, label) {
  assert(event && typeof event === 'object' && !Array.isArray(event), label + ': expected an event object, got ' + formatValue(event))
  assertString(event.id, label + '.id')
  assert(Number.isInteger(event.seq) && event.seq >= 1, label + '.seq: expected an integer >= 1, got ' + formatValue(event.seq))
  assert(EVENT_TYPE_SET.has(event.type), label + '.type: unexpected event type ' + formatValue(event.type))
  assertString(event.taskId, label + '.taskId')
  assertActorShape(event.actor, label + '.actor')
  assertNumber(event.at, label + '.at')
  if (event.runId !== undefined) assert(typeof event.runId === 'string', label + '.runId: expected a string, got ' + formatValue(event.runId))
}

function assertView(view, label) {
  assert(view && typeof view === 'object' && !Array.isArray(view), label + ': expected a TaskView object, got ' + formatValue(view))
  assertTaskShape(view.task, label + '.task')
  assert(Array.isArray(view.runs), label + '.runs: expected an array')
  view.runs.forEach((run, index) => assertRunShape(run, label + '.runs[' + index + ']'))
  assert(Array.isArray(view.events), label + '.events: expected an array')
  view.events.forEach((event, index) => assertEventShape(event, label + '.events[' + index + ']'))
  for (let index = 1; index < view.events.length; index += 1) {
    assert(
      view.events[index].seq > view.events[index - 1].seq,
      label + '.events: expected events ordered by strictly increasing seq',
    )
  }
  for (const event of view.events) {
    assertEqual(event.taskId, view.task.id, label + '.events taskId must match task.id')
  }
  return view
}

function collectSecretPaths(value, path, found) {
  if (!value || typeof value !== 'object') return
  for (const key of Object.keys(value)) {
    if (key === 'leaseToken' || key === 'leaseMs') {
      found.push(path + '.' + key)
      continue
    }
    collectSecretPaths(value[key], path + '.' + key, found)
  }
}

function assertNoSecretKeys(view, label, options) {
  const allowTopLevelLeaseToken = Boolean(options && options.allowTopLevelLeaseToken)
  const found = []
  if (allowTopLevelLeaseToken && view && typeof view === 'object') {
    for (const key of Object.keys(view)) {
      if (key === 'leaseToken') continue
      if (key === 'leaseMs') {
        found.push('view.leaseMs')
        continue
      }
      collectSecretPaths(view[key], 'view.' + key, found)
    }
  } else {
    collectSecretPaths(view, 'view', found)
  }
  assert(found.length === 0, label + ': secret field(s) leaked at ' + found.join(', '))
}

function assertCleanView(view, label, options) {
  assertView(view, label)
  assertNoSecretKeys(view, label, options)
  return view
}

function assertRunRef(event, runId, label) {
  const actual = event.runId !== undefined ? event.runId : event.data && event.data.runId
  assertEqual(actual, runId, label + ': event must reference runId ' + runId)
}

function assertMutation(before, after, eventType, label) {
  assertView(after, label)
  assertEqual(after.task.revision, before.task.revision + 1, label + ': revision must increment by exactly one')
  assertEqual(after.events.length, before.events.length + 1, label + ': must append exactly one event')
  const event = after.events[after.events.length - 1]
  assertEqual(event.type, eventType, label + ': last event type')
  const previousSeq = before.events[before.events.length - 1].seq
  assert(event.seq > previousSeq, label + ': event seq must increase')
  return event
}

async function expectCode(fn, expectedCode, label) {
  let value
  try {
    value = await fn()
  } catch (error) {
    if (!error || typeof error !== 'object') {
      fail(label + ': expected error code ' + JSON.stringify(expectedCode) + ', but threw ' + formatValue(error))
    }
    if (error.code !== expectedCode) {
      fail(label + ': expected error code ' + JSON.stringify(expectedCode) + ', got ' + formatValue(error.code) + ' (' + String(error.message || '') + ')')
    }
    return error
  }
  fail(label + ': expected error code ' + JSON.stringify(expectedCode) + ', but operation succeeded with ' + formatValue(value))
}

function resolveActors(options) {
  const source = options || {}
  const provided = source.actors
    ? source.actors
    : source.actor && typeof source.actor === 'object' && !Array.isArray(source.actor) && (source.actor.human || source.actor.agentA || source.actor.agentB)
      ? source.actor
      : null
  if (provided) {
    return {
      human: Object.assign({}, provided.human || DEFAULT_ACTORS.human),
      agentA: Object.assign({}, provided.agentA || DEFAULT_ACTORS.agentA),
      agentB: Object.assign({}, provided.agentB || DEFAULT_ACTORS.agentB),
    }
  }
  if (source.actor !== undefined) {
    assert(source.actor && typeof source.actor === 'object' && !Array.isArray(source.actor), 'options.actor must be an actor object')
    return {
      human: Object.assign({}, source.actor),
      agentA: Object.assign({}, DEFAULT_ACTORS.agentA),
      agentB: Object.assign({}, DEFAULT_ACTORS.agentB),
    }
  }
  return {
    human: Object.assign({}, DEFAULT_ACTORS.human),
    agentA: Object.assign({}, DEFAULT_ACTORS.agentA),
    agentB: Object.assign({}, DEFAULT_ACTORS.agentB),
  }
}

async function createAndClaim(ctx, title, options) {
  const settings = options || {}
  const actor = settings.actor || ctx.agentA
  const leaseMs = settings.leaseMs === undefined ? ctx.leaseMs : settings.leaseMs
  const input = { title }
  if (settings.assignee !== undefined) input.assignee = settings.assignee
  const created = await ctx.adapter.createTask(input, { actor: ctx.human })
  assertCleanView(created, 'createTask "' + title + '" view')
  const claimed = await ctx.adapter.claimTask(created.task.id, { actor, leaseMs })
  assertCleanView(claimed, 'claimTask "' + title + '" view', { allowTopLevelLeaseToken: true })
  assertString(claimed.leaseToken, 'claimTask "' + title + '" leaseToken', { minLength: 32 })
  assertString(claimed.task.activeRunId, 'claimTask "' + title + '" activeRunId')
  const run = claimed.runs.find((item) => item.id === claimed.task.activeRunId)
  assert(run, 'claimTask "' + title + '": activeRunId must reference a run in view.runs')
  return { taskId: created.task.id, token: claimed.leaseToken, runId: claimed.task.activeRunId, claimView: claimed }
}

async function checkCreate(ctx) {
  const { adapter, human, agentA } = ctx
  const created = await adapter.createTask({ title: '  Create a conformance task  ' }, { actor: human })
  assertCleanView(created, 'createTask view')
  const task = created.task
  assertString(task.id, 'task.id')
  assertEqual(task.title, 'Create a conformance task', 'task.title must be trimmed')
  assertEqual(task.description, '', 'task.description default must be empty string')
  assertEqual(task.priority, 'normal', 'task.priority default must be normal')
  assertEqual(task.blockedBy, [], 'task.blockedBy default must be []')
  assertEqual(task.assignee, { kind: 'unassigned' }, 'task.assignee default must be unassigned')
  assertEqual(task.workspace, null, 'task.workspace default must be null')
  assertEqual(task.status, 'open', 'new task status')
  assertEqual(task.revision, 1, 'new task revision')
  assertEqual(task.attempts, 0, 'new task attempts')
  assertEqual(task.activeRunId, null, 'new task activeRunId')
  assertEqual(task.sessionId, null, 'new task sessionId')
  assertEqual(task.result, null, 'new task result')
  assertEqual(task.lastError, null, 'new task lastError')
  actorMatches(task.createdBy, human, 'task.createdBy')
  assertNumber(task.createdAt, 'task.createdAt')
  assertNumber(task.updatedAt, 'task.updatedAt')
  assert(created.runs.length === 0, 'createTask view.runs must be []')
  assertEqual(created.events.length, 1, 'createTask view.events length')
  const createdEvent = created.events[0]
  assertEqual(createdEvent.type, 'task.created', 'createTask event type')
  assertEqual(createdEvent.taskId, task.id, 'createTask event taskId')
  actorMatches(createdEvent.actor, human, 'createTask event actor')

  const full = await adapter.createTask({
    title: 'Full input task',
    description: 'Details here',
    priority: 'high',
    blockedBy: [],
    assignee: { kind: 'agent', id: agentA.id, name: agentA.name },
    workspace: { workspaceId: 'ws-1', cwd: '/tmp/project' },
  }, { actor: agentA })
  assertCleanView(full, 'createTask full-input view')
  assertEqual(full.task.description, 'Details here', 'task.description stored')
  assertEqual(full.task.priority, 'high', 'task.priority stored')
  assertEqual(full.task.assignee.kind, 'agent', 'task.assignee.kind stored')
  assertEqual(full.task.assignee.id, agentA.id, 'task.assignee.id stored')
  assertEqual(full.task.assignee.name, agentA.name, 'task.assignee.name stored')
  assert(full.task.workspace && typeof full.task.workspace === 'object', 'task.workspace must be stored as an object')
  assertEqual(full.task.workspace.workspaceId, 'ws-1', 'task.workspace.workspaceId stored')
  assertEqual(full.task.workspace.cwd, '/tmp/project', 'task.workspace.cwd stored')
  actorMatches(full.task.createdBy, agentA, 'task.createdBy agent actor')
  assert(full.task.id !== task.id, 'createTask must assign unique ids')
  assertEqual(full.task.status, 'open', 'full-input task status')
  assertEqual(full.task.revision, 1, 'full-input task revision')

  const got = await adapter.getTask(task.id)
  assertCleanView(got, 'getTask view')
  assertEqual(got.task.id, task.id, 'getTask task.id')
  assertEqual(got.task.status, 'open', 'getTask task.status')
  assertEqual(got.task.revision, 1, 'getTask task.revision')
  assertEqual(got.runs.length, 0, 'getTask runs length')
  assertEqual(got.events.length, 1, 'getTask events length')
  assertEqual(got.events[0].id, createdEvent.id, 'getTask returns the created event')

  await expectCode(() => adapter.getTask('task_conformance_missing_0001'), 'task_not_found', 'getTask unknown id')

  const all = await adapter.listTasks()
  assert(Array.isArray(all), 'listTasks must return an array')
  assertNoSecretKeys(all, 'listTasks result')
  all.forEach((listed, index) => assertTaskShape(listed, 'listTasks[' + index + ']'))
  const found = all.find((listed) => listed.id === task.id)
  assert(found, 'listTasks must include the created task')
  for (let index = 1; index < all.length; index += 1) {
    assert(all[index - 1].createdAt >= all[index].createdAt, 'listTasks must be sorted by createdAt descending')
  }
  const openOnly = await adapter.listTasks({ status: 'open' })
  assert(Array.isArray(openOnly), 'listTasks({status}) must return an array')
  assert(openOnly.some((listed) => listed.id === task.id), 'listTasks({status:"open"}) must include the open task')
  assert(openOnly.every((listed) => listed.status === 'open'), 'listTasks({status}) must filter by status')
  const doneOnly = await adapter.listTasks({ status: 'done' })
  assert(!doneOnly.some((listed) => listed.id === task.id), 'listTasks({status:"done"}) must exclude the open task')
}

async function checkClaim(ctx) {
  const { adapter, human, agentA, agentB, leaseMs } = ctx
  const created = await adapter.createTask({ title: 'Claim me' }, { actor: human })
  const claimed = await adapter.claimTask(created.task.id, { actor: agentA, leaseMs })
  assertCleanView(claimed, 'claimTask view', { allowTopLevelLeaseToken: true })
  const task = claimed.task
  const runs = claimed.runs
  const events = claimed.events
  assertString(claimed.leaseToken, 'claimTask leaseToken', { minLength: 32 })
  assertEqual(task.status, 'in_progress', 'claimed task.status')
  assertEqual(task.revision, 2, 'claimed task.revision')
  assertEqual(task.attempts, 1, 'claimed task.attempts')
  assertString(task.activeRunId, 'claimed task.activeRunId')
  assertEqual(task.sessionId, agentA.id, 'claimed task.sessionId')
  assertEqual(task.result, null, 'claimed task.result')
  assertEqual(task.lastError, null, 'claimed task.lastError')
  assertEqual(runs.length, 1, 'claimTask view.runs length')
  const run = runs.find((item) => item.id === task.activeRunId)
  assert(run, 'activeRunId must reference a run in view.runs')
  assertEqual(run.status, 'running', 'run.status')
  assertEqual(run.taskId, task.id, 'run.taskId')
  actorMatches(run.actor, agentA, 'run.actor')
  assertEqual(run.sessionId, agentA.id, 'run.sessionId')
  assertNumber(run.heartbeatAt, 'run.heartbeatAt')
  assertNumber(run.startedAt, 'run.startedAt')
  assertNumber(run.leaseExpiresAt, 'run.leaseExpiresAt')
  assertEqual(run.leaseExpiresAt, run.heartbeatAt + leaseMs, 'run.leaseExpiresAt must equal heartbeatAt + leaseMs')
  assert(run.startedAt <= run.heartbeatAt, 'run.startedAt must not be after heartbeatAt')
  assert(claimed.leaseToken !== run.id, 'leaseToken must differ from run id')
  const token = claimed.leaseToken
  assert(!JSON.stringify({ task, runs, events }).includes(token), 'claimTask must not leak leaseToken inside task, runs or events')
  assertEqual(events.length, 2, 'claimTask view.events length')
  const claimEvent = events[events.length - 1]
  assertEqual(claimEvent.type, 'task.claimed', 'claim event type')
  assertEqual(claimEvent.taskId, task.id, 'claim event taskId')
  actorMatches(claimEvent.actor, agentA, 'claim event actor')
  assertRunRef(claimEvent, run.id, 'task.claimed event')

  const got = await adapter.getTask(task.id)
  assertCleanView(got, 'getTask after claim view')
  assertEqual(got.task.status, 'in_progress', 'getTask after claim status')
  assertEqual(got.task.activeRunId, run.id, 'getTask after claim activeRunId')
  assertEqual(got.runs.length, 1, 'getTask after claim runs length')
  assert(!JSON.stringify(got).includes(token), 'getTask must not leak leaseToken')
  const listed = await adapter.listTasks()
  assert(Array.isArray(listed), 'listTasks must return an array')
  assert(!JSON.stringify(listed).includes(token), 'listTasks must not leak leaseToken')
  const listedTask = listed.find((item) => item.id === task.id)
  assert(listedTask, 'listTasks must include the claimed task')
  assertEqual(listedTask.status, 'in_progress', 'listed task.status')

  const created2 = await adapter.createTask({ title: 'Default lease claim' }, { actor: human })
  const claimed2 = await adapter.claimTask(created2.task.id, { actor: agentB })
  assertCleanView(claimed2, 'claimTask default-lease view', { allowTopLevelLeaseToken: true })
  assertString(claimed2.leaseToken, 'default-lease claimToken', { minLength: 32 })
  assertEqual(claimed2.task.sessionId, agentB.id, 'default-lease claim sessionId')
  const run2 = claimed2.runs.find((item) => item.id === claimed2.task.activeRunId)
  assert(run2, 'default-lease claim must expose its active run')
  assert(run2.leaseExpiresAt > run2.heartbeatAt, 'default lease duration must be positive')
}

async function checkSecondClaim(ctx) {
  const { adapter, agentA, agentB, leaseMs } = ctx
  const a = await createAndClaim(ctx, 'Second claim', { leaseMs })
  const beforeClaimAgain = await adapter.getTask(a.taskId)
  await expectCode(() => adapter.claimTask(a.taskId, { actor: agentA, leaseMs }), 'not_claimable', 'claim in_progress task with same agent')
  await expectCode(() => adapter.claimTask(a.taskId, { actor: agentB, leaseMs }), 'not_claimable', 'claim in_progress task with another agent')
  const afterClaimAgain = await adapter.getTask(a.taskId)
  assertEqual(afterClaimAgain.task.revision, beforeClaimAgain.task.revision, 'failed claim must not change revision')
  assertEqual(afterClaimAgain.task.attempts, 1, 'failed claim must not change attempts')
  assertEqual(afterClaimAgain.runs.length, 1, 'failed claim must not create a run')
  assertEqual(afterClaimAgain.events.length, beforeClaimAgain.events.length, 'failed claim must not append events')
  assertEqual(afterClaimAgain.task.status, 'in_progress', 'failed claims leave task in_progress')

  const reviewClaim = await createAndClaim(ctx, 'Claim on review', { leaseMs })
  await adapter.completeTask(reviewClaim.taskId, {
    runId: reviewClaim.runId,
    leaseToken: reviewClaim.token,
    summary: 'done',
  })
  await expectCode(() => adapter.claimTask(reviewClaim.taskId, { actor: agentA, leaseMs }), 'not_claimable', 'claim task in review')

  const blockedClaim = await createAndClaim(ctx, 'Claim on blocked', { leaseMs })
  await adapter.blockTask(blockedClaim.taskId, {
    runId: blockedClaim.runId,
    leaseToken: blockedClaim.token,
    reason: 'need input',
  })
  await expectCode(() => adapter.claimTask(blockedClaim.taskId, { actor: agentA, leaseMs }), 'not_claimable', 'claim task in blocked by same agent')
  await expectCode(() => adapter.claimTask(blockedClaim.taskId, { actor: agentB, leaseMs }), 'not_claimable', 'claim task in blocked by other agent')
}

async function checkAssignee(ctx) {
  const { adapter, human, agentA, agentB, leaseMs } = ctx
  const assigneeA = { kind: 'agent', id: agentA.id, name: agentA.name }
  const t1 = await adapter.createTask({ title: 'Assigned to A' }, { actor: human })
  const assigned = await adapter.assignTask(t1.task.id, { actor: human, assignee: assigneeA })
  assertCleanView(assigned, 'assignTask view')
  assertMutation(t1, assigned, 'task.assigned', 'assign to agent A')
  assertEqual(assigned.task.assignee.kind, 'agent', 'assigned task assignee.kind')
  assertEqual(assigned.task.assignee.id, agentA.id, 'assigned task assignee.id')
  assertEqual(assigned.task.assignee.name, agentA.name, 'assigned task assignee.name')
  actorMatches(assigned.events[assigned.events.length - 1].actor, human, 'assign event actor')

  await expectCode(() => adapter.claimTask(t1.task.id, { actor: agentB, leaseMs }), 'not_claimable', 'claim task assigned to agent A as agent B')
  const stillOpen = await adapter.getTask(t1.task.id)
  assertEqual(stillOpen.task.status, 'open', 'failed assignee claim leaves task open')
  assertEqual(stillOpen.task.attempts, 0, 'failed assignee claim must not increment attempts')
  assertEqual(stillOpen.runs.length, 0, 'failed assignee claim must not create a run')

  const mine = await adapter.listTasks({ assigneeId: agentA.id })
  assert(Array.isArray(mine), 'listTasks({assigneeId}) must return an array')
  assert(mine.some((item) => item.id === t1.task.id), 'listTasks({assigneeId}) must include the task assigned to agent A')
  assert(mine.every((item) => item.assignee && item.assignee.id === agentA.id), 'listTasks({assigneeId}) must filter by assignee id')
  const none = await adapter.listTasks({ assigneeId: 'no-such-assignee-conformance' })
  assert(!none.some((item) => item.id === t1.task.id), 'listTasks({assigneeId}) must exclude other assignees')

  const claimed = await adapter.claimTask(t1.task.id, { actor: agentA, leaseMs })
  assertCleanView(claimed, 'assigned claim view', { allowTopLevelLeaseToken: true })
  assertEqual(claimed.task.status, 'in_progress', 'assigned agent A must be able to claim')
  assertEqual(claimed.task.sessionId, agentA.id, 'assigned claim sessionId')

  const t2 = await adapter.createTask({ title: 'Unassigned claim' }, { actor: human })
  const c2 = await adapter.claimTask(t2.task.id, { actor: agentB, leaseMs })
  assertCleanView(c2, 'unassigned claim view', { allowTopLevelLeaseToken: true })
  assertEqual(c2.task.status, 'in_progress', 'unassigned task must be claimable by any agent')

  const t3 = await adapter.createTask({
    title: 'Human assigned',
    assignee: { kind: 'human', id: human.id, name: human.name },
  }, { actor: human })
  await expectCode(() => adapter.claimTask(t3.task.id, { actor: agentA, leaseMs }), 'not_claimable', 'agent claiming human-assigned task')

  const t4 = await adapter.createTask({
    title: 'Name matched assignee',
    assignee: { kind: 'agent', id: 'agent-other-id-conformance', name: agentA.name },
  }, { actor: human })
  const c4 = await adapter.claimTask(t4.task.id, { actor: agentA, leaseMs })
  assertCleanView(c4, 'name-matched claim view', { allowTopLevelLeaseToken: true })
  assertEqual(c4.task.status, 'in_progress', 'assignee.name matching actor.name must permit claim')
}

async function checkDependencies(ctx) {
  const { adapter, human, agentA, leaseMs } = ctx
  const blocker = await adapter.createTask({ title: 'Blocker' }, { actor: human })
  const dependent = await adapter.createTask({ title: 'Dependent', blockedBy: [blocker.task.id] }, { actor: human })
  assertEqual(dependent.task.blockedBy, [blocker.task.id], 'blockedBy must be stored')
  await expectCode(() => adapter.claimTask(dependent.task.id, { actor: agentA, leaseMs }), 'task_not_ready', 'claim with open blocker')
  const unchanged = await adapter.getTask(dependent.task.id)
  assertEqual(unchanged.task.status, 'open', 'task_not_ready claim leaves task open')
  assertEqual(unchanged.task.revision, 1, 'task_not_ready claim leaves revision at 1')
  assertEqual(unchanged.task.attempts, 0, 'task_not_ready claim leaves attempts 0')
  assertEqual(unchanged.runs.length, 0, 'task_not_ready claim creates no run')

  const bClaim = await adapter.claimTask(blocker.task.id, { actor: agentA, leaseMs })
  const bView = await adapter.completeTask(blocker.task.id, {
    runId: bClaim.task.activeRunId,
    leaseToken: bClaim.leaseToken,
    summary: 'blocker finished',
  })
  assertEqual(bView.task.status, 'review', 'completed blocker is in review')
  await expectCode(() => adapter.claimTask(dependent.task.id, { actor: agentA, leaseMs }), 'task_not_ready', 'claim with blocker in review')
  await adapter.acceptTask(blocker.task.id, { actor: human })
  const dClaim = await adapter.claimTask(dependent.task.id, { actor: agentA, leaseMs })
  assertCleanView(dClaim, 'dependent claim view', { allowTopLevelLeaseToken: true })
  assertEqual(dClaim.task.status, 'in_progress', 'dependent claim succeeds after blocker is done')
  assertEqual(dClaim.task.attempts, 1, 'dependent claim attempts')

  const cancelledBlocker = await adapter.createTask({ title: 'Cancelled blocker' }, { actor: human })
  const dep2 = await adapter.createTask({ title: 'Dep on cancelled', blockedBy: [cancelledBlocker.task.id] }, { actor: human })
  await adapter.cancelTask(cancelledBlocker.task.id, { actor: human, reason: 'not needed' })
  const c2 = await adapter.claimTask(dep2.task.id, { actor: agentA, leaseMs })
  assertCleanView(c2, 'cancelled-blocker claim view', { allowTopLevelLeaseToken: true })
  assertEqual(c2.task.status, 'in_progress', 'claim succeeds when blocker is cancelled')

  const failing = await createAndClaim(ctx, 'Failing blocker', { leaseMs })
  const dep3 = await adapter.createTask({ title: 'Dep on failed', blockedBy: [failing.taskId] }, { actor: human })
  await adapter.failTask(failing.taskId, { runId: failing.runId, leaseToken: failing.token, error: 'boom' })
  await expectCode(() => adapter.claimTask(dep3.task.id, { actor: agentA, leaseMs }), 'task_not_ready', 'claim with failed blocker back in open')

  const blkA = await adapter.createTask({ title: 'Multi A' }, { actor: human })
  const blkB = await adapter.createTask({ title: 'Multi B' }, { actor: human })
  const dep4 = await adapter.createTask({ title: 'Dep on two', blockedBy: [blkA.task.id, blkB.task.id] }, { actor: human })
  const claimA = await adapter.claimTask(blkA.task.id, { actor: agentA, leaseMs })
  await adapter.completeTask(blkA.task.id, {
    runId: claimA.task.activeRunId,
    leaseToken: claimA.leaseToken,
    summary: 'a done',
  })
  await adapter.acceptTask(blkA.task.id, { actor: human })
  await expectCode(() => adapter.claimTask(dep4.task.id, { actor: agentA, leaseMs }), 'task_not_ready', 'claim with one of two blockers still open')
  await adapter.cancelTask(blkB.task.id, { actor: human })
  const d4 = await adapter.claimTask(dep4.task.id, { actor: agentA, leaseMs })
  assertCleanView(d4, 'multi-blocker claim view', { allowTopLevelLeaseToken: true })
  assertEqual(d4.task.status, 'in_progress', 'claim succeeds when all blockers are done or cancelled')
}

async function checkInvalidInput(ctx) {
  const { adapter, human, agentA, leaseMs } = ctx
  const existing = await adapter.createTask({ id: 'task_conformance_existing_blocker', title: 'Existing blocker' }, { actor: human })
  assertEqual(existing.task.id, 'task_conformance_existing_blocker', 'createTask must honor an explicit valid id')
  const explicit = await adapter.createTask({ id: 'task.conformance:explicit-1_2', title: 'Explicit id task' }, { actor: human })
  assertEqual(explicit.task.id, 'task.conformance:explicit-1_2', 'createTask must accept allowed explicit id characters')
  const beforeCount = (await adapter.listTasks()).length
  const invalidCreates = [
    ['duplicate explicit id', () => adapter.createTask({ id: 'task_conformance_existing_blocker', title: 'x' }, { actor: human })],
    ['empty explicit id', () => adapter.createTask({ id: '', title: 'x' }, { actor: human })],
    ['explicit id with space', () => adapter.createTask({ id: 'bad id', title: 'x' }, { actor: human })],
    ['explicit id starting with punctuation', () => adapter.createTask({ id: '.leading', title: 'x' }, { actor: human })],
    ['explicit id over 128 chars', () => adapter.createTask({ id: 'a'.repeat(129), title: 'x' }, { actor: human })],
    ['non-string explicit id', () => adapter.createTask({ id: 123, title: 'x' }, { actor: human })],
    ['missing title', () => adapter.createTask({}, { actor: human })],
    ['empty title', () => adapter.createTask({ title: '' }, { actor: human })],
    ['whitespace title', () => adapter.createTask({ title: '   ' }, { actor: human })],
    ['non-string title', () => adapter.createTask({ title: 42 }, { actor: human })],
    ['title over 200 chars', () => adapter.createTask({ title: 't'.repeat(201) }, { actor: human })],
    ['non-string description', () => adapter.createTask({ title: 'x', description: 5 }, { actor: human })],
    ['description over 20000 chars', () => adapter.createTask({ title: 'x', description: 'd'.repeat(20001) }, { actor: human })],
    ['invalid priority', () => adapter.createTask({ title: 'x', priority: 'critical' }, { actor: human })],
    ['non-array blockedBy', () => adapter.createTask({ title: 'x', blockedBy: 'name' }, { actor: human })],
    ['non-string blockedBy entry', () => adapter.createTask({ title: 'x', blockedBy: [existing.task.id, 7] }, { actor: human })],
    ['unknown blockedBy id', () => adapter.createTask({ title: 'x', blockedBy: ['task_conformance_missing_dependency'] }, { actor: human })],
    ['duplicate blockedBy id', () => adapter.createTask({ title: 'x', blockedBy: [existing.task.id, existing.task.id] }, { actor: human })],
    ['self blockedBy id', () => adapter.createTask({ id: 'task_conformance_self_reference', title: 'x', blockedBy: ['task_conformance_self_reference'] }, { actor: human })],
    ['invalid assignee string', () => adapter.createTask({ title: 'x', assignee: 'agent-a' }, { actor: human })],
    ['invalid assignee kind', () => adapter.createTask({ title: 'x', assignee: { kind: 'robot', id: 'r1' } }, { actor: human })],
    ['agent assignee without id', () => adapter.createTask({ title: 'x', assignee: { kind: 'agent' } }, { actor: human })],
    ['non-unassigned assignee without id or name', () => adapter.createTask({ title: 'x', assignee: { kind: 'human' } }, { actor: human })],
    ['invalid workspace type', () => adapter.createTask({ title: 'x', workspace: 'here' }, { actor: human })],
    ['invalid workspace cwd', () => adapter.createTask({ title: 'x', workspace: { cwd: 5 } }, { actor: human })],
    ['invalid workspace id', () => adapter.createTask({ title: 'x', workspace: { workspaceId: false } }, { actor: human })],
  ]
  for (const [label, fn] of invalidCreates) {
    await expectCode(fn, 'invalid_input', 'createTask ' + label)
  }
  const afterCount = (await adapter.listTasks()).length
  assertEqual(afterCount, beforeCount, 'invalid createTask calls must not persist tasks')

  await expectCode(
    () => adapter.assignTask(existing.task.id, { actor: human, assignee: { kind: 'bogus' } }),
    'invalid_input',
    'assignTask invalid assignee kind',
  )
  await expectCode(
    () => adapter.assignTask(existing.task.id, { actor: human }),
    'invalid_input',
    'assignTask missing assignee',
  )
  await expectCode(
    () => adapter.assignTask(existing.task.id, { actor: human, assignee: { kind: 'unassigned' }, expectedRevision: 'one' }),
    'invalid_input',
    'assignTask invalid expectedRevision type',
  )
  await expectCode(
    () => adapter.assignTask('task_conformance_missing_assign', { actor: human, assignee: { kind: 'unassigned' } }),
    'task_not_found',
    'assignTask unknown task',
  )
  await expectCode(
    () => adapter.claimTask('task_conformance_missing_claim', { actor: agentA, leaseMs }),
    'task_not_found',
    'claimTask unknown task',
  )
  await expectCode(
    () => adapter.commentTask(existing.task.id, { actor: human, body: '' }),
    'invalid_input',
    'commentTask empty body',
  )
  await expectCode(
    () => adapter.commentTask(existing.task.id, { actor: human, body: '   ' }),
    'invalid_input',
    'commentTask whitespace body',
  )
  await expectCode(
    () => adapter.commentTask(existing.task.id, { actor: human, body: 'b'.repeat(4001) }),
    'invalid_input',
    'commentTask body over 4000 chars',
  )
  await expectCode(
    () => adapter.commentTask(existing.task.id, { actor: human, body: 42 }),
    'invalid_input',
    'commentTask non-string body',
  )
  await expectCode(
    () => adapter.commentTask('task_conformance_missing_comment', { actor: human, body: 'hi' }),
    'task_not_found',
    'commentTask unknown task',
  )
  await expectCode(
    () => adapter.heartbeatTask('task_conformance_missing_heartbeat', { runId: 'run_missing', leaseToken: 'x'.repeat(40) }),
    'task_not_found',
    'heartbeatTask unknown task',
  )
  await expectCode(
    () => adapter.completeTask('task_conformance_missing_complete', { runId: 'run_missing', leaseToken: 'x'.repeat(40), summary: 'hi' }),
    'task_not_found',
    'completeTask unknown task',
  )
  await expectCode(
    () => adapter.blockTask('task_conformance_missing_block', { runId: 'run_missing', leaseToken: 'x'.repeat(40), reason: 'hi' }),
    'task_not_found',
    'blockTask unknown task',
  )
  await expectCode(
    () => adapter.failTask('task_conformance_missing_fail', { runId: 'run_missing', leaseToken: 'x'.repeat(40), error: 'hi' }),
    'task_not_found',
    'failTask unknown task',
  )
  await expectCode(
    () => adapter.acceptTask('task_conformance_missing_accept', { actor: human }),
    'task_not_found',
    'acceptTask unknown task',
  )
  await expectCode(
    () => adapter.rejectTask('task_conformance_missing_reject', { actor: human }),
    'task_not_found',
    'rejectTask unknown task',
  )
  await expectCode(
    () => adapter.unblockTask('task_conformance_missing_unblock', { actor: human }),
    'task_not_found',
    'unblockTask unknown task',
  )
  await expectCode(
    () => adapter.cancelTask('task_conformance_missing_cancel', { actor: human }),
    'task_not_found',
    'cancelTask unknown task',
  )
}

async function checkLeaseFencing(ctx) {
  const { adapter, human, agentA, agentB, leaseMs } = ctx
  const a = await createAndClaim(ctx, 'Lease fencing', { leaseMs })
  const baseline = await adapter.getTask(a.taskId)
  const wrongToken = 'wrong-' + a.token
  const wrongRunId = 'run_conformance_wrong'
  const cases = [
    ['heartbeat wrong leaseToken', () => adapter.heartbeatTask(a.taskId, { runId: a.runId, leaseToken: wrongToken })],
    ['heartbeat wrong runId', () => adapter.heartbeatTask(a.taskId, { runId: wrongRunId, leaseToken: a.token })],
    ['heartbeat missing leaseToken', () => adapter.heartbeatTask(a.taskId, { runId: a.runId })],
    ['heartbeat missing runId', () => adapter.heartbeatTask(a.taskId, { leaseToken: a.token })],
    ['heartbeat empty leaseToken', () => adapter.heartbeatTask(a.taskId, { runId: a.runId, leaseToken: '' })],
    ['complete wrong leaseToken', () => adapter.completeTask(a.taskId, { runId: a.runId, leaseToken: wrongToken, summary: 'nope' })],
    ['complete wrong runId', () => adapter.completeTask(a.taskId, { runId: wrongRunId, leaseToken: a.token, summary: 'nope' })],
    ['complete missing leaseToken', () => adapter.completeTask(a.taskId, { runId: a.runId, summary: 'nope' })],
    ['complete missing runId', () => adapter.completeTask(a.taskId, { leaseToken: a.token, summary: 'nope' })],
    ['block wrong leaseToken', () => adapter.blockTask(a.taskId, { runId: a.runId, leaseToken: wrongToken, reason: 'nope' })],
    ['block wrong runId', () => adapter.blockTask(a.taskId, { runId: wrongRunId, leaseToken: a.token, reason: 'nope' })],
    ['fail wrong leaseToken', () => adapter.failTask(a.taskId, { runId: a.runId, leaseToken: wrongToken, error: 'nope' })],
    ['fail wrong runId', () => adapter.failTask(a.taskId, { runId: wrongRunId, leaseToken: a.token, error: 'nope' })],
  ]
  for (const [label, fn] of cases) {
    await expectCode(fn, 'invalid_lease', label)
  }
  const unchanged = await adapter.getTask(a.taskId)
  assertEqual(unchanged.task.status, 'in_progress', 'invalid lease calls must leave task in_progress')
  assertEqual(unchanged.task.revision, baseline.task.revision, 'invalid lease calls must not change revision')
  assertEqual(unchanged.task.activeRunId, a.runId, 'invalid lease calls must keep activeRunId')
  assertEqual(unchanged.runs.length, 1, 'invalid lease calls must not create runs')
  assertEqual(unchanged.events.length, baseline.events.length, 'invalid lease calls must not append events')

  const b = await createAndClaim(ctx, 'Lease fencing other', { actor: agentB, leaseMs })
  await expectCode(
    () => adapter.completeTask(a.taskId, { runId: b.runId, leaseToken: b.token, summary: 'nope' }),
    'invalid_lease',
    'complete using another task run and token',
  )
  await expectCode(
    () => adapter.heartbeatTask(b.taskId, { runId: a.runId, leaseToken: a.token }),
    'invalid_lease',
    'heartbeat using another task run and token',
  )
  const completed = await adapter.completeTask(a.taskId, {
    runId: a.runId,
    leaseToken: a.token,
    summary: 'valid completion after failed attempts',
  })
  assertCleanView(completed, 'complete after invalid attempts view')
  assertEqual(completed.task.status, 'review', 'valid lease still completes after rejected calls')

  const openTask = await adapter.createTask({ title: 'No active run' }, { actor: human })
  const fakeRun = 'run_conformance_missing'
  const fakeToken = 'f'.repeat(48)
  await expectCode(
    () => adapter.heartbeatTask(openTask.task.id, { runId: fakeRun, leaseToken: fakeToken }),
    'invalid_lease',
    'heartbeat task with no active run',
  )
  await expectCode(
    () => adapter.completeTask(openTask.task.id, { runId: fakeRun, leaseToken: fakeToken, summary: 'nope' }),
    'invalid_lease',
    'complete task with no active run',
  )
  await expectCode(
    () => adapter.blockTask(openTask.task.id, { runId: fakeRun, leaseToken: fakeToken, reason: 'nope' }),
    'invalid_lease',
    'block task with no active run',
  )
  await expectCode(
    () => adapter.failTask(openTask.task.id, { runId: fakeRun, leaseToken: fakeToken, error: 'nope' }),
    'invalid_lease',
    'fail task with no active run',
  )
  await expectCode(
    () => adapter.completeTask(a.taskId, { runId: a.runId, leaseToken: a.token, summary: 'again' }),
    'invalid_lease',
    'complete task already in review',
  )
  await expectCode(
    () => adapter.blockTask(a.taskId, { runId: a.runId, leaseToken: a.token, reason: 'again' }),
    'invalid_lease',
    'block task already in review',
  )
  await expectCode(
    () => adapter.completeTask('task_conformance_missing_run', { runId: fakeRun, leaseToken: fakeToken, summary: 'nope' }),
    'task_not_found',
    'complete unknown task',
  )
}

async function checkHeartbeat(ctx) {
  const { adapter, agentA, leaseMs } = ctx
  const shortLease = Math.max(leaseMs, 1000)
  const longLease = shortLease * 4 + 1000
  const a = await createAndClaim(ctx, 'Heartbeat extends lease', { leaseMs: shortLease })
  const initialRun = a.claimView.runs.find((item) => item.id === a.runId)
  const oldExpiry = initialRun.leaseExpiresAt
  const oldHeartbeatAt = initialRun.heartbeatAt
  const before = a.claimView
  const hb = await adapter.heartbeatTask(a.taskId, { runId: a.runId, leaseToken: a.token, leaseMs: longLease })
  assertCleanView(hb, 'heartbeatTask view')
  const hbEvent = assertMutation(before, hb, 'run.heartbeat', 'heartbeat')
  assertEqual(hb.task.status, 'in_progress', 'heartbeat keeps task in_progress')
  const hbRun = hb.runs.find((item) => item.id === a.runId)
  assert(hbRun, 'heartbeat view must include the run')
  assertEqual(hbRun.status, 'running', 'heartbeat run.status')
  assert(hbRun.leaseExpiresAt > oldExpiry, 'heartbeat must extend leaseExpiresAt past the old expiry')
  assertEqual(hbRun.leaseExpiresAt, hbRun.heartbeatAt + longLease, 'heartbeat leaseExpiresAt must equal heartbeatAt + leaseMs')
  assert(hbRun.heartbeatAt >= oldHeartbeatAt, 'heartbeatAt must not move backwards')
  actorMatches(hbEvent.actor, agentA, 'run.heartbeat event actor')
  assertRunRef(hbEvent, a.runId, 'run.heartbeat event')

  const early = await adapter.sweep(oldExpiry)
  assert(early && Array.isArray(early.expiredTaskIds), 'sweep must return {expiredTaskIds: string[]}')
  assert(!early.expiredTaskIds.includes(a.taskId), 'sweep at the old expiry must not expire a heartbeat-extended lease')
  const stillRunning = await adapter.getTask(a.taskId)
  assertEqual(stillRunning.task.status, 'in_progress', 'task stays in_progress after sweep at old expiry')
  assertEqual(stillRunning.task.activeRunId, a.runId, 'activeRunId stays after sweep at old expiry')
  assertEqual(stillRunning.runs.find((item) => item.id === a.runId).status, 'running', 'run stays running after sweep at old expiry')
  const completed = await adapter.completeTask(a.taskId, {
    runId: a.runId,
    leaseToken: a.token,
    summary: 'completed under extended lease',
  })
  assertEqual(completed.task.status, 'review', 'lease extended by heartbeat remains usable')

  const b = await createAndClaim(ctx, 'Heartbeat default lease', { leaseMs: shortLease })
  const bInitialRun = b.claimView.runs.find((item) => item.id === b.runId)
  const bBefore = b.claimView
  const hb2 = await adapter.heartbeatTask(b.taskId, { runId: b.runId, leaseToken: b.token })
  assertCleanView(hb2, 'heartbeatTask default-lease view')
  assertMutation(bBefore, hb2, 'run.heartbeat', 'heartbeat without leaseMs')
  const hb2Run = hb2.runs.find((item) => item.id === b.runId)
  assert(hb2Run.leaseExpiresAt >= bInitialRun.leaseExpiresAt, 'heartbeat without leaseMs must extend using the run lease duration')
  assertEqual(hb2Run.leaseExpiresAt, hb2Run.heartbeatAt + shortLease, 'heartbeat without leaseMs must use the stored run leaseMs')
}

async function checkComplete(ctx) {
  const { adapter, human, agentA, leaseMs } = ctx
  const a = await createAndClaim(ctx, 'Complete task', { leaseMs })
  const baseline = await adapter.getTask(a.taskId)
  const validArgs = { runId: a.runId, leaseToken: a.token }
  await expectCode(() => adapter.completeTask(a.taskId, { runId: a.runId, summary: 'no token' }), 'invalid_lease', 'complete without leaseToken')
  await expectCode(() => adapter.completeTask(a.taskId, { leaseToken: a.token, summary: 'no run' }), 'invalid_lease', 'complete without runId')
  await expectCode(() => adapter.completeTask(a.taskId, { summary: 'no lease fields' }), 'invalid_lease', 'complete without runId or leaseToken')

  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: '' })), 'invalid_input', 'complete empty summary')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: '   ' })), 'invalid_input', 'complete whitespace summary')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 's'.repeat(20001) })), 'invalid_input', 'complete summary over 20000 chars')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs)), 'invalid_input', 'complete missing summary')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 123 })), 'invalid_input', 'complete non-string summary')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 'ok', evidence: 'log' })), 'invalid_input', 'complete non-array evidence')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 'ok', evidence: [1] })), 'invalid_input', 'complete non-string evidence entry')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 'ok', artifacts: {} })), 'invalid_input', 'complete non-array artifacts')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 'ok', artifacts: [{ path: '' }] })), 'invalid_input', 'complete artifact empty path')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 'ok', artifacts: [{ path: '   ' }] })), 'invalid_input', 'complete artifact whitespace path')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 'ok', artifacts: [{ label: 'missing path' }] })), 'invalid_input', 'complete artifact missing path')
  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 'ok', artifacts: [{ path: 'a.txt', label: 7 }] })), 'invalid_input', 'complete artifact non-string label')
  await expectCode(
    () => adapter.completeTask(a.taskId, Object.assign({}, validArgs, {
      summary: 'ok',
      artifacts: Array.from({ length: 101 }, (_, index) => ({ path: 'file-' + index + '.txt' })),
    })),
    'invalid_input',
    'complete more than 100 artifacts',
  )
  const afterInvalid = await adapter.getTask(a.taskId)
  assertEqual(afterInvalid.task.status, 'in_progress', 'failed completions must leave task in_progress')
  assertEqual(afterInvalid.task.revision, baseline.task.revision, 'failed completions must not change revision')
  assertEqual(afterInvalid.task.activeRunId, a.runId, 'failed completions must keep activeRunId')
  assertEqual(afterInvalid.events.length, baseline.events.length, 'failed completions must not append events')

  const evidence = ['tests pass', 'verified manually']
  const artifacts = [{ path: 'src/a.js', label: 'Implementation' }, { path: 'README.md' }]
  const completed = await adapter.completeTask(a.taskId, Object.assign({}, validArgs, {
    summary: '  Finished the work  ',
    evidence,
    artifacts,
  }))
  assertCleanView(completed, 'completeTask view')
  const completeEvent = assertMutation(baseline, completed, 'run.completed', 'complete')
  assertEqual(completed.task.status, 'review', 'completed task.status must be review, not done')
  assertEqual(completed.task.activeRunId, null, 'completed task.activeRunId must be null')
  assertEqual(completed.task.lastError, null, 'completed task.lastError must be null')
  assert(completed.task.result && typeof completed.task.result === 'object', 'completed task.result must be set')
  assertEqual(completed.task.result.summary, 'Finished the work', 'result.summary must be trimmed')
  assertEqual(completed.task.result.evidence, evidence, 'result.evidence must be stored')
  assert(Array.isArray(completed.task.result.artifacts), 'result.artifacts must be an array')
  assertEqual(completed.task.result.artifacts.length, 2, 'result.artifacts length')
  assertEqual(completed.task.result.artifacts[0].path, 'src/a.js', 'result.artifacts[0].path')
  assertEqual(completed.task.result.artifacts[0].label, 'Implementation', 'result.artifacts[0].label')
  assertEqual(completed.task.result.artifacts[1].path, 'README.md', 'result.artifacts[1].path')
  assert(
    completed.task.result.artifacts[1].label === undefined || completed.task.result.artifacts[1].label === null,
    'result.artifacts[1].label must be omitted or null when not supplied',
  )
  assertNumber(completed.task.result.completedAt, 'result.completedAt')
  assert(
    completed.task.result.acceptedAt === undefined || completed.task.result.acceptedAt === null,
    'result.acceptedAt must not be set before acceptance',
  )
  assert(
    completed.task.result.acceptedBy === undefined || completed.task.result.acceptedBy === null,
    'result.acceptedBy must not be set before acceptance',
  )
  const completedRun = completed.runs.find((item) => item.id === a.runId)
  assert(completedRun, 'completed run must remain in view.runs')
  assertEqual(completedRun.status, 'completed', 'completed run.status')
  assertNumber(completedRun.endedAt, 'completed run.endedAt')
  actorMatches(completeEvent.actor, agentA, 'run.completed event actor')
  assertRunRef(completeEvent, a.runId, 'run.completed event')
  assert(!JSON.stringify(completed).includes(a.token), 'completeTask view must not leak leaseToken')
  const got = await adapter.getTask(a.taskId)
  assertCleanView(got, 'getTask after complete view')
  assertEqual(got.task.status, 'review', 'getTask after complete status')
  assertEqual(got.task.result.summary, 'Finished the work', 'getTask after complete result.summary')
  assert(!JSON.stringify(got).includes(a.token), 'getTask after complete must not leak leaseToken')
  const reviewList = await adapter.listTasks({ status: 'review' })
  assert(reviewList.some((item) => item.id === a.taskId), 'listTasks({status:"review"}) must include the completed task')
  const doneList = await adapter.listTasks({ status: 'done' })
  assert(!doneList.some((item) => item.id === a.taskId), 'listTasks({status:"done"}) must exclude the completed task')

  await expectCode(() => adapter.completeTask(a.taskId, Object.assign({}, validArgs, { summary: 'again' })), 'invalid_lease', 'complete task already in review')
  const neverClaimed = await adapter.createTask({ title: 'Never claimed' }, { actor: human })
  await expectCode(
    () => adapter.completeTask(neverClaimed.task.id, { runId: 'run_conformance_missing', leaseToken: 'f'.repeat(48), summary: 'nope' }),
    'invalid_lease',
    'complete open task with no active run',
  )
}

async function checkSweepExpiry(ctx) {
  const { adapter, human, agentA, leaseMs } = ctx
  const openTask = await adapter.createTask({ title: 'Open unaffected by sweep' }, { actor: human })
  const reviewPrep = await createAndClaim(ctx, 'Review unaffected by sweep', { leaseMs })
  await adapter.completeTask(reviewPrep.taskId, { runId: reviewPrep.runId, leaseToken: reviewPrep.token, summary: 'done' })
  const donePrep = await createAndClaim(ctx, 'Done unaffected by sweep', { leaseMs })
  await adapter.completeTask(donePrep.taskId, { runId: donePrep.runId, leaseToken: donePrep.token, summary: 'done' })
  await adapter.acceptTask(donePrep.taskId, { actor: human })
  const blockedPrep = await createAndClaim(ctx, 'Blocked unaffected by sweep', { leaseMs })
  await adapter.blockTask(blockedPrep.taskId, { runId: blockedPrep.runId, leaseToken: blockedPrep.token, reason: 'waiting' })
  const snapshot = async (taskId) => {
    const view = await adapter.getTask(taskId)
    return { status: view.task.status, revision: view.task.revision, events: view.events.length, activeRunId: view.task.activeRunId }
  }
  const beforeOpen = await snapshot(openTask.task.id)
  const beforeReview = await snapshot(reviewPrep.taskId)
  const beforeDone = await snapshot(donePrep.taskId)
  const beforeBlocked = await snapshot(blockedPrep.taskId)

  const a = await createAndClaim(ctx, 'Sweep expiry', { leaseMs })
  const claimRun = a.claimView.runs.find((item) => item.id === a.runId)
  const expiry = claimRun.leaseExpiresAt
  const claimRev = a.claimView.task.revision
  const claimEvents = a.claimView.events.length
  const swept = await adapter.sweep(expiry)
  assert(swept && Array.isArray(swept.expiredTaskIds), 'sweep must return {expiredTaskIds: string[]}')
  assert(swept.expiredTaskIds.every((id) => typeof id === 'string'), 'sweep expiredTaskIds must be strings')
  assert(swept.expiredTaskIds.includes(a.taskId), 'sweep(at = leaseExpiresAt) must expire the due run')
  const expiredView = await adapter.getTask(a.taskId)
  assertCleanView(expiredView, 'view after sweep expiry')
  assertEqual(expiredView.task.status, 'open', 'expired task must return to open')
  assertEqual(expiredView.task.activeRunId, null, 'expired task.activeRunId must be null')
  assertEqual(expiredView.task.lastError, 'lease expired', 'expired task.lastError')
  assertEqual(expiredView.task.revision, claimRev + 1, 'sweep expiry increments revision exactly once')
  assertEqual(expiredView.events.length, claimEvents + 1, 'sweep expiry appends exactly one event')
  const expiredRun = expiredView.runs.find((item) => item.id === a.runId)
  assert(expiredRun, 'expired run must remain in run history')
  assertEqual(expiredRun.status, 'expired', 'expired run.status')
  assertNumber(expiredRun.endedAt, 'expired run.endedAt')
  const expiredEvent = expiredView.events[expiredView.events.length - 1]
  assertEqual(expiredEvent.type, 'run.expired', 'expiry event type')
  actorMatches(expiredEvent.actor, { kind: 'system', id: 'lease-sweep' }, 'run.expired event actor')
  assertRunRef(expiredEvent, a.runId, 'run.expired event')

  const sweptAgain = await adapter.sweep(expiry)
  assert(sweptAgain && Array.isArray(sweptAgain.expiredTaskIds), 'second sweep must return expiredTaskIds array')
  assertEqual(sweptAgain.expiredTaskIds.length, 0, 'repeated sweep at the same time must not expire anything')
  const afterSweepAgain = await adapter.getTask(a.taskId)
  assertEqual(afterSweepAgain.task.revision, claimRev + 1, 'repeated sweep must not bump revision')
  assertEqual(afterSweepAgain.events.length, claimEvents + 1, 'repeated sweep must not append events')

  const afterOpen = await snapshot(openTask.task.id)
  const afterReview = await snapshot(reviewPrep.taskId)
  const afterDone = await snapshot(donePrep.taskId)
  const afterBlocked = await snapshot(blockedPrep.taskId)
  assertEqual(afterOpen, beforeOpen, 'sweep must not change an open task')
  assertEqual(afterReview, beforeReview, 'sweep must not change a review task')
  assertEqual(afterDone, beforeDone, 'sweep must not change a done task')
  assertEqual(afterBlocked, beforeBlocked, 'sweep must not change a blocked task')
  for (const unaffectedId of [openTask.task.id, reviewPrep.taskId, donePrep.taskId, blockedPrep.taskId]) {
    assert(!swept.expiredTaskIds.includes(unaffectedId), 'sweep must not report unaffected task ' + unaffectedId)
  }

  await expectCode(
    () => adapter.completeTask(a.taskId, { runId: a.runId, leaseToken: a.token, summary: 'late' }),
    'invalid_lease',
    'expired lease complete',
  )
  await expectCode(
    () => adapter.heartbeatTask(a.taskId, { runId: a.runId, leaseToken: a.token }),
    'invalid_lease',
    'expired lease heartbeat',
  )
  await expectCode(
    () => adapter.blockTask(a.taskId, { runId: a.runId, leaseToken: a.token, reason: 'late' }),
    'invalid_lease',
    'expired lease block',
  )
  await expectCode(
    () => adapter.failTask(a.taskId, { runId: a.runId, leaseToken: a.token, error: 'late' }),
    'invalid_lease',
    'expired lease fail',
  )

  const reclaimed = await adapter.claimTask(a.taskId, { actor: agentA, leaseMs })
  assertCleanView(reclaimed, 're-claim after expiry view', { allowTopLevelLeaseToken: true })
  assertString(reclaimed.leaseToken, 're-claim leaseToken', { minLength: 32 })
  assert(reclaimed.leaseToken !== a.token, 're-claim must mint a new leaseToken')
  assertEqual(reclaimed.task.status, 'in_progress', 're-claim status')
  assertEqual(reclaimed.task.attempts, 2, 're-claim attempts must be 2')
  assertString(reclaimed.task.activeRunId, 're-claim activeRunId')
  assert(reclaimed.task.activeRunId !== a.runId, 're-claim must create a new run')
  assertEqual(reclaimed.task.lastError, null, 're-claim clears lastError')
  assertEqual(reclaimed.task.result, null, 're-claim clears result')
  assertEqual(reclaimed.task.revision, claimRev + 2, 're-claim increments revision once')
  assertEqual(reclaimed.runs.length, 2, 'run history must keep expired and new runs')
  const oldRunInView = reclaimed.runs.find((item) => item.id === a.runId)
  assert(oldRunInView && oldRunInView.status === 'expired', 'expired run must remain in history')
  const newRun = reclaimed.runs.find((item) => item.id === reclaimed.task.activeRunId)
  assert(newRun && newRun.status === 'running', 'new run must be running')
  const lastClaimEvent = reclaimed.events[reclaimed.events.length - 1]
  assertEqual(lastClaimEvent.type, 'task.claimed', 're-claim event type')
  assertRunRef(lastClaimEvent, newRun.id, 're-claim event')
  await expectCode(
    () => adapter.completeTask(a.taskId, { runId: a.runId, leaseToken: a.token, summary: 'late again' }),
    'invalid_lease',
    'old token remains invalid after re-claim',
  )
  const done = await adapter.completeTask(a.taskId, {
    runId: newRun.id,
    leaseToken: reclaimed.leaseToken,
    summary: 'new attempt done',
  })
  assertEqual(done.task.status, 'review', 'new token must be usable to complete')
  const noArgSweep = await adapter.sweep()
  assert(noArgSweep && Array.isArray(noArgSweep.expiredTaskIds), 'sweep() with omitted at must return {expiredTaskIds: string[]}')
}

async function checkAcceptReject(ctx) {
  const { adapter, human, agentA, agentB, leaseMs } = ctx
  const a = await createAndClaim(ctx, 'Review flow', { leaseMs })
  const reviewView = await adapter.completeTask(a.taskId, {
    runId: a.runId,
    leaseToken: a.token,
    summary: 'ready for review',
    evidence: ['e1'],
  })
  assertEqual(reviewView.task.status, 'review', 'precondition: task is in review')
  await expectCode(() => adapter.acceptTask(a.taskId, { actor: agentA }), 'forbidden', 'agent accept')
  await expectCode(() => adapter.rejectTask(a.taskId, { actor: agentA }), 'forbidden', 'agent reject')
  await expectCode(() => adapter.acceptTask(a.taskId, { actor: agentB }), 'forbidden', 'other agent accept')
  await expectCode(() => adapter.acceptTask(a.taskId, { actor: { kind: 'system', id: 'system-conformance' } }), 'forbidden', 'system accept')

  const open = await adapter.createTask({ title: 'Open task' }, { actor: human })
  await expectCode(() => adapter.acceptTask(open.task.id, { actor: human }), 'task_not_in_review', 'accept open task')
  await expectCode(() => adapter.rejectTask(open.task.id, { actor: human }), 'task_not_in_review', 'reject open task')
  const inProgress = await createAndClaim(ctx, 'In-progress task', { leaseMs })
  await expectCode(() => adapter.acceptTask(inProgress.taskId, { actor: human }), 'task_not_in_review', 'accept in-progress task')
  await expectCode(() => adapter.rejectTask(inProgress.taskId, { actor: human }), 'task_not_in_review', 'reject in-progress task')

  const rejectReason = 'Please add tests'
  const rejected = await adapter.rejectTask(a.taskId, { actor: human, reason: rejectReason })
  assertCleanView(rejected, 'rejectTask view')
  const rejectEvent = assertMutation(reviewView, rejected, 'task.rejected', 'reject')
  assertEqual(rejected.task.status, 'open', 'rejected task must return to open')
  assertEqual(rejected.task.activeRunId, null, 'rejected task.activeRunId must be null')
  assert(rejected.task.result && typeof rejected.task.result === 'object', 'rejected task must keep result metadata')
  assertEqual(rejected.task.result.rejectionReason, rejectReason, 'result.rejectionReason')
  actorMatches(rejectEvent.actor, human, 'task.rejected event actor')
  assertEqual(rejectEvent.data && rejectEvent.data.reason, rejectReason, 'task.rejected event data.reason')

  const reclaim = await adapter.claimTask(a.taskId, { actor: agentA, leaseMs })
  assertCleanView(reclaim, 're-claim after reject view', { allowTopLevelLeaseToken: true })
  assertEqual(reclaim.task.attempts, 2, 're-claim after reject attempts')
  assertEqual(reclaim.task.result, null, 're-claim clears result')
  assertEqual(reclaim.task.status, 'in_progress', 're-claim after reject status')
  const completed2 = await adapter.completeTask(a.taskId, {
    runId: reclaim.task.activeRunId,
    leaseToken: reclaim.leaseToken,
    summary: 'added tests',
  })
  assertEqual(completed2.task.status, 'review', 'second completion moves task to review')
  const accepted = await adapter.acceptTask(a.taskId, { actor: human })
  assertCleanView(accepted, 'acceptTask view')
  const acceptEvent = assertMutation(completed2, accepted, 'task.accepted', 'accept')
  assertEqual(accepted.task.status, 'done', 'accepted task.status must be done')
  assertEqual(accepted.task.activeRunId, null, 'accepted task.activeRunId must be null')
  assertEqual(accepted.task.result.summary, 'added tests', 'accept preserves result.summary')
  assertNumber(accepted.task.result.completedAt, 'result.completedAt')
  assertNumber(accepted.task.result.acceptedAt, 'result.acceptedAt')
  actorMatches(accepted.task.result.acceptedBy, human, 'result.acceptedBy')
  actorMatches(acceptEvent.actor, human, 'task.accepted event actor')
  await expectCode(() => adapter.acceptTask(a.taskId, { actor: human }), 'task_not_in_review', 'accept already done task')
  await expectCode(() => adapter.rejectTask(a.taskId, { actor: human, reason: 'no' }), 'task_not_in_review', 'reject done task')

  const b = await createAndClaim(ctx, 'Default reject reason', { leaseMs })
  await adapter.completeTask(b.taskId, { runId: b.runId, leaseToken: b.token, summary: 'done' })
  const defaultRejected = await adapter.rejectTask(b.taskId, { actor: human })
  assertCleanView(defaultRejected, 'default reject view')
  assertEqual(defaultRejected.task.status, 'open', 'default reject returns to open')
  assertEqual(defaultRejected.task.result.rejectionReason, 'changes requested', 'default rejection reason')

  const c = await createAndClaim(ctx, 'Bad reject reason', { leaseMs })
  const cReview = await adapter.completeTask(c.taskId, { runId: c.runId, leaseToken: c.token, summary: 'done' })
  const cRev = cReview.task.revision
  await expectCode(() => adapter.rejectTask(c.taskId, { actor: human, reason: 'r'.repeat(4001) }), 'invalid_input', 'reject reason over 4000 chars')
  await expectCode(() => adapter.rejectTask(c.taskId, { actor: human, reason: 42 }), 'invalid_input', 'reject non-string reason')
  const cStill = await adapter.getTask(c.taskId)
  assertEqual(cStill.task.status, 'review', 'invalid reject leaves task in review')
  assertEqual(cStill.task.revision, cRev, 'invalid reject must not bump revision')
  const cRejected = await adapter.rejectTask(c.taskId, { actor: human, reason: 'ok' })
  assertEqual(cRejected.task.status, 'open', 'valid reject after invalid attempts succeeds')

  const systemRejectActor = { kind: 'system', id: 'agent-review', name: 'Reviewer' }
  const systemReview = await createAndClaim(ctx, 'System reject', { leaseMs })
  await adapter.completeTask(systemReview.taskId, { runId: systemReview.runId, leaseToken: systemReview.token, summary: 'needs rework' })
  const systemRejected = await adapter.rejectTask(systemReview.taskId, { actor: systemRejectActor, reason: 'agent review failed' })
  assertCleanView(systemRejected, 'system reject view')
  assertEqual(systemRejected.task.status, 'open', 'system reject returns to open')
  assertEqual(systemRejected.task.result.rejectionReason, 'agent review failed', 'system reject stores reason')
  const systemRejectEvent = systemRejected.events[systemRejected.events.length - 1]
  assertEqual(systemRejectEvent.type, 'task.rejected', 'system reject event type')
  actorMatches(systemRejectEvent.actor, systemRejectActor, 'system reject event actor')
  await expectCode(() => adapter.acceptTask(systemReview.taskId, { actor: human }), 'task_not_in_review', 'accept after system reject')
}

async function checkBlockUnblockFailCancel(ctx) {
  const { adapter, human, agentA, agentB, leaseMs } = ctx
  const a = await createAndClaim(ctx, 'Blocked task', { leaseMs })
  const beforeBlock = a.claimView
  const blockArgs = { runId: a.runId, leaseToken: a.token }
  await expectCode(() => adapter.blockTask(a.taskId, Object.assign({}, blockArgs, { reason: '' })), 'invalid_input', 'block empty reason')
  await expectCode(() => adapter.blockTask(a.taskId, Object.assign({}, blockArgs, { reason: '   ' })), 'invalid_input', 'block whitespace reason')
  await expectCode(() => adapter.blockTask(a.taskId, Object.assign({}, blockArgs, { reason: 'r'.repeat(4001) })), 'invalid_input', 'block reason over 4000 chars')
  await expectCode(() => adapter.blockTask(a.taskId, Object.assign({}, blockArgs)), 'invalid_input', 'block missing reason')
  await expectCode(() => adapter.blockTask(a.taskId, Object.assign({}, blockArgs, { reason: 42 })), 'invalid_input', 'block non-string reason')
  const stillActive = await adapter.getTask(a.taskId)
  assertEqual(stillActive.task.status, 'in_progress', 'invalid block leaves task in_progress')
  assertEqual(stillActive.task.revision, beforeBlock.task.revision, 'invalid block must not bump revision')
  const blockReason = 'Need API key'
  const blocked = await adapter.blockTask(a.taskId, Object.assign({}, blockArgs, { reason: blockReason }))
  assertCleanView(blocked, 'blockTask view')
  const blockEvent = assertMutation(beforeBlock, blocked, 'run.blocked', 'block')
  assertEqual(blocked.task.status, 'blocked', 'blocked task.status')
  assertEqual(blocked.task.activeRunId, null, 'blocked task.activeRunId')
  assertEqual(blocked.task.lastError, blockReason, 'blocked task.lastError')
  const blockedRun = blocked.runs.find((item) => item.id === a.runId)
  assert(blockedRun && blockedRun.status === 'blocked', 'blocked run.status')
  assertNumber(blockedRun.endedAt, 'blocked run.endedAt')
  actorMatches(blockEvent.actor, agentA, 'run.blocked event actor')
  assertRunRef(blockEvent, a.runId, 'run.blocked event')
  assertEqual(blockEvent.data && blockEvent.data.reason, blockReason, 'run.blocked event data.reason')
  assertEqual(blockedRun.question, undefined, 'plain block stores no question')
  await expectCode(() => adapter.heartbeatTask(a.taskId, blockArgs), 'invalid_lease', 'heartbeat after block')
  await expectCode(
    () => adapter.completeTask(a.taskId, Object.assign({}, blockArgs, { summary: 'late' })),
    'invalid_lease',
    'complete after block',
  )
  await expectCode(() => adapter.unblockTask(a.taskId, { actor: agentA }), 'forbidden', 'agent unblock')
  await expectCode(() => adapter.claimTask(a.taskId, { actor: agentA, leaseMs }), 'not_claimable', 'claim while blocked')
  const open = await adapter.createTask({ title: 'Not blocked' }, { actor: human })
  await expectCode(() => adapter.unblockTask(open.task.id, { actor: human }), 'task_not_blocked', 'unblock open task')

  const questioned = await createAndClaim(ctx, 'Structured block question', { leaseMs })
  const question = {
    text: 'Which API should this use?',
    options: [
      { label: 'Keep REST', tradeoff: 'Smaller change, less flexible' },
      { label: 'Switch to RPC', tradeoff: 'More work, clearer contract' },
    ],
    recommended: 'Keep REST',
  }
  await expectCode(
    () => adapter.blockTask(questioned.taskId, {
      runId: questioned.runId,
      leaseToken: questioned.token,
      reason: 'need a decision',
      question: { text: 'Which API?', options: [] },
    }),
    'invalid_input',
    'block empty question options',
  )
  const stillQuestioned = await adapter.getTask(questioned.taskId)
  assertEqual(stillQuestioned.task.status, 'in_progress', 'invalid question leaves task in_progress')
  const questionedBlocked = await adapter.blockTask(questioned.taskId, {
    runId: questioned.runId,
    leaseToken: questioned.token,
    reason: 'need a decision',
    question,
  })
  const questionedRun = questionedBlocked.runs.find((item) => item.id === questioned.runId)
  assertEqual(questionedRun && questionedRun.question, question, 'blocked run stores question')
  const questionedEvent = questionedBlocked.events[questionedBlocked.events.length - 1]
  assertEqual(questionedEvent.data && questionedEvent.data.question, question, 'run.blocked event data.question')
  assertCleanView(questionedBlocked, 'structured block view')

  const blockedForAssign = await createAndClaim(ctx, 'Blocked then assigned', { leaseMs })
  await adapter.blockTask(blockedForAssign.taskId, {
    runId: blockedForAssign.runId,
    leaseToken: blockedForAssign.token,
    reason: 'waiting',
  })
  const assignedWhileBlocked = await adapter.assignTask(blockedForAssign.taskId, {
    actor: human,
    assignee: { kind: 'agent', id: agentB.id, name: agentB.name },
  })
  assertEqual(assignedWhileBlocked.task.status, 'blocked', 'assign keeps blocked status')
  assertEqual(assignedWhileBlocked.task.assignee.id, agentB.id, 'assign while blocked stores assignee')

  const unblocked = await adapter.unblockTask(a.taskId, { actor: human })
  assertCleanView(unblocked, 'unblockTask view')
  assertMutation(blocked, unblocked, 'task.unblocked', 'unblock')
  assertEqual(unblocked.task.status, 'open', 'unblocked task.status')
  assertEqual(unblocked.task.lastError, null, 'unblocked task.lastError must be cleared')

  const f = await createAndClaim(ctx, 'Fail flow', { leaseMs })
  const failArgs = { runId: f.runId, leaseToken: f.token }
  const beforeFail = f.claimView
  await expectCode(() => adapter.failTask(f.taskId, Object.assign({}, failArgs, { error: '' })), 'invalid_input', 'fail empty error')
  await expectCode(() => adapter.failTask(f.taskId, Object.assign({}, failArgs, { error: '   ' })), 'invalid_input', 'fail whitespace error')
  await expectCode(() => adapter.failTask(f.taskId, Object.assign({}, failArgs, { error: 'e'.repeat(4001) })), 'invalid_input', 'fail error over 4000 chars')
  await expectCode(() => adapter.failTask(f.taskId, Object.assign({}, failArgs)), 'invalid_input', 'fail missing error')
  const failError = 'network timeout'
  const failed = await adapter.failTask(f.taskId, Object.assign({}, failArgs, { error: failError }))
  assertCleanView(failed, 'failTask view')
  const failEvent = assertMutation(beforeFail, failed, 'run.failed', 'fail')
  assertEqual(failed.task.status, 'open', 'failed task returns to open')
  assertEqual(failed.task.activeRunId, null, 'failed task.activeRunId')
  assertEqual(failed.task.lastError, failError, 'failed task.lastError')
  const failedRun = failed.runs.find((item) => item.id === f.runId)
  assert(failedRun && failedRun.status === 'failed', 'failed run.status')
  assertNumber(failedRun.endedAt, 'failed run.endedAt')
  actorMatches(failEvent.actor, agentA, 'run.failed event actor')
  assertRunRef(failEvent, f.runId, 'run.failed event')
  assertEqual(failEvent.data && failEvent.data.error, failError, 'run.failed event data.error')
  await expectCode(
    () => adapter.completeTask(f.taskId, Object.assign({}, failArgs, { summary: 'late' })),
    'invalid_lease',
    'complete after fail',
  )
  const reclaimed = await adapter.claimTask(f.taskId, { actor: agentA, leaseMs })
  assertCleanView(reclaimed, 're-claim after fail view', { allowTopLevelLeaseToken: true })
  assertEqual(reclaimed.task.attempts, 2, 're-claim after fail attempts')
  assertEqual(reclaimed.task.lastError, null, 're-claim clears lastError')
  assertEqual(reclaimed.task.result, null, 're-claim clears result')
  assertEqual(reclaimed.task.status, 'in_progress', 're-claim after fail status')

  const c = await createAndClaim(ctx, 'Cancel active', { leaseMs })
  const cancelArgs = { runId: c.runId, leaseToken: c.token }
  await expectCode(() => adapter.cancelTask(c.taskId, { actor: agentA }), 'forbidden', 'agent cancel active task')
  const cancelBefore = c.claimView
  const cancelReason = 'no longer needed'
  const cancelled = await adapter.cancelTask(c.taskId, { actor: human, reason: cancelReason })
  assertCleanView(cancelled, 'cancelTask view')
  const cancelEvent = assertMutation(cancelBefore, cancelled, 'task.cancelled', 'cancel active task')
  assertEqual(cancelled.task.status, 'cancelled', 'cancelled task.status')
  assertEqual(cancelled.task.activeRunId, null, 'cancelled task.activeRunId')
  const cancelledRun = cancelled.runs.find((item) => item.id === c.runId)
  assertEqual(cancelledRun.status, 'cancelled', 'active run must become cancelled')
  assertNumber(cancelledRun.endedAt, 'cancelled run.endedAt')
  actorMatches(cancelEvent.actor, human, 'task.cancelled event actor')
  assertEqual(cancelEvent.data && cancelEvent.data.reason, cancelReason, 'task.cancelled event data.reason')
  await expectCode(
    () => adapter.completeTask(c.taskId, Object.assign({}, cancelArgs, { summary: 'late' })),
    'invalid_lease',
    'complete after cancel',
  )
  await expectCode(() => adapter.cancelTask(c.taskId, { actor: human }), 'invalid_state', 'cancel already cancelled task')
  await expectCode(() => adapter.claimTask(c.taskId, { actor: agentA, leaseMs }), 'not_claimable', 'claim cancelled task')

  const openCancel = await adapter.createTask({ title: 'Cancel open' }, { actor: human })
  const openCancelled = await adapter.cancelTask(openCancel.task.id, { actor: human })
  assertEqual(openCancelled.task.status, 'cancelled', 'cancel open task')
  assertEqual(openCancelled.task.revision, 2, 'cancel open increments revision once')
  const reviewCancel = await createAndClaim(ctx, 'Cancel review', { leaseMs })
  await adapter.completeTask(reviewCancel.taskId, {
    runId: reviewCancel.runId,
    leaseToken: reviewCancel.token,
    summary: 'done',
  })
  const reviewCancelled = await adapter.cancelTask(reviewCancel.taskId, { actor: human, reason: 'rejecting wholesale' })
  assertEqual(reviewCancelled.task.status, 'cancelled', 'cancel review task')
  assertEqual(
    reviewCancelled.runs.find((item) => item.id === reviewCancel.runId).status,
    'completed',
    'cancel review leaves completed run completed',
  )
  const blockedCancel = await createAndClaim(ctx, 'Cancel blocked', { leaseMs })
  await adapter.blockTask(blockedCancel.taskId, {
    runId: blockedCancel.runId,
    leaseToken: blockedCancel.token,
    reason: 'waiting',
  })
  const blockedCancelled = await adapter.cancelTask(blockedCancel.taskId, { actor: human })
  assertEqual(blockedCancelled.task.status, 'cancelled', 'cancel blocked task')

  const doneTask = await createAndClaim(ctx, 'Cancel done', { leaseMs })
  await adapter.completeTask(doneTask.taskId, {
    runId: doneTask.runId,
    leaseToken: doneTask.token,
    summary: 'done',
  })
  const doneView = await adapter.acceptTask(doneTask.taskId, { actor: human })
  assertEqual(doneView.task.status, 'done', 'precondition: accepted task is done')
  const doneRev = doneView.task.revision
  const doneEvents = doneView.events.length
  await expectCode(() => adapter.cancelTask(doneTask.taskId, { actor: human }), 'invalid_state', 'cancel done task')
  const doneStill = await adapter.getTask(doneTask.taskId)
  assertEqual(doneStill.task.status, 'done', 'failed cancel leaves done task done')
  assertEqual(doneStill.task.revision, doneRev, 'failed cancel must not bump revision')
  assertEqual(doneStill.events.length, doneEvents, 'failed cancel must not append events')

  const inProg = await createAndClaim(ctx, 'Assign invalid state', { leaseMs })
  const assignee = { kind: 'agent', id: agentB.id, name: agentB.name }
  await expectCode(() => adapter.assignTask(inProg.taskId, { actor: human, assignee }), 'invalid_state', 'assign in_progress task')
  await adapter.completeTask(inProg.taskId, { runId: inProg.runId, leaseToken: inProg.token, summary: 'done' })
  await expectCode(() => adapter.assignTask(inProg.taskId, { actor: human, assignee }), 'invalid_state', 'assign review task')
  await adapter.acceptTask(inProg.taskId, { actor: human })
  await expectCode(() => adapter.assignTask(inProg.taskId, { actor: human, assignee }), 'invalid_state', 'assign done task')
  const openAssign = await adapter.createTask({ title: 'Assign open' }, { actor: human })
  const assignedOpen = await adapter.assignTask(openAssign.task.id, { actor: human, assignee })
  assertEqual(assignedOpen.task.assignee.id, agentB.id, 'assign open task must be allowed')
}

async function checkRevisionCas(ctx) {
  const { adapter, human, agentA, agentB, leaseMs } = ctx
  const assigneeA = { kind: 'agent', id: agentA.id, name: agentA.name }
  const assigneeB = { kind: 'agent', id: agentB.id, name: agentB.name }

  const t = await adapter.createTask({ title: 'CAS assign' }, { actor: human })
  await expectCode(
    () => adapter.assignTask(t.task.id, { actor: human, assignee: assigneeA, expectedRevision: 99 }),
    'revision_conflict',
    'assign expectedRevision mismatch',
  )
  const afterMismatch = await adapter.getTask(t.task.id)
  assertEqual(afterMismatch.task.revision, t.task.revision, 'revision conflict must not change revision')
  assertEqual(afterMismatch.task.assignee.kind, 'unassigned', 'revision conflict must not change assignee')
  assertEqual(afterMismatch.events.length, t.events.length, 'revision conflict must not append events')
  const assigned = await adapter.assignTask(t.task.id, {
    actor: human,
    assignee: assigneeA,
    expectedRevision: t.task.revision,
  })
  assertCleanView(assigned, 'assign expectedRevision match view')
  const assignEvent = assertMutation(t, assigned, 'task.assigned', 'assign with matching expectedRevision')
  actorMatches(assignEvent.actor, human, 'task.assigned event actor')
  await expectCode(
    () => adapter.assignTask(t.task.id, { actor: human, assignee: assigneeB, expectedRevision: t.task.revision }),
    'revision_conflict',
    'assign stale expectedRevision',
  )

  const openRev = assigned.task.revision
  await expectCode(
    () => adapter.claimTask(t.task.id, { actor: agentA, leaseMs, expectedRevision: t.task.revision }),
    'revision_conflict',
    'claim expectedRevision mismatch',
  )
  const afterBadClaim = await adapter.getTask(t.task.id)
  assertEqual(afterBadClaim.task.status, 'open', 'claim conflict leaves task open')
  assertEqual(afterBadClaim.task.attempts, 0, 'claim conflict must not increment attempts')
  assertEqual(afterBadClaim.task.revision, openRev, 'claim conflict must not change revision')
  assertEqual(afterBadClaim.runs.length, 0, 'claim conflict must not create a run')
  const claimed = await adapter.claimTask(t.task.id, { actor: agentA, leaseMs, expectedRevision: openRev })
  assertCleanView(claimed, 'claim expectedRevision match view', { allowTopLevelLeaseToken: true })
  assertMutation(assigned, claimed, 'task.claimed', 'claim with matching expectedRevision')
  const runId = claimed.task.activeRunId
  const token = claimed.leaseToken

  const hb = await adapter.heartbeatTask(t.task.id, { runId, leaseToken: token, leaseMs })
  assertCleanView(hb, 'heartbeat revision view')
  assertMutation(claimed, hb, 'run.heartbeat', 'heartbeat increments revision once')

  const commentBody = 'Progress note'
  const commented = await adapter.commentTask(t.task.id, { actor: agentB, body: commentBody })
  assertCleanView(commented, 'comment view')
  const commentEvent = assertMutation(hb, commented, 'task.commented', 'comment increments revision once')
  assertEqual(commented.task.status, 'in_progress', 'comment must not change status')
  assertEqual(commented.task.activeRunId, runId, 'comment must not change activeRunId')
  actorMatches(commentEvent.actor, agentB, 'task.commented event actor')
  assertEqual(commentEvent.data && commentEvent.data.body, commentBody, 'task.commented event data.body')

  const completed = await adapter.completeTask(t.task.id, { runId, leaseToken: token, summary: 'done' })
  assertMutation(commented, completed, 'run.completed', 'complete increments revision once')
  const reviewRev = completed.task.revision
  await expectCode(
    () => adapter.acceptTask(t.task.id, { actor: human, expectedRevision: reviewRev - 1 }),
    'revision_conflict',
    'accept expectedRevision mismatch',
  )
  const stillReview = await adapter.getTask(t.task.id)
  assertEqual(stillReview.task.status, 'review', 'accept conflict leaves task in review')
  assertEqual(stillReview.task.revision, reviewRev, 'accept conflict must not change revision')
  const accepted = await adapter.acceptTask(t.task.id, { actor: human, expectedRevision: reviewRev })
  assertCleanView(accepted, 'accept expectedRevision match view')
  assertMutation(completed, accepted, 'task.accepted', 'accept with matching expectedRevision')
  assertEqual(accepted.task.status, 'done', 'accept with matching expectedRevision succeeds')

  const rj = await createAndClaim(ctx, 'CAS reject', { leaseMs })
  const rjCompleted = await adapter.completeTask(rj.taskId, { runId: rj.runId, leaseToken: rj.token, summary: 'done' })
  const rjRev = rjCompleted.task.revision
  await expectCode(
    () => adapter.rejectTask(rj.taskId, { actor: human, reason: 'no', expectedRevision: rjRev - 1 }),
    'revision_conflict',
    'reject expectedRevision mismatch',
  )
  const rjStill = await adapter.getTask(rj.taskId)
  assertEqual(rjStill.task.status, 'review', 'reject conflict leaves task in review')
  assertEqual(rjStill.task.revision, rjRev, 'reject conflict must not change revision')
  const rjRejected = await adapter.rejectTask(rj.taskId, { actor: human, reason: 'no', expectedRevision: rjRev })
  assertMutation(rjCompleted, rjRejected, 'task.rejected', 'reject with matching expectedRevision')
  assertEqual(rjRejected.task.status, 'open', 'reject with matching expectedRevision succeeds')

  const ub = await createAndClaim(ctx, 'CAS unblock', { leaseMs })
  const ubBlocked = await adapter.blockTask(ub.taskId, { runId: ub.runId, leaseToken: ub.token, reason: 'waiting' })
  const ubRev = ubBlocked.task.revision
  await expectCode(
    () => adapter.unblockTask(ub.taskId, { actor: human, expectedRevision: ubRev - 1 }),
    'revision_conflict',
    'unblock expectedRevision mismatch',
  )
  const ubStill = await adapter.getTask(ub.taskId)
  assertEqual(ubStill.task.status, 'blocked', 'unblock conflict leaves task blocked')
  assertEqual(ubStill.task.revision, ubRev, 'unblock conflict must not change revision')
  const ubOpen = await adapter.unblockTask(ub.taskId, { actor: human, expectedRevision: ubRev })
  assertMutation(ubBlocked, ubOpen, 'task.unblocked', 'unblock with matching expectedRevision')
  assertEqual(ubOpen.task.status, 'open', 'unblock with matching expectedRevision succeeds')

  const cn = await adapter.createTask({ title: 'CAS cancel' }, { actor: human })
  await expectCode(
    () => adapter.cancelTask(cn.task.id, { actor: human, expectedRevision: cn.task.revision + 5 }),
    'revision_conflict',
    'cancel expectedRevision mismatch',
  )
  const cnStill = await adapter.getTask(cn.task.id)
  assertEqual(cnStill.task.status, 'open', 'cancel conflict leaves task open')
  assertEqual(cnStill.task.revision, cn.task.revision, 'cancel conflict must not change revision')
  const cnCancelled = await adapter.cancelTask(cn.task.id, { actor: human, expectedRevision: cn.task.revision })
  assertMutation(cn, cnCancelled, 'task.cancelled', 'cancel with matching expectedRevision')
  assertEqual(cnCancelled.task.status, 'cancelled', 'cancel with matching expectedRevision succeeds')

  const commentOnly = await adapter.createTask({ title: 'Comment on open' }, { actor: human })
  const commentedOpen = await adapter.commentTask(commentOnly.task.id, { actor: agentB, body: 'hello' })
  assertMutation(commentOnly, commentedOpen, 'task.commented', 'comment on open task')
  assertEqual(commentedOpen.task.status, 'open', 'comment on open task leaves status open')

  let cur = await adapter.createTask({ title: 'Revision sequence' }, { actor: human })
  let activeToken = null
  let activeRunId = null
  const step = async (eventType, label, fn) => {
    const before = cur
    const after = await fn(before)
    assertCleanView(after, label + ' view', { allowTopLevelLeaseToken: eventType === 'task.claimed' })
    assertMutation(before, after, eventType, label)
    cur = after
    return after
  }
  cur = await step('task.assigned', 'sequence assign', (before) =>
    adapter.assignTask(before.task.id, { actor: human, assignee: assigneeA }))
  cur = await step('task.claimed', 'sequence claim 1', async (before) => {
    const view = await adapter.claimTask(before.task.id, { actor: agentA, leaseMs })
    activeToken = view.leaseToken
    activeRunId = view.task.activeRunId
    return view
  })
  cur = await step('run.heartbeat', 'sequence heartbeat', (before) =>
    adapter.heartbeatTask(before.task.id, { runId: activeRunId, leaseToken: activeToken, leaseMs }))
  cur = await step('task.commented', 'sequence comment', (before) =>
    adapter.commentTask(before.task.id, { actor: agentB, body: 'sequence note' }))
  cur = await step('run.completed', 'sequence complete', (before) =>
    adapter.completeTask(before.task.id, { runId: activeRunId, leaseToken: activeToken, summary: 'done' }))
  cur = await step('task.rejected', 'sequence reject', (before) =>
    adapter.rejectTask(before.task.id, { actor: human, reason: 'changes requested' }))
  cur = await step('task.claimed', 'sequence claim 2', async (before) => {
    const view = await adapter.claimTask(before.task.id, { actor: agentA, leaseMs })
    activeToken = view.leaseToken
    activeRunId = view.task.activeRunId
    return view
  })
  cur = await step('run.failed', 'sequence fail', (before) =>
    adapter.failTask(before.task.id, { runId: activeRunId, leaseToken: activeToken, error: 'boom' }))
  cur = await step('task.claimed', 'sequence claim 3', async (before) => {
    const view = await adapter.claimTask(before.task.id, { actor: agentA, leaseMs })
    activeToken = view.leaseToken
    activeRunId = view.task.activeRunId
    return view
  })
  cur = await step('run.blocked', 'sequence block', (before) =>
    adapter.blockTask(before.task.id, { runId: activeRunId, leaseToken: activeToken, reason: 'need input' }))
  cur = await step('task.unblocked', 'sequence unblock', (before) =>
    adapter.unblockTask(before.task.id, { actor: human }))
  cur = await step('task.claimed', 'sequence claim 4', async (before) => {
    const view = await adapter.claimTask(before.task.id, { actor: agentA, leaseMs })
    activeToken = view.leaseToken
    activeRunId = view.task.activeRunId
    return view
  })
  cur = await step('task.cancelled', 'sequence cancel', (before) =>
    adapter.cancelTask(before.task.id, { actor: human, reason: 'done testing' }))
  assertEqual(cur.task.revision, 14, 'sequence final revision must be 14 (create + 13 mutations)')
  assertEqual(cur.events.length, 14, 'sequence final event count must be 14')
  assertEqual(cur.task.status, 'cancelled', 'sequence final status')
}

async function checkActorRules(ctx) {
  const { adapter, human, agentA, agentB, leaseMs } = ctx
  const systemActor = { kind: 'system', id: 'system-conformance' }
  const created = await adapter.createTask({ title: 'Human claim forbidden' }, { actor: human })
  await expectCode(() => adapter.claimTask(created.task.id, { actor: human, leaseMs }), 'forbidden', 'human claim')
  await expectCode(() => adapter.claimTask(created.task.id, { actor: systemActor, leaseMs }), 'forbidden', 'system claim')
  const afterClaims = await adapter.getTask(created.task.id)
  assertEqual(afterClaims.task.attempts, 0, 'forbidden claims must not create attempts')
  assertEqual(afterClaims.runs.length, 0, 'forbidden claims must not create runs')

  const byAgent = await adapter.createTask({ title: 'Agent created task' }, { actor: agentA })
  assertCleanView(byAgent, 'agent-created task view')
  assertEqual(byAgent.task.status, 'open', 'agent can create tasks')
  actorMatches(byAgent.task.createdBy, agentA, 'agent-created task.createdBy')
  actorMatches(byAgent.events[0].actor, agentA, 'task.created event actor')

  const commented = await adapter.commentTask(byAgent.task.id, { actor: agentB, body: 'agent comment' })
  assertMutation(byAgent, commented, 'task.commented', 'agent comment')
  actorMatches(commented.events[commented.events.length - 1].actor, agentB, 'agent comment event actor')
  assertEqual(commented.task.status, 'open', 'agent comment does not change status')
  const sysComment = await adapter.commentTask(byAgent.task.id, { actor: systemActor, body: 'system comment' })
  assertMutation(commented, sysComment, 'task.commented', 'system comment')
  actorMatches(sysComment.events[sysComment.events.length - 1].actor, systemActor, 'system comment event actor')

  await expectCode(
    () => adapter.assignTask(byAgent.task.id, { actor: agentA, assignee: { kind: 'agent', id: agentA.id, name: agentA.name } }),
    'forbidden',
    'agent assign',
  )
  const systemAssigned = await adapter.assignTask(byAgent.task.id, { actor: systemActor, assignee: { kind: 'human', id: human.id, name: human.name } })
  assertMutation(sysComment, systemAssigned, 'task.assigned', 'system assign')
  actorMatches(systemAssigned.events[systemAssigned.events.length - 1].actor, systemActor, 'system assign event actor')
  assertEqual(systemAssigned.task.assignee.kind, 'human', 'system assign can park a task on a human')
  await adapter.assignTask(byAgent.task.id, { actor: human, assignee: { kind: 'unassigned' } })
  const review = await createAndClaim(ctx, 'Review actor rules', { leaseMs })
  await adapter.completeTask(review.taskId, { runId: review.runId, leaseToken: review.token, summary: 'done' })
  await expectCode(() => adapter.acceptTask(review.taskId, { actor: agentA }), 'forbidden', 'agent accept')
  await expectCode(() => adapter.rejectTask(review.taskId, { actor: agentA }), 'forbidden', 'agent reject')
  await expectCode(() => adapter.acceptTask(review.taskId, { actor: systemActor }), 'forbidden', 'system accept')
  const systemRejectedReview = await adapter.rejectTask(review.taskId, { actor: systemActor, reason: 'system review reject' })
  assertEqual(systemRejectedReview.task.status, 'open', 'system reject allowed')
  actorMatches(systemRejectedReview.events[systemRejectedReview.events.length - 1].actor, systemActor, 'system reject actor rules event')
  const blocked = await createAndClaim(ctx, 'Blocked actor rules', { leaseMs })
  await adapter.blockTask(blocked.taskId, { runId: blocked.runId, leaseToken: blocked.token, reason: 'wait' })
  await expectCode(() => adapter.unblockTask(blocked.taskId, { actor: agentA }), 'forbidden', 'agent unblock')
  await expectCode(() => adapter.unblockTask(blocked.taskId, { actor: systemActor }), 'forbidden', 'system unblock')
  const openToCancel = await adapter.createTask({ title: 'Cancel actor rules' }, { actor: human })
  await expectCode(() => adapter.cancelTask(openToCancel.task.id, { actor: agentA }), 'forbidden', 'agent cancel open task')
  await expectCode(() => adapter.cancelTask(openToCancel.task.id, { actor: systemActor }), 'forbidden', 'system cancel open task')

  const badActors = [
    ['missing actor', { actor: {} }],
    ['unknown actor kind', { actor: { kind: 'robot', id: 'r1' } }],
    ['agent without id', { actor: { kind: 'agent', name: 'No Id' } }],
    ['agent with empty id', { actor: { kind: 'agent', id: '' } }],
    ['non-object actor', { actor: 'human-1' }],
  ]
  for (const [label, options] of badActors) {
    await expectCode(() => adapter.createTask({ title: 'Bad actor' }, options), 'invalid_input', 'createTask ' + label)
  }

  const life = await adapter.createTask({ title: 'Lifecycle actors' }, { actor: human })
  const lifeClaim = await adapter.claimTask(life.task.id, { actor: agentA, leaseMs })
  await adapter.heartbeatTask(life.task.id, {
    runId: lifeClaim.task.activeRunId,
    leaseToken: lifeClaim.leaseToken,
    leaseMs,
  })
  await adapter.completeTask(life.task.id, {
    runId: lifeClaim.task.activeRunId,
    leaseToken: lifeClaim.leaseToken,
    summary: 'done',
  })
  const lifeAccept = await adapter.acceptTask(life.task.id, { actor: human })
  const expectedActors = [
    ['task.created', human],
    ['task.claimed', agentA],
    ['run.heartbeat', agentA],
    ['run.completed', agentA],
    ['task.accepted', human],
  ]
  for (const [type, expected] of expectedActors) {
    const event = lifeAccept.events.find((item) => item.type === type)
    assert(event, 'lifecycle must emit ' + type)
    actorMatches(event.actor, expected, type + ' event actor')
  }
  for (const event of lifeAccept.events) {
    assert(EVENT_TYPE_SET.has(event.type), 'unexpected event type ' + formatValue(event.type))
  }
}

async function checkUpdateTask(ctx) {
  const { adapter, human, agentA, leaseMs } = ctx
  const systemActor = { kind: 'system', id: 'system-conformance' }
  const blockerA = await adapter.createTask({ title: 'Update blocker A' }, { actor: human })
  const blockerB = await adapter.createTask({ title: 'Update blocker B' }, { actor: human })
  const created = await adapter.createTask({ title: 'Update before', description: 'old', priority: 'low' }, { actor: human })

  const updated = await adapter.updateTask(created.task.id, {
    actor: human,
    title: '  Update after  ',
    description: 'new description',
    priority: 'urgent',
    workspace: { workspaceId: 'ws-update', cwd: '/tmp/update' },
    blockedBy: [blockerA.task.id],
  })
  assertCleanView(updated, 'updateTask full view')
  const updateEvent = assertMutation(created, updated, 'task.updated', 'updateTask full')
  actorMatches(updateEvent.actor, human, 'task.updated event actor')
  assertEqual(updated.task.title, 'Update after', 'updateTask trims title')
  assertEqual(updated.task.description, 'new description', 'updateTask description')
  assertEqual(updated.task.priority, 'urgent', 'updateTask priority')
  assertEqual(updated.task.workspace && updated.task.workspace.workspaceId, 'ws-update', 'updateTask workspace.workspaceId')
  assertEqual(updated.task.workspace && updated.task.workspace.cwd, '/tmp/update', 'updateTask workspace.cwd')
  assertEqual(updated.task.blockedBy.length, 1, 'updateTask blockedBy length')
  assertEqual(updated.task.blockedBy[0], blockerA.task.id, 'updateTask blockedBy entry')
  assert(updateEvent.data && updateEvent.data.changes && typeof updateEvent.data.changes === 'object', 'task.updated event must carry data.changes')
  assertEqual(updateEvent.data.changes.title, 'Update after', 'task.updated data.changes.title')

  const partial = await adapter.updateTask(created.task.id, { actor: human, priority: 'high' })
  assertCleanView(partial, 'updateTask partial view')
  assertMutation(updated, partial, 'task.updated', 'updateTask partial')
  assertEqual(partial.task.title, 'Update after', 'partial update keeps title')
  assertEqual(partial.task.description, 'new description', 'partial update keeps description')
  assertEqual(partial.task.priority, 'high', 'partial update changes priority')
  assertEqual(partial.task.blockedBy[0], blockerA.task.id, 'partial update keeps blockedBy')

  const cleared = await adapter.updateTask(created.task.id, { actor: human, workspace: null, blockedBy: [] })
  assertCleanView(cleared, 'updateTask clear view')
  assertMutation(partial, cleared, 'task.updated', 'updateTask clear')
  assertEqual(cleared.task.workspace, null, 'updateTask clears workspace')
  assertEqual(cleared.task.blockedBy.length, 0, 'updateTask clears blockedBy')

  const badInputs = [
    ['empty update', {}],
    ['unknown field', { status: 'done' }],
    ['empty title', { title: '' }],
    ['whitespace title', { title: '   ' }],
    ['long title', { title: 't'.repeat(201) }],
    ['non-string title', { title: 5 }],
    ['non-string description', { description: 5 }],
    ['long description', { description: 'd'.repeat(20001) }],
    ['invalid priority', { priority: 'critical' }],
    ['non-array blockedBy', { blockedBy: 'task_a' }],
    ['non-string blockedBy entry', { blockedBy: [5] }],
    ['duplicate blockedBy', { blockedBy: [blockerA.task.id, blockerA.task.id] }],
    ['unknown blockedBy', { blockedBy: ['task_conformance_missing_update_blocker'] }],
    ['self blockedBy', { blockedBy: [created.task.id] }],
    ['invalid workspace', { workspace: { cwd: 5 } }],
    ['unknown workspace field', { workspace: { other: 'x' } }],
  ]
  for (const [label, input] of badInputs) {
    await expectCode(() => adapter.updateTask(created.task.id, { actor: human, ...input }), 'invalid_input', 'updateTask ' + label)
  }
  const cycleA = await adapter.createTask({ title: 'Cycle A' }, { actor: human })
  const cycleB = await adapter.createTask({ title: 'Cycle B', blockedBy: [cycleA.task.id] }, { actor: human })
  await expectCode(
    () => adapter.updateTask(cycleA.task.id, { actor: human, blockedBy: [cycleB.task.id] }),
    'invalid_input',
    'updateTask cycle',
  )
  await expectCode(
    () => adapter.updateTask(cycleA.task.id, { title: 'No actor' }),
    'invalid_input',
    'updateTask missing actor',
  )
  await expectCode(
    () => adapter.updateTask(created.task.id, { actor: { kind: 'robot', id: 'r' }, title: 'Bad actor' }),
    'invalid_input',
    'updateTask malformed actor',
  )
  await expectCode(
    () => adapter.updateTask(created.task.id, { actor: agentA, title: 'Agent edit' }),
    'forbidden',
    'updateTask agent actor',
  )
  await expectCode(
    () => adapter.updateTask(created.task.id, { actor: systemActor, title: 'System edit' }),
    'forbidden',
    'updateTask system actor',
  )
  await expectCode(
    () => adapter.updateTask('task_conformance_missing_update_target', { actor: human, title: 'Missing' }),
    'task_not_found',
    'updateTask unknown task',
  )
  const afterFailures = await adapter.getTask(created.task.id)
  assertEqual(afterFailures.task.revision, cleared.task.revision, 'failed updateTask calls must not change revision')
  assertEqual(afterFailures.events.length, cleared.events.length, 'failed updateTask calls must not append events')
  assertEqual(afterFailures.task.title, 'Update after', 'failed updateTask calls must not change title')

  await expectCode(
    () => adapter.updateTask(created.task.id, { actor: human, title: 'Stale CAS', expectedRevision: cleared.task.revision + 5 }),
    'revision_conflict',
    'updateTask expectedRevision mismatch',
  )
  const afterConflict = await adapter.getTask(created.task.id)
  assertEqual(afterConflict.task.revision, cleared.task.revision, 'updateTask conflict must not change revision')
  assertEqual(afterConflict.task.title, 'Update after', 'updateTask conflict must not change title')
  const casUpdated = await adapter.updateTask(created.task.id, {
    actor: human,
    title: 'CAS applied',
    expectedRevision: cleared.task.revision,
  })
  assertCleanView(casUpdated, 'updateTask CAS view')
  assertMutation(cleared, casUpdated, 'task.updated', 'updateTask matching expectedRevision')
  assertEqual(casUpdated.task.title, 'CAS applied', 'updateTask CAS title')

  const active = await createAndClaim(ctx, 'Update in progress', { leaseMs })
  const activeUpdated = await adapter.updateTask(active.taskId, { actor: human, title: 'Updated while active' })
  assertCleanView(activeUpdated, 'updateTask in_progress view')
  assertMutation(active.claimView, activeUpdated, 'task.updated', 'updateTask in_progress')
  assertEqual(activeUpdated.task.status, 'in_progress', 'updateTask keeps in_progress status')
  assertEqual(activeUpdated.task.activeRunId, active.runId, 'updateTask keeps activeRunId')
  const completed = await adapter.completeTask(active.taskId, {
    runId: active.runId,
    leaseToken: active.token,
    summary: 'done',
  })
  const reviewUpdated = await adapter.updateTask(active.taskId, { actor: human, description: 'Updated in review' })
  assertCleanView(reviewUpdated, 'updateTask review view')
  assertMutation(completed, reviewUpdated, 'task.updated', 'updateTask review')
  assertEqual(reviewUpdated.task.status, 'review', 'updateTask keeps review status')
  const done = await adapter.acceptTask(active.taskId, { actor: human })
  await expectCode(
    () => adapter.updateTask(active.taskId, { actor: human, title: 'Terminal edit' }),
    'invalid_state',
    'updateTask done task',
  )
  const cancelled = await adapter.cancelTask(created.task.id, { actor: human })
  await expectCode(
    () => adapter.updateTask(created.task.id, { actor: human, title: 'Cancelled edit' }),
    'invalid_state',
    'updateTask cancelled task',
  )
  assertEqual(cancelled.task.status, 'cancelled', 'cancel for updateTask terminal check')
  assertEqual(done.task.status, 'done', 'accept for updateTask terminal check')
}

async function checkLazyExpiry(ctx) {
  const { adapter, agentA, leaseMs } = ctx
  const lazyLease = 25
  const spinUntil = (target, label) => {
    const started = Date.now()
    while (Date.now() <= target) {
      if (Date.now() - started > 5000) {
        fail(label + ': adapter clock did not advance past leaseExpiresAt within 5000ms')
      }
    }
  }
  const runExpiry = (claimView) => {
    const run = claimView.runs.find((item) => item.id === claimView.task.activeRunId)
    assert(run, 'claim view must expose its active run')
    return run.leaseExpiresAt
  }

  const a = await createAndClaim(ctx, 'Lazy getTask expiry', { leaseMs: lazyLease })
  spinUntil(runExpiry(a.claimView), 'lazy getTask')
  const got = await adapter.getTask(a.taskId)
  assertCleanView(got, 'lazy getTask view')
  assertEqual(got.task.status, 'open', 'getTask must expire due leases without sweep')
  assertEqual(got.task.activeRunId, null, 'lazy getTask activeRunId must be null')
  assertEqual(got.task.lastError, 'lease expired', 'lazy getTask lastError')
  const gotRun = got.runs.find((item) => item.id === a.runId)
  assertEqual(gotRun.status, 'expired', 'lazy getTask run.status')
  const gotExpiredEvent = got.events.find((item) => item.type === 'run.expired')
  assert(gotExpiredEvent, 'lazy getTask must emit run.expired')
  actorMatches(gotExpiredEvent.actor, { kind: 'system', id: 'lease-sweep' }, 'lazy getTask run.expired actor')
  assertRunRef(gotExpiredEvent, a.runId, 'lazy getTask run.expired event')

  const b = await createAndClaim(ctx, 'Lazy listTasks expiry', { leaseMs: lazyLease })
  spinUntil(runExpiry(b.claimView), 'lazy listTasks')
  const listed = await adapter.listTasks()
  const listedTask = listed.find((item) => item.id === b.taskId)
  assert(listedTask, 'listTasks must include task')
  assertEqual(listedTask.status, 'open', 'listTasks must expire due leases without sweep')
  assertEqual(listedTask.activeRunId, null, 'lazy listTasks activeRunId must be null')
  const listedOpen = await adapter.listTasks({ status: 'open' })
  assert(listedOpen.some((item) => item.id === b.taskId), 'listTasks({status:"open"}) must observe lazy expiry')

  const c = await createAndClaim(ctx, 'Lazy claim expiry', { leaseMs: lazyLease })
  spinUntil(runExpiry(c.claimView), 'lazy claim')
  const reclaimed = await adapter.claimTask(c.taskId, { actor: agentA, leaseMs })
  assertCleanView(reclaimed, 'lazy claim view', { allowTopLevelLeaseToken: true })
  assertEqual(reclaimed.task.status, 'in_progress', 'claim must expire the due lease and then claim')
  assertEqual(reclaimed.task.attempts, 2, 'lazy re-claim attempts')
  assert(reclaimed.task.activeRunId !== c.runId, 'lazy re-claim creates a new run')
  const oldRun = reclaimed.runs.find((item) => item.id === c.runId)
  assert(oldRun && oldRun.status === 'expired', 'lazy claim must record old run as expired')
  assert(reclaimed.events.some((item) => item.type === 'run.expired'), 'lazy claim must emit run.expired')
  await expectCode(
    () => adapter.completeTask(c.taskId, { runId: c.runId, leaseToken: c.token, summary: 'stale' }),
    'invalid_lease',
    'stale token after lazy claim expiry',
  )

  const d = await createAndClaim(ctx, 'Lazy complete expiry', { leaseMs: lazyLease })
  spinUntil(runExpiry(d.claimView), 'lazy complete')
  await expectCode(
    () => adapter.completeTask(d.taskId, { runId: d.runId, leaseToken: d.token, summary: 'late' }),
    'invalid_lease',
    'complete must observe lazy expiry',
  )
  const dView = await adapter.getTask(d.taskId)
  assertEqual(dView.task.status, 'open', 'complete lazy expiry returns task to open')
  assertEqual(dView.runs.find((item) => item.id === d.runId).status, 'expired', 'complete lazy expiry marks run expired')

  const e = await createAndClaim(ctx, 'Lazy heartbeat expiry', { leaseMs: lazyLease })
  spinUntil(runExpiry(e.claimView), 'lazy heartbeat')
  await expectCode(
    () => adapter.heartbeatTask(e.taskId, { runId: e.runId, leaseToken: e.token }),
    'invalid_lease',
    'heartbeat must observe lazy expiry',
  )
  const eView = await adapter.getTask(e.taskId)
  assertEqual(eView.task.status, 'open', 'heartbeat lazy expiry returns task to open')
  assertEqual(eView.runs.find((item) => item.id === e.runId).status, 'expired', 'heartbeat lazy expiry marks run expired')

  const f = await createAndClaim(ctx, 'Lazy block expiry', { leaseMs: lazyLease })
  const g = await createAndClaim(ctx, 'Lazy fail expiry', { leaseMs: lazyLease })
  spinUntil(Math.max(runExpiry(f.claimView), runExpiry(g.claimView)), 'lazy block/fail')
  await expectCode(
    () => adapter.blockTask(f.taskId, { runId: f.runId, leaseToken: f.token, reason: 'late' }),
    'invalid_lease',
    'block must observe lazy expiry',
  )
  await expectCode(
    () => adapter.failTask(g.taskId, { runId: g.runId, leaseToken: g.token, error: 'late' }),
    'invalid_lease',
    'fail must observe lazy expiry',
  )
  const fView = await adapter.getTask(f.taskId)
  const gView = await adapter.getTask(g.taskId)
  assertEqual(fView.task.status, 'open', 'block lazy expiry returns task to open')
  assertEqual(gView.task.status, 'open', 'fail lazy expiry returns task to open')
  assertEqual(fView.runs.find((item) => item.id === f.runId).status, 'expired', 'block lazy expiry marks run expired')
  assertEqual(gView.runs.find((item) => item.id === g.runId).status, 'expired', 'fail lazy expiry marks run expired')
}

const CHECKS = [
  { name: CONFORMANCE_TEST_NAMES[0], run: checkCreate },
  { name: CONFORMANCE_TEST_NAMES[1], run: checkClaim },
  { name: CONFORMANCE_TEST_NAMES[2], run: checkSecondClaim },
  { name: CONFORMANCE_TEST_NAMES[3], run: checkAssignee },
  { name: CONFORMANCE_TEST_NAMES[4], run: checkDependencies },
  { name: CONFORMANCE_TEST_NAMES[5], run: checkInvalidInput },
  { name: CONFORMANCE_TEST_NAMES[6], run: checkLeaseFencing },
  { name: CONFORMANCE_TEST_NAMES[7], run: checkHeartbeat },
  { name: CONFORMANCE_TEST_NAMES[8], run: checkComplete },
  { name: CONFORMANCE_TEST_NAMES[9], run: checkSweepExpiry },
  { name: CONFORMANCE_TEST_NAMES[10], run: checkAcceptReject },
  { name: CONFORMANCE_TEST_NAMES[11], run: checkBlockUnblockFailCancel },
  { name: CONFORMANCE_TEST_NAMES[12], run: checkRevisionCas },
  { name: CONFORMANCE_TEST_NAMES[13], run: checkActorRules },
  { name: CONFORMANCE_TEST_NAMES[14], run: checkLazyExpiry },
  { name: CONFORMANCE_TEST_NAMES[15], run: checkUpdateTask },
]

export async function runConformance(adapter, options) {
  const opts = options || {}
  const leaseMs = opts.leaseMs === undefined ? DEFAULT_LEASE_MS : opts.leaseMs
  if (typeof leaseMs !== 'number' || !Number.isFinite(leaseMs) || leaseMs <= 0) {
    throw new RangeError('options.leaseMs must be a positive finite number')
  }
  const actors = resolveActors(opts)
  const ctx = {
    adapter,
    actors,
    human: actors.human,
    agentA: actors.agentA,
    agentB: actors.agentB,
    leaseMs,
  }
  const missing = missingAdapterMethods(adapter)
  const tests = []
  for (const check of CHECKS) {
    try {
      if (missing.length > 0) {
        fail('adapter is missing required method(s): ' + missing.join(', '))
      }
      await check.run(ctx)
      tests.push({ name: check.name, ok: true })
    } catch (error) {
      const message = error && typeof error.message === 'string' ? error.message : String(error)
      tests.push({ name: check.name, ok: false, error: message })
    }
  }
  const passed = tests.filter((test) => test.ok).length
  const failed = tests.length - passed
  return { ok: failed === 0, passed, failed, tests }
}

export function formatResult(result, meta) {
  const info = meta || {}
  const lines = []
  lines.push('Work Board Protocol conformance (v0.1)')
  if (info.target) lines.push('Target: ' + info.target)
  if (info.leaseMs !== undefined) lines.push('Lease: ' + info.leaseMs + 'ms')
  lines.push('')
  result.tests.forEach((test, index) => {
    const number = String(index + 1).padStart(2, '0')
    lines.push((test.ok ? 'PASS' : 'FAIL') + '  ' + number + '  ' + test.name)
    if (!test.ok) {
      const detail = String(test.error || 'failed')
      for (const line of detail.split('\n')) lines.push('          ' + line)
    }
  })
  lines.push('')
  lines.push(
    'Result: ' + result.passed + ' passed, ' + result.failed + ' failed, ' +
    result.tests.length + ' total - ' + (result.ok ? 'PASS' : 'FAIL'),
  )
  return lines.join('\n')
}
