import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FileStore } from '../lib/store.js'
import { WorkBoardService, TASK_STATUSES } from '../lib/service.js'
import { WorkBoardError } from '../lib/errors.js'

const HUMAN = { kind: 'human', id: 'human-1', name: 'Human One' }
const AGENT_A = { kind: 'agent', id: 'agent-a', name: 'Agent A' }
const AGENT_B = { kind: 'agent', id: 'agent-b', name: 'Agent B' }

function createBoard(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-service-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const clock = { now: options.start ?? 1000000 }
  const now = options.now || (() => clock.now)
  const store = new FileStore({ dataDir: dir })
  const service = new WorkBoardService({ store, now, defaultLeaseMs: options.defaultLeaseMs })
  return { dir, store, service, clock, now }
}

function makeTask(service, input = {}, actor = HUMAN) {
  return service.createTask({ title: 'Task', ...input }, { actor }).task
}

function claim(service, taskId, actor = AGENT_A, options = {}) {
  return service.claimTask(taskId, { actor, ...options })
}

function expectCode(fn, code) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof WorkBoardError, 'expected WorkBoardError, got ' + error)
    assert.equal(error.code, code)
    return true
  })
}

function assertNoSecrets(value, label) {
  const text = JSON.stringify(value)
  assert.equal(text.includes('leaseToken'), false, label + ' must not expose leaseToken')
  assert.equal(text.includes('leaseMs'), false, label + ' must not expose leaseMs')
}

test('createTask builds the default task and task.created event', (t) => {
  const { service, clock } = createBoard(t)
  const view = service.createTask({ title: '  Implement X  ' }, { actor: HUMAN })
  const task = view.task
  assert.match(task.id, /^task_[a-z0-9]+$/)
  assert.equal(task.title, 'Implement X')
  assert.equal(task.description, '')
  assert.equal(task.status, 'open')
  assert.equal(task.priority, 'normal')
  assert.deepEqual(task.blockedBy, [])
  assert.deepEqual(task.assignee, { kind: 'unassigned' })
  assert.equal(task.workspace, null)
  assert.deepEqual(task.createdBy, HUMAN)
  assert.equal(task.createdAt, clock.now)
  assert.equal(task.updatedAt, clock.now)
  assert.equal(task.revision, 1)
  assert.equal(task.activeRunId, null)
  assert.equal(task.sessionId, null)
  assert.equal(task.attempts, 0)
  assert.equal(task.result, null)
  assert.equal(task.lastError, null)
  assert.deepEqual(view.runs, [])
  assert.equal(view.events.length, 1)
  const event = view.events[0]
  assert.equal(event.id, 'evt_1')
  assert.equal(event.seq, 1)
  assert.equal(event.type, 'task.created')
  assert.equal(event.taskId, task.id)
  assert.deepEqual(event.actor, HUMAN)
  assert.equal(event.at, clock.now)
  assert.equal(JSON.stringify(event).includes('lease'), false)
})

test('createTask accepts explicit ids and rich fields', (t) => {
  const { service, clock } = createBoard(t)
  const view = service.createTask({
    id: 'task_explicit-1:a.b',
    title: 'Explicit',
    description: 'Body',
    priority: 'urgent',
    assignee: { kind: 'agent', id: 'agent-a', name: 'Agent A' },
    workspace: { workspaceId: 'ws-1', cwd: '/repo' },
  }, { actor: AGENT_A })
  assert.equal(view.task.id, 'task_explicit-1:a.b')
  assert.equal(view.task.priority, 'urgent')
  assert.equal(view.task.description, 'Body')
  assert.deepEqual(view.task.assignee, { kind: 'agent', id: 'agent-a', name: 'Agent A' })
  assert.deepEqual(view.task.workspace, { workspaceId: 'ws-1', cwd: '/repo' })
  assert.deepEqual(view.task.createdBy, AGENT_A)
  expectCode(() => service.createTask({ id: 'task_explicit-1:a.b', title: 'Dup' }, { actor: HUMAN }), 'invalid_input')
  for (const badId of ['', ' task', '-task', '.task', 'task with space', 'a'.repeat(129), 42, null]) {
    expectCode(() => service.createTask({ id: badId, title: 'Bad id' }, { actor: HUMAN }), 'invalid_input')
  }
  const longId = 'a'.repeat(128)
  assert.equal(service.createTask({ id: longId, title: 'Long id' }, { actor: HUMAN }).task.id, longId)
  assert.equal(clock.now, 1000000)
})

test('createTask validates titles, descriptions, priorities, assignees, workspaces and unknown keys', (t) => {
  const { service } = createBoard(t)
  for (const bad of [undefined, null, 1, '', '   ', 'x'.repeat(201)]) {
    expectCode(() => service.createTask({ title: bad }, { actor: HUMAN }), 'invalid_input')
  }
  assert.equal(service.createTask({ title: 'x'.repeat(200) }, { actor: HUMAN }).task.title.length, 200)
  for (const bad of [null, 1, 'x'.repeat(20001)]) {
    expectCode(() => service.createTask({ title: 'T', description: bad }, { actor: HUMAN }), 'invalid_input')
  }
  assert.equal(service.createTask({ title: 'T', description: 'x'.repeat(20000) }, { actor: HUMAN }).task.description.length, 20000)
  for (const bad of ['critical', null, 1]) {
    expectCode(() => service.createTask({ title: 'T', priority: bad }, { actor: HUMAN }), 'invalid_input')
  }
  for (const bad of [null, 'x', [1], ['x', 'x'], [undefined]]) {
    expectCode(() => service.createTask({ title: 'T', blockedBy: bad }, { actor: HUMAN }), 'invalid_input')
  }
  for (const bad of [null, [], 'a', { kind: 'bogus' }, { kind: 'agent' }, { kind: 'agent', id: '' }, { kind: 'unassigned', id: 'x' }, { kind: 'agent', id: 'a', extra: 1 }]) {
    expectCode(() => service.createTask({ title: 'T', assignee: bad }, { actor: HUMAN }), 'invalid_input')
  }
  for (const bad of [[], 'a', 3, { workspaceId: 1 }, { cwd: 2 }, { extra: 'x' }]) {
    expectCode(() => service.createTask({ title: 'T', workspace: bad }, { actor: HUMAN }), 'invalid_input')
  }
  for (const bad of [null, 'a', 3, { title: 'T', extra: true }, { title: 'T', private: 1 }]) {
    expectCode(() => service.createTask(bad, { actor: HUMAN }), 'invalid_input')
  }
  const input = { title: 'Untouched', blockedBy: [], workspace: { cwd: '/x' } }
  const snapshot = JSON.stringify(input)
  service.createTask(input, { actor: HUMAN })
  assert.equal(JSON.stringify(input), snapshot)
})

test('createTask validates actors including agent/system rules', (t) => {
  const { service } = createBoard(t)
  expectCode(() => service.createTask({ title: 'T' }), 'invalid_input')
  expectCode(() => service.createTask({ title: 'T' }, { actor: null }), 'invalid_input')
  expectCode(() => service.createTask({ title: 'T' }, { actor: { kind: 'bogus', id: 'x' } }), 'invalid_input')
  expectCode(() => service.createTask({ title: 'T' }, { actor: { kind: 'agent' } }), 'invalid_input')
  expectCode(() => service.createTask({ title: 'T' }, { actor: { kind: 'human', id: '' } }), 'invalid_input')
  expectCode(() => service.createTask({ title: 'T' }, { actor: { kind: 'human', extra: 1 } }), 'invalid_input')
  const agentView = service.createTask({ title: 'By agent' }, { actor: { kind: 'agent', id: 'agent-x' } })
  assert.deepEqual(agentView.task.createdBy, { kind: 'agent', id: 'agent-x' })
  const systemView = service.createTask({ title: 'By system' }, { actor: { kind: 'system', id: 'clock' } })
  assert.equal(systemView.task.createdBy.kind, 'system')
})

test('dependencies gate claims until blockers are done or cancelled, and reject bad blockers', (t) => {
  const { service } = createBoard(t)
  const blocker = makeTask(service, { title: 'Blocker' })
  const dependent = makeTask(service, { title: 'Dependent', blockedBy: [blocker.id] })
  expectCode(() => claim(service, dependent.id), 'task_not_ready')
  const blockedClaim = claim(service, blocker.id)
  const completed = service.completeTask(blocker.id, { runId: blockedClaim.task.activeRunId, leaseToken: blockedClaim.leaseToken, summary: 'done' })
  assert.equal(completed.task.status, 'review')
  expectCode(() => claim(service, dependent.id), 'task_not_ready')
  service.acceptTask(blocker.id, { actor: HUMAN })
  const dependentClaim = claim(service, dependent.id)
  assert.equal(dependentClaim.task.status, 'in_progress')
  const blocker2 = makeTask(service, { title: 'Cancelled blocker' })
  const dependent2 = makeTask(service, { title: 'Dependent 2', blockedBy: [blocker2.id] })
  service.cancelTask(blocker2.id, { actor: HUMAN })
  assert.equal(claim(service, dependent2.id).task.status, 'in_progress')
  expectCode(() => service.createTask({ title: 'Unknown dep', blockedBy: ['task_missing'] }, { actor: HUMAN }), 'invalid_input')
  expectCode(() => service.createTask({ title: 'Dup dep', blockedBy: [blocker.id, blocker.id] }, { actor: HUMAN }), 'invalid_input')
  expectCode(() => service.createTask({ id: 'task_self', title: 'Self dep', blockedBy: ['task_self'] }, { actor: HUMAN }), 'invalid_input')
})

test('claimTask claims an open task, fences the run and hides lease secrets', (t) => {
  const { service, clock } = createBoard(t)
  const task = makeTask(service)
  const claimed = claim(service, task.id, AGENT_A, { leaseMs: 5000 })
  assert.equal(claimed.task.status, 'in_progress')
  assert.equal(claimed.task.attempts, 1)
  assert.equal(claimed.task.revision, 2)
  assert.equal(claimed.task.sessionId, 'agent-a')
  assert.equal(claimed.task.result, null)
  assert.equal(claimed.task.lastError, null)
  assert.equal(claimed.task.updatedAt, clock.now)
  assert.equal(typeof claimed.leaseToken, 'string')
  assert.ok(claimed.leaseToken.length >= 32)
  assert.match(claimed.leaseToken, /^[0-9a-f]+$/)
  assert.equal(claimed.leaseToken, claimed.leaseToken.toLowerCase())
  assert.equal(claimed.runs.length, 1)
  const run = claimed.runs[0]
  assert.equal(run.id, claimed.task.activeRunId)
  assert.equal(run.taskId, task.id)
  assert.equal(run.status, 'running')
  assert.deepEqual(run.actor, AGENT_A)
  assert.equal(run.sessionId, 'agent-a')
  assert.equal(run.startedAt, clock.now)
  assert.equal(run.heartbeatAt, clock.now)
  assert.equal(run.leaseExpiresAt, clock.now + 5000)
  assert.equal('leaseToken' in run, false)
  assert.equal('leaseMs' in run, false)
  assert.deepEqual(claimed.events.map((event) => event.type), ['task.created', 'task.claimed'])
  const claimedEvent = claimed.events[1]
  assert.equal(claimedEvent.runId, run.id)
  assert.equal(claimedEvent.data.runId, run.id)
  assert.deepEqual(claimedEvent.actor, AGENT_A)
  assert.equal(claimedEvent.seq, 2)
  const got = service.getTask(task.id)
  assert.equal(got.task.status, 'in_progress')
  assertNoSecrets(got, 'getTask view')
  assertNoSecrets(service.listTasks(), 'listTasks')
  assertNoSecrets({ ...claimed, leaseToken: undefined }, 'claim view without token')
  assert.equal(JSON.stringify(claimed).includes('leaseMs'), false)
})

test('claimTask rejects invalid actors, states, assignees and revisions', (t) => {
  const { service } = createBoard(t)
  const task = makeTask(service)
  expectCode(() => service.claimTask(task.id, { actor: HUMAN }), 'forbidden')
  expectCode(() => service.claimTask(task.id, { actor: { kind: 'system', id: 'lease-sweep' } }), 'forbidden')
  expectCode(() => service.claimTask(task.id, {}), 'invalid_input')
  expectCode(() => service.claimTask('task_unknown', { actor: AGENT_A }), 'task_not_found')
  expectCode(() => service.claimTask(null, { actor: AGENT_A }), 'invalid_input')
  expectCode(() => service.claimTask(task.id, { actor: AGENT_A, leaseMs: 0 }), 'invalid_input')
  expectCode(() => service.claimTask(task.id, { actor: AGENT_A, leaseMs: -5 }), 'invalid_input')
  expectCode(() => service.claimTask(task.id, { actor: AGENT_A, leaseMs: 1.5 }), 'invalid_input')
  expectCode(() => service.claimTask(task.id, { actor: AGENT_A, leaseMs: null }), 'invalid_input')
  expectCode(() => service.claimTask(task.id, { actor: AGENT_A, leaseMs: '100' }), 'invalid_input')
  expectCode(() => service.claimTask(task.id, { actor: AGENT_A, expectedRevision: 99 }), 'revision_conflict')
  assert.equal(service.getTask(task.id).task.status, 'open')
  assert.equal(service.getTask(task.id).task.revision, 1)
  const first = claim(service, task.id, AGENT_A, { expectedRevision: 1 })
  assert.equal(first.task.status, 'in_progress')
  expectCode(() => claim(service, task.id, AGENT_A), 'not_claimable')
  expectCode(() => claim(service, task.id, AGENT_B), 'not_claimable')
  const reviewTask = makeTask(service)
  const reviewClaim = claim(service, reviewTask.id)
  service.completeTask(reviewTask.id, { runId: reviewClaim.task.activeRunId, leaseToken: reviewClaim.leaseToken, summary: 'done' })
  expectCode(() => claim(service, reviewTask.id), 'not_claimable')
  const doneTask = makeTask(service)
  const doneClaim = claim(service, doneTask.id)
  service.completeTask(doneTask.id, { runId: doneClaim.task.activeRunId, leaseToken: doneClaim.leaseToken, summary: 'done' })
  service.acceptTask(doneTask.id, { actor: HUMAN })
  expectCode(() => claim(service, doneTask.id), 'not_claimable')
  const cancelledTask = makeTask(service)
  service.cancelTask(cancelledTask.id, { actor: HUMAN })
  expectCode(() => claim(service, cancelledTask.id), 'not_claimable')
})

test('assignee rules allow matching ids or names and block human assignments', (t) => {
  const { service } = createBoard(t)
  const byId = makeTask(service, { assignee: { kind: 'agent', id: 'agent-a' } })
  expectCode(() => claim(service, byId.id, AGENT_B), 'not_claimable')
  assert.equal(claim(service, byId.id, AGENT_A).task.status, 'in_progress')
  const byName = makeTask(service, { assignee: { kind: 'session', name: 'Agent B' } })
  expectCode(() => claim(service, byName.id, AGENT_A), 'not_claimable')
  assert.equal(claim(service, byName.id, AGENT_B).task.status, 'in_progress')
  const forHuman = makeTask(service, { assignee: { kind: 'human', id: 'human-1' } })
  expectCode(() => claim(service, forHuman.id, AGENT_A), 'not_claimable')
  const unnamed = makeTask(service, { assignee: { kind: 'agent', name: 'Agent A' } })
  assert.equal(claim(service, unnamed.id, AGENT_A).task.status, 'in_progress')
  const actorNoName = { kind: 'agent', id: 'agent-a' }
  const byIdNoName = makeTask(service, { assignee: { kind: 'agent', id: 'agent-a' } })
  assert.equal(claim(service, byIdNoName.id, actorNoName).task.status, 'in_progress')
})

test('assignTask allows human or system, validates state and assignee, and honors CAS', (t) => {
  const { service, clock } = createBoard(t)
  const task = makeTask(service)
  expectCode(() => service.assignTask(task.id, { actor: AGENT_A, assignee: { kind: 'agent', id: 'agent-a' } }), 'forbidden')
  expectCode(() => service.assignTask(task.id, { actor: { kind: 'agent', id: 'agent-a' }, assignee: { kind: 'agent', id: 'agent-a' } }), 'forbidden')
  expectCode(() => service.assignTask(task.id, { actor: HUMAN }), 'invalid_input')
  expectCode(() => service.assignTask(task.id, { actor: HUMAN, assignee: { kind: 'agent' } }), 'invalid_input')
  expectCode(() => service.assignTask(task.id, { actor: HUMAN, assignee: { kind: 'agent', id: 'a' }, expectedRevision: 2 }), 'revision_conflict')
  assert.equal(service.getTask(task.id).task.assignee.kind, 'unassigned')
  assert.equal(service.getTask(task.id).task.revision, 1)
  const systemAssigned = service.assignTask(task.id, { actor: { kind: 'system', id: 'agent-review' }, assignee: { kind: 'human', id: 'local-owner', name: 'Owner' } })
  assert.equal(systemAssigned.task.assignee.kind, 'human')
  service.assignTask(task.id, { actor: HUMAN, assignee: { kind: 'unassigned' } })
  const assigned = service.assignTask(task.id, { actor: HUMAN, assignee: { kind: 'agent', id: 'agent-a' }, expectedRevision: 3 })
  assert.deepEqual(assigned.task.assignee, { kind: 'agent', id: 'agent-a' })
  assert.equal(assigned.task.revision, 4)
  assert.equal(assigned.task.updatedAt, clock.now)
  const lastEvent = assigned.events.at(-1)
  assert.equal(lastEvent.type, 'task.assigned')
  assert.deepEqual(lastEvent.data.assignee, { kind: 'agent', id: 'agent-a' })
  const inProgress = makeTask(service)
  claim(service, inProgress.id)
  expectCode(() => service.assignTask(inProgress.id, { actor: HUMAN, assignee: { kind: 'unassigned' } }), 'invalid_state')
  const blockedTask = makeTask(service)
  const blockedClaim = claim(service, blockedTask.id)
  service.blockTask(blockedTask.id, { runId: blockedClaim.task.activeRunId, leaseToken: blockedClaim.leaseToken, reason: 'need input' })
  const reassigned = service.assignTask(blockedTask.id, { actor: HUMAN, assignee: { kind: 'session', id: 'sess-9' } })
  assert.equal(reassigned.task.status, 'blocked')
  assert.deepEqual(reassigned.task.assignee, { kind: 'session', id: 'sess-9' })
  const cancelled = makeTask(service)
  service.cancelTask(cancelled.id, { actor: HUMAN })
  expectCode(() => service.assignTask(cancelled.id, { actor: HUMAN, assignee: { kind: 'unassigned' } }), 'invalid_state')
})

test('updateTask updates content and dependencies, validates inputs and honors CAS', (t) => {
  const { service, clock } = createBoard(t)
  const blockerA = makeTask(service, { title: 'Blocker A' })
  const blockerB = makeTask(service, { title: 'Blocker B' })
  const task = makeTask(service, { title: 'Before', description: 'old', priority: 'low' })

  const updated = service.updateTask(task.id, {
    actor: HUMAN,
    title: '  After  ',
    description: 'new description',
    priority: 'urgent',
    workspace: { workspaceId: 'ws-update', cwd: '/tmp/update' },
    blockedBy: [blockerA.id],
  })
  assert.equal(updated.task.title, 'After')
  assert.equal(updated.task.description, 'new description')
  assert.equal(updated.task.priority, 'urgent')
  assert.deepEqual(updated.task.workspace, { workspaceId: 'ws-update', cwd: '/tmp/update' })
  assert.deepEqual(updated.task.blockedBy, [blockerA.id])
  assert.equal(updated.task.revision, task.revision + 1)
  assert.equal(updated.task.updatedAt, clock.now)
  const event = updated.events[updated.events.length - 1]
  assert.equal(event.type, 'task.updated')
  assert.deepEqual(event.actor, HUMAN)
  assert.equal(event.data.changes.title, 'After')
  assert.equal(event.data.changes.priority, 'urgent')

  const partial = service.updateTask(task.id, { actor: HUMAN, priority: 'high' })
  assert.equal(partial.task.title, 'After')
  assert.equal(partial.task.description, 'new description')
  assert.equal(partial.task.priority, 'high')
  assert.deepEqual(partial.task.blockedBy, [blockerA.id])
  assert.equal(partial.task.revision, updated.task.revision + 1)

  const cleared = service.updateTask(task.id, { actor: HUMAN, workspace: null, blockedBy: [] })
  assert.equal(cleared.task.workspace, null)
  assert.deepEqual(cleared.task.blockedBy, [])

  for (const bad of [
    {},
    { status: 'done' },
    { title: '' },
    { title: '   ' },
    { title: 't'.repeat(201) },
    { title: 5 },
    { description: 5 },
    { description: 'd'.repeat(20001) },
    { priority: 'critical' },
    { blockedBy: 'task_a' },
    { blockedBy: [5] },
    { blockedBy: [blockerA.id, blockerA.id] },
    { blockedBy: ['task_missing_update_blocker'] },
    { blockedBy: [task.id] },
    { workspace: { cwd: 5 } },
    { workspace: { other: 'x' } },
  ]) {
    expectCode(() => service.updateTask(task.id, { actor: HUMAN, ...bad }), 'invalid_input')
  }
  const cycleA = makeTask(service, { title: 'Cycle A' })
  const cycleB = makeTask(service, { title: 'Cycle B', blockedBy: [cycleA.id] })
  expectCode(() => service.updateTask(cycleA.id, { actor: HUMAN, blockedBy: [cycleB.id] }), 'invalid_input')
  expectCode(() => service.updateTask(task.id, { title: 'No actor' }), 'invalid_input')
  expectCode(() => service.updateTask(task.id, { actor: { kind: 'robot', id: 'r' }, title: 'Bad' }), 'invalid_input')
  expectCode(() => service.updateTask(task.id, { actor: AGENT_A, title: 'Agent' }), 'forbidden')
  expectCode(() => service.updateTask(task.id, { actor: { kind: 'system', id: 's' }, title: 'System' }), 'forbidden')
  expectCode(() => service.updateTask('task_missing_update', { actor: HUMAN, title: 'Missing' }), 'task_not_found')

  const afterFailures = service.getTask(task.id)
  assert.equal(afterFailures.task.revision, cleared.task.revision)
  assert.equal(afterFailures.events.length, cleared.events.length)
  assert.equal(afterFailures.task.title, 'After')

  expectCode(() => service.updateTask(task.id, { actor: HUMAN, title: 'Stale', expectedRevision: cleared.task.revision + 5 }), 'revision_conflict')
  const afterConflict = service.getTask(task.id)
  assert.equal(afterConflict.task.revision, cleared.task.revision)
  assert.equal(afterConflict.task.title, 'After')
  const casUpdated = service.updateTask(task.id, { actor: HUMAN, title: 'CAS applied', expectedRevision: cleared.task.revision })
  assert.equal(casUpdated.task.title, 'CAS applied')
  assert.equal(casUpdated.task.revision, cleared.task.revision + 1)

  const active = makeTask(service, { title: 'Active update' })
  const claimView = claim(service, active.id)
  const activeUpdated = service.updateTask(active.id, { actor: HUMAN, title: 'Updated while active' })
  assert.equal(activeUpdated.task.status, 'in_progress')
  assert.equal(activeUpdated.task.activeRunId, claimView.task.activeRunId)
  assert.equal(activeUpdated.task.title, 'Updated while active')
  service.completeTask(active.id, { runId: claimView.task.activeRunId, leaseToken: claimView.leaseToken, summary: 'done' })
  const reviewUpdated = service.updateTask(active.id, { actor: HUMAN, description: 'Updated in review' })
  assert.equal(reviewUpdated.task.status, 'review')
  service.acceptTask(active.id, { actor: HUMAN })
  expectCode(() => service.updateTask(active.id, { actor: HUMAN, title: 'Done edit' }), 'invalid_state')

  const cancelled = makeTask(service, { title: 'Cancelled update' })
  service.cancelTask(cancelled.id, { actor: HUMAN })
  expectCode(() => service.updateTask(cancelled.id, { actor: HUMAN, title: 'Cancelled edit' }), 'invalid_state')
})

test('heartbeatTask extends the lease, rotates leaseMs and rejects wrong leases', (t) => {
  const { service, clock } = createBoard(t)
  const task = makeTask(service)
  expectCode(() => service.heartbeatTask(task.id, { runId: 'run_x', leaseToken: 'token' }), 'invalid_lease')
  const claimed = claim(service, task.id, AGENT_A, { leaseMs: 1000 })
  const runId = claimed.task.activeRunId
  const token = claimed.leaseToken
  const revisionBefore = claimed.task.revision
  clock.now += 400
  const beat = service.heartbeatTask(task.id, { runId, leaseToken: token, leaseMs: 5000 })
  assert.equal(beat.task.revision, revisionBefore + 1)
  assert.equal(beat.task.updatedAt, clock.now)
  const run = beat.runs[0]
  assert.equal(run.leaseExpiresAt, clock.now + 5000)
  assert.equal(run.heartbeatAt, clock.now)
  assert.equal(beat.events.at(-1).type, 'run.heartbeat')
  assert.equal(beat.events.at(-1).runId, runId)
  assert.equal(beat.events.at(-1).data.runId, runId)
  clock.now += 100
  const beatDefault = service.heartbeatTask(task.id, { runId, leaseToken: token })
  assert.equal(beatDefault.runs[0].leaseExpiresAt, clock.now + 5000, 'latest leaseMs is reused when omitted')
  clock.now += 4900
  assert.equal(service.getTask(task.id).task.status, 'in_progress', 'extended lease keeps the task running')
  expectCode(() => service.heartbeatTask(task.id, { runId, leaseToken: 'wrong' }), 'invalid_lease')
  expectCode(() => service.heartbeatTask(task.id, { runId: 'run_wrong', leaseToken: token }), 'invalid_lease')
  expectCode(() => service.heartbeatTask(task.id, { runId, leaseToken: token, leaseMs: 0 }), 'invalid_input')
  expectCode(() => service.heartbeatTask(task.id, { leaseToken: token }), 'invalid_lease')
  expectCode(() => service.heartbeatTask(task.id, { runId }), 'invalid_lease')
  const openTask = makeTask(service)
  expectCode(() => service.heartbeatTask(openTask.id, { runId, leaseToken: token }), 'invalid_lease')
  assertNoSecrets(beat, 'heartbeat view')
})

test('completeTask moves the task to review with summary, evidence and artifacts', (t) => {
  const { service, clock } = createBoard(t)
  const task = makeTask(service)
  const claimed = claim(service, task.id)
  const runId = claimed.task.activeRunId
  const token = claimed.leaseToken
  clock.now += 50
  const done = service.completeTask(task.id, {
    runId,
    leaseToken: token,
    summary: '  Implemented feature  ',
    evidence: ['  test output  ', 'file:line'],
    artifacts: [{ path: '  /tmp/out.txt  ', label: 'Output' }, { path: 'docs/notes.md' }],
  })
  assert.equal(done.task.status, 'review')
  assert.equal(done.task.activeRunId, null)
  assert.equal(done.task.revision, 3)
  assert.equal(done.task.updatedAt, clock.now)
  assert.deepEqual(done.task.result, {
    summary: 'Implemented feature',
    evidence: ['test output', 'file:line'],
    artifacts: [{ path: '/tmp/out.txt', label: 'Output' }, { path: 'docs/notes.md' }],
    completedAt: clock.now,
  })
  const run = done.runs[0]
  assert.equal(run.status, 'completed')
  assert.equal(run.endedAt, clock.now)
  assert.equal(run.summary, 'Implemented feature')
  assert.deepEqual(run.evidence, ['test output', 'file:line'])
  assert.deepEqual(run.artifacts, [{ path: '/tmp/out.txt', label: 'Output' }, { path: 'docs/notes.md' }])
  const completedEvent = done.events.at(-1)
  assert.equal(completedEvent.type, 'run.completed')
  assert.equal(completedEvent.runId, runId)
  assert.equal(completedEvent.data.summary, 'Implemented feature')
  assertNoSecrets(done, 'complete view')
  const minimal = makeTask(service)
  const minimalClaim = claim(service, minimal.id)
  const minimalDone = service.completeTask(minimal.id, { runId: minimalClaim.task.activeRunId, leaseToken: minimalClaim.leaseToken, summary: 'ok' })
  assert.deepEqual(minimalDone.task.result.evidence, [])
  assert.deepEqual(minimalDone.task.result.artifacts, [])
})

test('completeTask validates lease, summary, evidence and artifacts', (t) => {
  const { service } = createBoard(t)
  const task = makeTask(service)
  const claimed = claim(service, task.id)
  const runId = claimed.task.activeRunId
  const token = claimed.leaseToken
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: 'wrong', summary: 'x' }), 'invalid_lease')
  expectCode(() => service.completeTask(task.id, { runId: 'run_wrong', leaseToken: token, summary: 'x' }), 'invalid_lease')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: '   ' }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x'.repeat(20001) }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', evidence: 'nope' }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', evidence: [1] }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', evidence: ['   '] }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', evidence: ['y'.repeat(4001)] }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', artifacts: 'nope' }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', artifacts: [{ path: '   ' }] }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', artifacts: [{ path: 'a', label: 3 }] }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', artifacts: [{ path: 'a', extra: 1 }] }), 'invalid_input')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'x', artifacts: Array.from({ length: 101 }, (_, i) => ({ path: 'p' + i })) }), 'invalid_input')
  assert.equal(service.getTask(task.id).task.status, 'in_progress', 'failed complete attempts leave the lease intact')
  const openTask = makeTask(service)
  expectCode(() => service.completeTask(openTask.id, { runId, leaseToken: token, summary: 'x' }), 'invalid_lease')
})

test('blockTask and failTask end the run and update task state and lastError', (t) => {
  const { service, clock } = createBoard(t)
  const blockTarget = makeTask(service)
  const blockClaim = claim(service, blockTarget.id)
  const blockRunId = blockClaim.task.activeRunId
  const blockToken = blockClaim.leaseToken
  expectCode(() => service.blockTask(blockTarget.id, { runId: blockRunId, leaseToken: 'bad', reason: 'x' }), 'invalid_lease')
  expectCode(() => service.blockTask(blockTarget.id, { runId: blockRunId, leaseToken: blockToken, reason: '   ' }), 'invalid_input')
  expectCode(() => service.blockTask(blockTarget.id, { runId: blockRunId, leaseToken: blockToken, reason: 'x'.repeat(4001) }), 'invalid_input')
  clock.now += 10
  const blocked = service.blockTask(blockTarget.id, { runId: blockRunId, leaseToken: blockToken, reason: '  need a decision  ' })
  assert.equal(blocked.task.status, 'blocked')
  assert.equal(blocked.task.activeRunId, null)
  assert.equal(blocked.task.lastError, 'need a decision')
  assert.equal(blocked.task.revision, 3)
  assert.equal(blocked.task.updatedAt, clock.now)
  const blockRun = blocked.runs[0]
  assert.equal(blockRun.status, 'blocked')
  assert.equal(blockRun.endedAt, clock.now)
  assert.equal(blockRun.reason, 'need a decision')
  const blockEvent = blocked.events.at(-1)
  assert.equal(blockEvent.type, 'run.blocked')
  assert.equal(blockEvent.runId, blockRunId)
  assert.equal(blockEvent.data.reason, 'need a decision')
  expectCode(() => service.heartbeatTask(blockTarget.id, { runId: blockRunId, leaseToken: blockToken }), 'invalid_lease')
  const failTarget = makeTask(service)
  const failClaim = claim(service, failTarget.id)
  expectCode(() => service.failTask(failTarget.id, { runId: failClaim.task.activeRunId, leaseToken: 'bad', error: 'x' }), 'invalid_lease')
  expectCode(() => service.failTask(failTarget.id, { runId: failClaim.task.activeRunId, leaseToken: failClaim.leaseToken, error: '' }), 'invalid_input')
  expectCode(() => service.failTask(failTarget.id, { runId: failClaim.task.activeRunId, leaseToken: failClaim.leaseToken, error: 'x'.repeat(4001) }), 'invalid_input')
  const failed = service.failTask(failTarget.id, { runId: failClaim.task.activeRunId, leaseToken: failClaim.leaseToken, error: '  tool crashed  ' })
  assert.equal(failed.task.status, 'open')
  assert.equal(failed.task.activeRunId, null)
  assert.equal(failed.task.lastError, 'tool crashed')
  assert.equal(failed.task.sessionId, 'agent-a')
  assert.equal(failed.runs[0].status, 'failed')
  assert.equal(failed.runs[0].error, 'tool crashed')
  const failEvent = failed.events.at(-1)
  assert.equal(failEvent.type, 'run.failed')
  assert.equal(failEvent.data.error, 'tool crashed')
  assert.equal(failEvent.data.runId, failClaim.task.activeRunId)
  const retry = claim(service, failTarget.id, AGENT_B)
  assert.equal(retry.task.status, 'in_progress')
  assert.equal(retry.task.attempts, 2)
  assert.equal(retry.task.lastError, null)
  assert.equal(retry.runs.length, 2)
})

test('acceptTask is human-only and rejectTask allows human or system review transitions with CAS', (t) => {
  const { service, clock } = createBoard(t)
  const task = makeTask(service)
  const claimed = claim(service, task.id)
  expectCode(() => service.acceptTask(task.id, { actor: HUMAN }), 'task_not_in_review')
  const completed = service.completeTask(task.id, { runId: claimed.task.activeRunId, leaseToken: claimed.leaseToken, summary: 'done', evidence: ['e'] })
  expectCode(() => service.acceptTask(task.id, { actor: AGENT_A }), 'forbidden')
  expectCode(() => service.acceptTask(task.id, { actor: { kind: 'system', id: 's' } }), 'forbidden')
  expectCode(() => service.acceptTask(task.id, { actor: HUMAN, expectedRevision: 1 }), 'revision_conflict')
  assert.equal(service.getTask(task.id).task.status, 'review')
  clock.now += 100
  const accepted = service.acceptTask(task.id, { actor: HUMAN, expectedRevision: completed.task.revision })
  assert.equal(accepted.task.status, 'done')
  assert.equal(accepted.task.result.acceptedAt, clock.now)
  assert.deepEqual(accepted.task.result.acceptedBy, HUMAN)
  assert.equal(accepted.task.result.summary, 'done')
  assert.equal(accepted.task.revision, completed.task.revision + 1)
  assert.equal(accepted.events.at(-1).type, 'task.accepted')
  assert.deepEqual(accepted.events.at(-1).actor, HUMAN)
  expectCode(() => service.acceptTask(task.id, { actor: HUMAN }), 'task_not_in_review')
  expectCode(() => service.rejectTask(task.id, { actor: HUMAN }), 'task_not_in_review')
  expectCode(() => service.cancelTask(task.id, { actor: HUMAN }), 'invalid_state')
  const rejectTarget = makeTask(service)
  const rejectClaim = claim(service, rejectTarget.id)
  service.completeTask(rejectTarget.id, { runId: rejectClaim.task.activeRunId, leaseToken: rejectClaim.leaseToken, summary: 'first try' })
  expectCode(() => service.rejectTask(rejectTarget.id, { actor: AGENT_A }), 'forbidden')
  const systemRejected = service.rejectTask(rejectTarget.id, { actor: { kind: 'system', id: 'agent-review', name: 'Reviewer' }, reason: 'review failed' })
  assert.equal(systemRejected.task.status, 'open')
  assert.deepEqual(systemRejected.events.at(-1).actor, { kind: 'system', id: 'agent-review', name: 'Reviewer' })
  const reclaimAfterSystem = claim(service, rejectTarget.id)
  service.completeTask(rejectTarget.id, { runId: reclaimAfterSystem.task.activeRunId, leaseToken: reclaimAfterSystem.leaseToken, summary: 'after system reject' })
  expectCode(() => service.rejectTask(rejectTarget.id, { actor: HUMAN, reason: '' }), 'invalid_input')
  expectCode(() => service.rejectTask(rejectTarget.id, { actor: HUMAN, reason: 'x'.repeat(4001) }), 'invalid_input')
  expectCode(() => service.rejectTask(rejectTarget.id, { actor: HUMAN, expectedRevision: 1 }), 'revision_conflict')
  const rejected = service.rejectTask(rejectTarget.id, { actor: HUMAN, reason: '  fix the edge case  ' })
  assert.equal(rejected.task.status, 'open')
  assert.equal(rejected.task.result.summary, 'after system reject')
  assert.equal(rejected.task.result.rejectionReason, 'fix the edge case')
  const rejectEvent = rejected.events.at(-1)
  assert.equal(rejectEvent.type, 'task.rejected')
  assert.equal(rejectEvent.data.reason, 'fix the edge case')
  const secondClaim = claim(service, rejectTarget.id, AGENT_B)
  assert.equal(secondClaim.task.result, null)
  service.completeTask(rejectTarget.id, { runId: secondClaim.task.activeRunId, leaseToken: secondClaim.leaseToken, summary: 'second try' })
  const defaultReject = service.rejectTask(rejectTarget.id, { actor: HUMAN })
  assert.equal(defaultReject.task.result.rejectionReason, 'changes requested')
  assert.equal(defaultReject.events.at(-1).data.reason, 'changes requested')
})

test('unblockTask, cancelTask and commentTask enforce roles, states and validation', (t) => {
  const { service, clock } = createBoard(t)
  const task = makeTask(service)
  expectCode(() => service.unblockTask(task.id, { actor: HUMAN }), 'task_not_blocked')
  const claimed = claim(service, task.id)
  service.blockTask(task.id, { runId: claimed.task.activeRunId, leaseToken: claimed.leaseToken, reason: 'waiting' })
  expectCode(() => service.unblockTask(task.id, { actor: AGENT_A }), 'forbidden')
  expectCode(() => service.unblockTask(task.id, { actor: HUMAN, expectedRevision: 1 }), 'revision_conflict')
  const unblocked = service.unblockTask(task.id, { actor: HUMAN })
  assert.equal(unblocked.task.status, 'open')
  assert.equal(unblocked.task.lastError, null)
  assert.equal(unblocked.events.at(-1).type, 'task.unblocked')
  expectCode(() => service.cancelTask(task.id, { actor: AGENT_A }), 'forbidden')
  expectCode(() => service.cancelTask(task.id, { actor: HUMAN, reason: '' }), 'invalid_input')
  expectCode(() => service.cancelTask(task.id, { actor: HUMAN, expectedRevision: 1 }), 'revision_conflict')
  clock.now += 5
  const cancelled = service.cancelTask(task.id, { actor: HUMAN, reason: '  no longer needed  ' })
  assert.equal(cancelled.task.status, 'cancelled')
  assert.equal(cancelled.task.activeRunId, null)
  const cancelEvent = cancelled.events.at(-1)
  assert.equal(cancelEvent.type, 'task.cancelled')
  assert.equal(cancelEvent.data.reason, 'no longer needed')
  expectCode(() => service.cancelTask(task.id, { actor: HUMAN }), 'invalid_state')
  const active = makeTask(service)
  const activeClaim = claim(service, active.id)
  const cancelledActive = service.cancelTask(active.id, { actor: HUMAN })
  assert.equal(cancelledActive.task.status, 'cancelled')
  assert.equal(cancelledActive.runs[0].status, 'cancelled')
  assert.equal(cancelledActive.runs[0].endedAt, clock.now)
  assert.equal(cancelledActive.runs[0].reason, 'cancelled')
  assert.equal(cancelledActive.events.at(-1).runId, activeClaim.task.activeRunId)
  assert.equal(cancelledActive.events.at(-1).data.reason, 'cancelled')
  expectCode(() => service.heartbeatTask(active.id, { runId: activeClaim.task.activeRunId, leaseToken: activeClaim.leaseToken }), 'invalid_lease')
  const commentTarget = makeTask(service)
  const before = service.getTask(commentTarget.id).task
  const commentActors = [HUMAN, AGENT_A, { kind: 'system', id: 's' }]
  for (let index = 0; index < commentActors.length; index += 1) {
    const actor = commentActors[index]
    const view = service.commentTask(commentTarget.id, { actor, body: '  hello  ' })
    assert.equal(view.task.status, 'open')
    assert.equal(view.task.revision, before.revision + 1 + index)
    const event = view.events.at(-1)
    assert.equal(event.type, 'task.commented')
    assert.equal(event.data.body, 'hello')
    assert.deepEqual(event.actor, actor)
  }
  for (const bad of [undefined, null, '', '   ', 'x'.repeat(4001), 3]) {
    expectCode(() => service.commentTask(commentTarget.id, { actor: HUMAN, body: bad }), 'invalid_input')
  }
  expectCode(() => service.commentTask('task_missing', { actor: HUMAN, body: 'hi' }), 'task_not_found')
})

test('due leases expire lazily before reads and reject stale tokens', (t) => {
  const { service, clock } = createBoard(t)
  const task = makeTask(service)
  const claimed = claim(service, task.id, AGENT_A, { leaseMs: 1000 })
  const runId = claimed.task.activeRunId
  const token = claimed.leaseToken
  clock.now += 999
  assert.equal(service.getTask(task.id).task.status, 'in_progress')
  clock.now += 1
  const expiredView = service.getTask(task.id)
  assert.equal(expiredView.task.status, 'open')
  assert.equal(expiredView.task.activeRunId, null)
  assert.equal(expiredView.task.lastError, 'lease expired')
  assert.equal(expiredView.task.revision, 3)
  assert.equal(expiredView.task.updatedAt, clock.now)
  assert.equal(expiredView.task.sessionId, 'agent-a')
  const run = expiredView.runs[0]
  assert.equal(run.status, 'expired')
  assert.equal(run.endedAt, clock.now)
  const expiredEvent = expiredView.events.at(-1)
  assert.equal(expiredEvent.type, 'run.expired')
  assert.equal(expiredEvent.runId, runId)
  assert.equal(expiredEvent.data.runId, runId)
  assert.deepEqual(expiredEvent.actor, { kind: 'system', id: 'lease-sweep' })
  assert.equal(expiredEvent.at, clock.now)
  assertNoSecrets(expiredView, 'expired view')
  expectCode(() => service.heartbeatTask(task.id, { runId, leaseToken: token }), 'invalid_lease')
  expectCode(() => service.completeTask(task.id, { runId, leaseToken: token, summary: 'late' }), 'invalid_lease')
  expectCode(() => service.blockTask(task.id, { runId, leaseToken: token, reason: 'late' }), 'invalid_lease')
  expectCode(() => service.failTask(task.id, { runId, leaseToken: token, error: 'late' }), 'invalid_lease')
  const second = claim(service, task.id, AGENT_B)
  assert.equal(second.task.status, 'in_progress')
  assert.equal(second.task.attempts, 2)
  assert.equal(second.runs.length, 2)
  assert.equal(second.runs[0].status, 'expired')
  assert.equal(second.runs[1].status, 'running')
})

test('listTasks and stats trigger lazy expiry too', (t) => {
  const { service, clock } = createBoard(t)
  const task = makeTask(service)
  claim(service, task.id, AGENT_A, { leaseMs: 100 })
  clock.now += 100
  const listed = service.listTasks()
  assert.equal(listed.find((item) => item.id === task.id).status, 'open')
  assert.equal(listed.find((item) => item.id === task.id).lastError, 'lease expired')
  assert.deepEqual(service.stats(), { open: 1, in_progress: 0, review: 0, blocked: 0, done: 0, cancelled: 0 })
  assert.equal(service.getTask(task.id).events.at(-1).type, 'run.expired')
})

test('sweep expires due runs explicitly, idempotently and only in_progress tasks', (t) => {
  const { service, clock } = createBoard(t)
  const slow = makeTask(service, { title: 'Slow' })
  const fast = makeTask(service, { title: 'Fast' })
  const slowClaim = claim(service, slow.id, AGENT_A, { leaseMs: 1000 })
  const fastClaim = claim(service, fast.id, AGENT_B, { leaseMs: 500 })
  const open = makeTask(service, { title: 'Open' })
  const reviewTask = makeTask(service, { title: 'Review' })
  const reviewClaim = claim(service, reviewTask.id)
  service.completeTask(reviewTask.id, { runId: reviewClaim.task.activeRunId, leaseToken: reviewClaim.leaseToken, summary: 'ok' })
  const blockedTask = makeTask(service, { title: 'Blocked' })
  const blockedClaim = claim(service, blockedTask.id)
  service.blockTask(blockedTask.id, { runId: blockedClaim.task.activeRunId, leaseToken: blockedClaim.leaseToken, reason: 'wait' })
  assert.deepEqual(service.sweep(clock.now + 499), { expiredTaskIds: [] })
  const swept = service.sweep(clock.now + 1000)
  assert.deepEqual(swept.expiredTaskIds, [fast.id, slow.id], 'ordered by lease expiry then id')
  const after = service.getTask(slow.id)
  assert.equal(after.task.status, 'open')
  assert.equal(after.runs[0].status, 'expired')
  assert.equal(after.events.at(-1).at, clock.now + 1000)
  assert.equal(service.getTask(open.id).task.status, 'open')
  assert.equal(service.getTask(reviewTask.id).task.status, 'review')
  assert.equal(service.getTask(blockedTask.id).task.status, 'blocked')
  const revBefore = service.getTask(slow.id).task.revision
  const eventCountBefore = service.getTask(slow.id).events.length
  assert.deepEqual(service.sweep(clock.now + 5000), { expiredTaskIds: [] })
  assert.equal(service.getTask(slow.id).task.revision, revBefore)
  assert.equal(service.getTask(slow.id).events.length, eventCountBefore)
  expectCode(() => service.sweep('later'), 'invalid_input')
  expectCode(() => service.sweep(null), 'invalid_input')
  expectCode(() => service.sweep(1.5), 'invalid_input')
  expectCode(() => service.sweep(-1), 'invalid_input')
  assert.deepEqual(service.sweep(0), { expiredTaskIds: [] })
  const defaultSweep = makeTask(service, { title: 'Default sweep' })
  claim(service, defaultSweep.id, AGENT_A, { leaseMs: 10 })
  clock.now += 10
  assert.deepEqual(service.sweep(), { expiredTaskIds: [defaultSweep.id] })
  expectCode(() => service.heartbeatTask(slow.id, { runId: slowClaim.task.activeRunId, leaseToken: slowClaim.leaseToken }), 'invalid_lease')
  assert.equal(claim(service, fast.id, AGENT_B).task.attempts, 2)
  assert.equal(service.getTask(fast.id).runs.length, 2)
  assert.equal(fastClaim.leaseToken.length, 64)
})

test('lazy expiry persists even when the operation that observed it fails', (t) => {
  const { service, store, clock } = createBoard(t)
  const task = makeTask(service)
  const claimed = claim(service, task.id, AGENT_A, { leaseMs: 100 })
  clock.now += 100
  expectCode(() => service.completeTask(task.id, { runId: claimed.task.activeRunId, leaseToken: claimed.leaseToken, summary: 'too late' }), 'invalid_lease')
  const reloaded = new WorkBoardService({ store, now: () => clock.now, defaultLeaseMs: 300000 })
  const view = reloaded.getTask(task.id)
  assert.equal(view.task.status, 'open')
  assert.equal(view.task.lastError, 'lease expired')
  assert.equal(view.runs[0].status, 'expired')
  assert.equal(view.runs[0].endedAt, clock.now)
  assert.equal(view.events.at(-1).type, 'run.expired')
})

test('state persists across service instances, including active leases', (t) => {
  const { service, store, clock } = createBoard(t)
  const task = makeTask(service, { title: 'Persistent', description: 'kept' })
  const claimed = claim(service, task.id, AGENT_A, { leaseMs: 5000 })
  const runId = claimed.task.activeRunId
  const token = claimed.leaseToken
  service.commentTask(task.id, { actor: HUMAN, body: 'note' })
  const reloaded = new WorkBoardService({ store, now: () => clock.now, defaultLeaseMs: 300000 })
  const view = reloaded.getTask(task.id)
  assert.equal(view.task.title, 'Persistent')
  assert.equal(view.task.description, 'kept')
  assert.equal(view.task.status, 'in_progress')
  assert.equal(view.task.activeRunId, runId)
  assert.equal(view.events.length, 3)
  assertNoSecrets(view, 'reloaded view')
  clock.now += 10
  const beat = reloaded.heartbeatTask(task.id, { runId, leaseToken: token })
  assert.equal(beat.runs[0].leaseExpiresAt, clock.now + 5000)
  const done = reloaded.completeTask(task.id, { runId, leaseToken: token, summary: 'finished' })
  assert.equal(done.task.status, 'review')
  assert.equal(done.runs[0].status, 'completed')
  const third = new WorkBoardService({ store, now: () => clock.now })
  assert.equal(third.getTask(task.id).task.status, 'review')
})

test('listTasks filters, sorts, and returns defensive copies', (t) => {
  const { service, clock } = createBoard(t)
  const a = makeTask(service, { id: 'task_b', title: 'B', assignee: { kind: 'agent', id: 'agent-a' } })
  clock.now += 10
  const b = makeTask(service, { id: 'task_a', title: 'A' })
  clock.now += 10
  const c = makeTask(service, { id: 'task_c', title: 'C', assignee: { kind: 'session', id: 'agent-a' } })
  const claimed = claim(service, b.id, AGENT_B)
  service.completeTask(b.id, { runId: claimed.task.activeRunId, leaseToken: claimed.leaseToken, summary: 'ok' })
  const all = service.listTasks()
  assert.deepEqual(all.map((task) => task.id), ['task_c', 'task_a', 'task_b'])
  assert.deepEqual(service.listTasks({ status: 'review' }).map((task) => task.id), ['task_a'])
  assert.deepEqual(service.listTasks({ assigneeId: 'agent-a' }).map((task) => task.id), ['task_c', 'task_b'])
  assert.deepEqual(service.listTasks({}).map((task) => task.id), ['task_c', 'task_a', 'task_b'])
  assert.deepEqual(service.listTasks(null).map((task) => task.id), ['task_c', 'task_a', 'task_b'])
  expectCode(() => service.listTasks({ status: 'bogus' }), 'invalid_input')
  expectCode(() => service.listTasks({ assigneeId: '' }), 'invalid_input')
  expectCode(() => service.listTasks({ assigneeId: 1 }), 'invalid_input')
  expectCode(() => service.listTasks({ extra: true }), 'invalid_input')
  expectCode(() => service.listTasks('open'), 'invalid_input')
  all[0].title = 'mutated'
  assert.equal(service.getTask(c.id).task.title, 'C')
})

test('every mutation increments revision once and appends one event with board-global seq', (t) => {
  const { service } = createBoard(t)
  const taskA = makeTask(service, { title: 'A' })
  const taskB = makeTask(service, { title: 'B' })
  const claimA = claim(service, taskA.id)
  const claimB = claim(service, taskB.id)
  const beatA = service.heartbeatTask(taskA.id, { runId: claimA.task.activeRunId, leaseToken: claimA.leaseToken })
  const commentA = service.commentTask(taskA.id, { actor: HUMAN, body: 'note' })
  const doneA = service.completeTask(taskA.id, { runId: claimA.task.activeRunId, leaseToken: claimA.leaseToken, summary: 'ok' })
  const rejectedA = service.rejectTask(taskA.id, { actor: HUMAN })
  const failB = service.failTask(taskB.id, { runId: claimB.task.activeRunId, leaseToken: claimB.leaseToken, error: 'oops' })
  const acceptA = (() => {
    const claimA2 = claim(service, taskA.id)
    service.completeTask(taskA.id, { runId: claimA2.task.activeRunId, leaseToken: claimA2.leaseToken, summary: 'ok again' })
    return service.acceptTask(taskA.id, { actor: HUMAN })
  })()
  assert.equal(taskA.revision, 1)
  assert.equal(taskB.revision, 1)
  assert.equal(claimA.task.revision, 2)
  assert.equal(claimB.task.revision, 2)
  assert.equal(beatA.task.revision, 3)
  assert.equal(commentA.task.revision, 4)
  assert.equal(doneA.task.revision, 5)
  assert.equal(rejectedA.task.revision, 6)
  assert.equal(failB.task.revision, 3)
  const viewA = service.getTask(taskA.id)
  const allTypes = viewA.events.map((event) => event.type)
  assert.deepEqual(allTypes, [
    'task.created', 'task.claimed', 'run.heartbeat', 'task.commented', 'run.completed',
    'task.rejected', 'task.claimed', 'run.completed', 'task.accepted',
  ])
  assert.equal(acceptA.task.status, 'done')
  const allEvents = [...service.getTask(taskA.id).events, ...service.getTask(taskB.id).events].sort((x, y) => x.seq - y.seq)
  const seqs = allEvents.map((event) => event.seq)
  for (let i = 1; i < seqs.length; i += 1) assert.ok(seqs[i] > seqs[i - 1], 'event seq is strictly increasing')
  assert.equal(seqs[0], 1)
  for (const event of allEvents) assert.equal(event.id, 'evt_' + event.seq)
  for (let i = 1; i < seqs.length; i += 1) assert.equal(seqs[i], seqs[i - 1] + 1, 'seq has no gaps')
})

test('stats counts tasks by status and default lease configuration is honored', (t) => {
  const { service, clock } = createBoard(t, { defaultLeaseMs: 2000 })
  const open = makeTask(service)
  const claimed = makeTask(service)
  const claimResult = claim(service, claimed.id)
  assert.equal(claimResult.runs[0].leaseExpiresAt, clock.now + 2000)
  const review = makeTask(service)
  const reviewClaim = claim(service, review.id)
  service.completeTask(review.id, { runId: reviewClaim.task.activeRunId, leaseToken: reviewClaim.leaseToken, summary: 'ok' })
  const blocked = makeTask(service)
  const blockedClaim = claim(service, blocked.id)
  service.blockTask(blocked.id, { runId: blockedClaim.task.activeRunId, leaseToken: blockedClaim.leaseToken, reason: 'wait' })
  const done = makeTask(service)
  const doneClaim = claim(service, done.id)
  service.completeTask(done.id, { runId: doneClaim.task.activeRunId, leaseToken: doneClaim.leaseToken, summary: 'ok' })
  service.acceptTask(done.id, { actor: HUMAN })
  const cancelled = makeTask(service)
  service.cancelTask(cancelled.id, { actor: HUMAN })
  assert.equal(open.id.length > 0, true)
  assert.deepEqual(service.stats(), { open: 1, in_progress: 1, review: 1, blocked: 1, done: 1, cancelled: 1 })
  for (const status of TASK_STATUSES) assert.equal(typeof service.stats()[status], 'number')
})

test('store write failures roll back in-memory mutations', (t) => {
  const { service, store } = createBoard(t)
  const task = makeTask(service)
  const originalSave = store.save.bind(store)
  let failNext = true
  store.save = (state) => {
    if (failNext) {
      failNext = false
      throw new Error('disk full')
    }
    return originalSave(state)
  }
  assert.throws(() => claim(service, task.id), /disk full/)
  assert.equal(service.getTask(task.id).task.status, 'open')
  assert.equal(service.getTask(task.id).task.revision, 1)
  assert.equal(service.getTask(task.id).runs.length, 0)
  const claimed = claim(service, task.id)
  assert.equal(claimed.task.status, 'in_progress')
})

test('clock validation rejects invalid clock values', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-service-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  let value = 10.5
  const service = new WorkBoardService({ store: new FileStore({ dataDir: dir }), now: () => value })
  expectCode(() => service.listTasks(), 'invalid_input')
  value = -1
  expectCode(() => service.listTasks(), 'invalid_input')
  value = 1000
  assert.deepEqual(service.listTasks(), [])
})
