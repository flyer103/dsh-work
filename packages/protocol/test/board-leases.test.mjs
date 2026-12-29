import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateRun } from '../src/index.js'
import { makeBoard, expectError, HUMAN, AGENT_A, AGENT_B, assertPublicViewValid } from './helpers.mjs'

function createTask(board, input = {}) {
  return board.createTask({ title: 'Lease task', ...input }, { actor: HUMAN }).task
}

function claim(board, taskId, actor = AGENT_A, leaseMs = 1000) {
  return board.claimTask(taskId, { actor, leaseMs })
}

test('sweep expires due leases in deterministic order with system actor and endedAt=at', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  createTask(board, { id: 'task_b' })
  createTask(board, { id: 'task_a' })
  const claimB = claim(board, 'task_b', AGENT_A, 1000)
  const claimA = claim(board, 'task_a', AGENT_B, 1000)
  clock.advance(100)
  createTask(board, { id: 'task_c' })
  const claimC = claim(board, 'task_c', AGENT_A, 100)
  const sweepAt = t0 + 5000
  const result = board.sweep(sweepAt)
  assert.deepEqual(result, { expiredTaskIds: ['task_c', 'task_a', 'task_b'] })
  for (const [id, claimView, actor] of [['task_c', claimC, AGENT_A], ['task_a', claimA, AGENT_B], ['task_b', claimB, AGENT_A]]) {
    const view = board.getTask(id)
    assert.equal(view.task.status, 'open')
    assert.equal(view.task.activeRunId, null)
    assert.equal(view.task.lastError, 'lease expired')
    assert.equal(view.task.revision, 3)
    assert.equal(view.task.updatedAt, sweepAt)
    assert.equal(view.task.sessionId, actor.id)
    assert.equal(view.task.attempts, 1)
    const run = view.runs[0]
    assert.equal(run.id, claimView.task.activeRunId)
    assert.equal(run.status, 'expired')
    assert.equal(run.endedAt, sweepAt)
    assert.equal('leaseToken' in run, false)
    assert.equal(validateRun(run).ok, true)
    const event = view.events[view.events.length - 1]
    assert.equal(event.type, 'run.expired')
    assert.deepEqual(event.actor, { kind: 'system', id: 'lease-sweep' })
    assert.equal(event.runId, run.id)
    assert.equal(event.data.runId, run.id)
    assert.equal(event.at, sweepAt)
    assertPublicViewValid(view)
  }
  const eventSeqs = ['task_c', 'task_a', 'task_b'].map((id) => board.getTask(id).events.at(-1).seq)
  assert.deepEqual(eventSeqs, [7, 8, 9])
  const snapshot = JSON.stringify(board.listTasks())
  assert.deepEqual(board.sweep(sweepAt), { expiredTaskIds: [] })
  assert.deepEqual(board.sweep(sweepAt + 100000), { expiredTaskIds: [] })
  assert.equal(JSON.stringify(board.listTasks()), snapshot)
})

test('sweep defaults to now, treats leaseExpiresAt <= at as due, and ignores other states', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  createTask(board, { id: 'task_boundary' })
  claim(board, 'task_boundary', AGENT_A, 1000)
  clock.set(t0 + 999)
  assert.deepEqual(board.sweep(), { expiredTaskIds: [] })
  assert.equal(board.getTask('task_boundary').task.status, 'in_progress')
  clock.set(t0 + 1000)
  assert.deepEqual(board.sweep(), { expiredTaskIds: ['task_boundary'] })
  const view = board.getTask('task_boundary')
  assert.equal(view.runs[0].status, 'expired')
  assert.equal(view.runs[0].endedAt, t0 + 1000)
  assert.equal(view.task.updatedAt, t0 + 1000)
  createTask(board, { id: 'task_review' })
  let c = claim(board, 'task_review')
  board.completeTask('task_review', { runId: c.task.activeRunId, leaseToken: c.leaseToken, summary: 'done' })
  createTask(board, { id: 'task_blocked' })
  c = claim(board, 'task_blocked')
  board.blockTask('task_blocked', { runId: c.task.activeRunId, leaseToken: c.leaseToken, reason: 'wait' })
  createTask(board, { id: 'task_failed' })
  c = claim(board, 'task_failed')
  board.failTask('task_failed', { runId: c.task.activeRunId, leaseToken: c.leaseToken, error: 'boom' })
  createTask(board, { id: 'task_cancelled' })
  c = claim(board, 'task_cancelled')
  board.cancelTask('task_cancelled', { actor: HUMAN })
  createTask(board, { id: 'task_open' })
  const before = ['task_review', 'task_blocked', 'task_failed', 'task_cancelled', 'task_open'].map((id) => JSON.stringify(board.getTask(id)))
  assert.deepEqual(board.sweep(t0 + 10_000_000), { expiredTaskIds: [] })
  const after = ['task_review', 'task_blocked', 'task_failed', 'task_cancelled', 'task_open'].map((id) => JSON.stringify(board.getTask(id)))
  assert.deepEqual(after, before)
  for (const id of ['task_review', 'task_blocked', 'task_failed', 'task_cancelled', 'task_open']) {
    assert.equal(board.getTask(id).task.lastError === 'lease expired', false)
  }
  for (const at of ['1000', -1, 1.5, null, NaN, Infinity, {}]) {
    expectError(() => board.sweep(at), 'invalid_input')
  }
})

test('sweep(at) uses explicit at when lease is not due and does not consult clock', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  createTask(board, { id: 'task_explicit_at' })
  claim(board, 'task_explicit_at', AGENT_A, 1000)
  assert.deepEqual(board.sweep(t0), { expiredTaskIds: [] })
  assert.deepEqual(board.sweep(t0 + 999), { expiredTaskIds: [] })
  assert.equal(board.getTask('task_explicit_at').task.status, 'in_progress')
  assert.deepEqual(board.sweep(t0 + 1000), { expiredTaskIds: ['task_explicit_at'] })
  assert.equal(board.getTask('task_explicit_at').runs[0].endedAt, t0 + 1000)
  clock.advance(5000)
  assert.deepEqual(board.sweep(t0), { expiredTaskIds: [] })
})

test('lazy expiry runs before getTask and listTasks and is idempotent', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  createTask(board, { id: 'task_lazy_get' })
  claim(board, 'task_lazy_get', AGENT_A, 100)
  clock.advance(100)
  const view = board.getTask('task_lazy_get')
  assert.equal(view.task.status, 'open')
  assert.equal(view.task.activeRunId, null)
  assert.equal(view.task.lastError, 'lease expired')
  assert.equal(view.task.revision, 3)
  assert.equal(view.runs[0].status, 'expired')
  assert.equal(view.runs[0].endedAt, t0 + 100)
  assert.equal(view.events.at(-1).type, 'run.expired')
  assert.equal(view.events.length, 3)
  const again = board.getTask('task_lazy_get')
  assert.equal(again.task.revision, 3)
  assert.equal(again.events.length, 3)
  createTask(board, { id: 'task_lazy_list_1' })
  createTask(board, { id: 'task_lazy_list_2' })
  claim(board, 'task_lazy_list_1', AGENT_A, 100)
  claim(board, 'task_lazy_list_2', AGENT_B, 500)
  clock.advance(100)
  const listed = board.listTasks({ status: 'open' })
  const ids = listed.map((task) => task.id)
  assert.ok(ids.includes('task_lazy_list_1'))
  assert.equal(ids.includes('task_lazy_list_2'), false)
  assert.equal(board.getTask('task_lazy_list_1').task.lastError, 'lease expired')
  assert.equal(board.getTask('task_lazy_list_2').task.status, 'in_progress')
  clock.advance(400)
  const allOpen = board.listTasks({ status: 'open' }).map((task) => task.id)
  assert.ok(allOpen.includes('task_lazy_list_2'))
})

test('lazy expiry gates claim and invalidates old tokens across worker operations', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  createTask(board, { id: 'task_lazy_claim' })
  const first = claim(board, 'task_lazy_claim', AGENT_A, 100)
  clock.advance(100)
  const second = board.claimTask('task_lazy_claim', { actor: AGENT_B, leaseMs: 1000 })
  assert.equal(second.task.status, 'in_progress')
  assert.equal(second.task.attempts, 2)
  assert.equal(second.task.lastError, null)
  assert.equal(second.task.revision, 4)
  assert.equal(second.task.sessionId, 'agent-b')
  assert.equal(second.runs.length, 2)
  assert.equal(second.runs[0].status, 'expired')
  assert.equal(second.runs[0].endedAt, t0 + 100)
  assert.equal(second.runs[1].status, 'running')
  assert.equal(second.events.map((event) => event.type).slice(-2).join(','), 'run.expired,task.claimed')
  assert.notEqual(second.leaseToken, first.leaseToken)
  for (const call of [
    () => board.heartbeatTask('task_lazy_claim', { runId: first.task.activeRunId, leaseToken: first.leaseToken }),
    () => board.completeTask('task_lazy_claim', { runId: first.task.activeRunId, leaseToken: first.leaseToken, summary: 'old' }),
    () => board.blockTask('task_lazy_claim', { runId: first.task.activeRunId, leaseToken: first.leaseToken, reason: 'old' }),
    () => board.failTask('task_lazy_claim', { runId: first.task.activeRunId, leaseToken: first.leaseToken, error: 'old' }),
  ]) {
    expectError(call, 'invalid_lease')
  }
  const hb = board.heartbeatTask('task_lazy_claim', { runId: second.task.activeRunId, leaseToken: second.leaseToken })
  assert.equal(hb.task.revision, 5)
})

test('lazy expiry precedes each worker call and records one expiry event', () => {
  for (const operation of ['heartbeat', 'complete', 'block', 'fail', 'accept', 'reject']) {
    const { board, clock } = makeBoard()
    const t0 = clock.peek()
    const id = `task_lazy_${operation}`
    createTask(board, { id })
    const c = claim(board, id, AGENT_A, 100)
    clock.advance(100)
    const runId = c.task.activeRunId
    const token = c.leaseToken
    let expectedCode
    if (operation === 'heartbeat') {
      expectError(() => board.heartbeatTask(id, { runId, leaseToken: token }), 'invalid_lease')
      expectedCode = 'invalid_lease'
    } else if (operation === 'complete') {
      expectError(() => board.completeTask(id, { runId, leaseToken: token, summary: 'late' }), 'invalid_lease')
      expectedCode = 'invalid_lease'
    } else if (operation === 'block') {
      expectError(() => board.blockTask(id, { runId, leaseToken: token, reason: 'late' }), 'invalid_lease')
      expectedCode = 'invalid_lease'
    } else if (operation === 'fail') {
      expectError(() => board.failTask(id, { runId, leaseToken: token, error: 'late' }), 'invalid_lease')
      expectedCode = 'invalid_lease'
    } else if (operation === 'accept') {
      expectError(() => board.acceptTask(id, { actor: HUMAN }), 'task_not_in_review')
      expectedCode = 'task_not_in_review'
    } else {
      expectError(() => board.rejectTask(id, { actor: HUMAN }), 'task_not_in_review')
      expectedCode = 'task_not_in_review'
    }
    assert.equal(typeof expectedCode, 'string')
    const view = board.getTask(id)
    assert.equal(view.task.status, 'open')
    assert.equal(view.task.activeRunId, null)
    assert.equal(view.task.lastError, 'lease expired')
    assert.equal(view.task.revision, 3)
    assert.equal(view.runs[0].status, 'expired')
    assert.equal(view.runs[0].endedAt, t0 + 100)
    assert.deepEqual(view.events.map((event) => event.type), ['task.created', 'task.claimed', 'run.expired'])
  }
})

test('lazy expiry before assign and cancel observes the open state', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  createTask(board, { id: 'task_lazy_assign' })
  claim(board, 'task_lazy_assign', AGENT_A, 100)
  clock.advance(100)
  const assigned = board.assignTask('task_lazy_assign', { actor: HUMAN, assignee: { kind: 'agent', id: 'agent-b' } })
  assert.equal(assigned.task.status, 'open')
  assert.equal(assigned.task.revision, 4)
  assert.equal(assigned.task.assignee.id, 'agent-b')
  assert.equal(assigned.runs[0].status, 'expired')
  assert.equal(assigned.events.at(-2).type, 'run.expired')
  assert.equal(assigned.events.at(-1).type, 'task.assigned')
  createTask(board, { id: 'task_lazy_cancel' })
  const c = claim(board, 'task_lazy_cancel', AGENT_A, 100)
  clock.advance(100)
  const cancelled = board.cancelTask('task_lazy_cancel', { actor: HUMAN })
  assert.equal(cancelled.task.status, 'cancelled')
  assert.equal(cancelled.task.activeRunId, null)
  assert.equal(cancelled.task.revision, 4)
  assert.equal(cancelled.runs[0].status, 'expired')
  assert.equal(cancelled.runs[0].endedAt, t0 + 200)
  assert.deepEqual(cancelled.events.map((event) => event.type), ['task.created', 'task.claimed', 'run.expired', 'task.cancelled'])
  const cancelEvent = cancelled.events.at(-1)
  assert.equal(cancelEvent.data.reason, 'cancelled')
  assert.equal('runId' in cancelEvent, false)
  expectError(() => board.heartbeatTask('task_lazy_cancel', { runId: c.task.activeRunId, leaseToken: c.leaseToken }), 'invalid_lease')
})

test('expired tokens stay invalid after re-claim and runs are ordered by startedAt', () => {
  const { board, clock } = makeBoard()
  createTask(board, { id: 'task_reclaim' })
  const first = claim(board, 'task_reclaim', AGENT_A, 100)
  clock.advance(100)
  const sweeper = board.sweep()
  assert.deepEqual(sweeper, { expiredTaskIds: ['task_reclaim'] })
  for (const call of [
    () => board.heartbeatTask('task_reclaim', { runId: first.task.activeRunId, leaseToken: first.leaseToken }),
    () => board.completeTask('task_reclaim', { runId: first.task.activeRunId, leaseToken: first.leaseToken, summary: 'x' }),
    () => board.blockTask('task_reclaim', { runId: first.task.activeRunId, leaseToken: first.leaseToken, reason: 'x' }),
    () => board.failTask('task_reclaim', { runId: first.task.activeRunId, leaseToken: first.leaseToken, error: 'x' }),
  ]) {
    expectError(call, 'invalid_lease')
  }
  clock.advance(500)
  const second = claim(board, 'task_reclaim', AGENT_B, 1000)
  assert.equal(second.task.attempts, 2)
  assert.equal(second.runs.length, 2)
  assert.equal(second.runs[0].status, 'expired')
  assert.equal(second.runs[1].status, 'running')
  assert.ok(second.runs[0].startedAt < second.runs[1].startedAt)
  assert.notEqual(second.leaseToken, first.leaseToken)
  expectError(() => board.heartbeatTask('task_reclaim', { runId: second.task.activeRunId, leaseToken: first.leaseToken }), 'invalid_lease')
  expectError(() => board.heartbeatTask('task_reclaim', { runId: first.task.activeRunId, leaseToken: second.leaseToken }), 'invalid_lease')
  const hb = board.heartbeatTask('task_reclaim', { runId: second.task.activeRunId, leaseToken: second.leaseToken })
  assert.equal(hb.runs[1].heartbeatAt, clock.peek())
})

test('dependencies gate claims until every blocker is done or cancelled', () => {
  const { board } = makeBoard()
  createTask(board, { id: 'task_blocker' })
  createTask(board, { id: 'task_dependent', blockedBy: ['task_blocker'] })
  expectError(() => board.claimTask('task_dependent', { actor: AGENT_A }), 'task_not_ready')
  const claimBlocker = claim(board, 'task_blocker')
  expectError(() => board.claimTask('task_dependent', { actor: AGENT_A }), 'task_not_ready')
  board.completeTask('task_blocker', { runId: claimBlocker.task.activeRunId, leaseToken: claimBlocker.leaseToken, summary: 'done' })
  assert.equal(board.getTask('task_blocker').task.status, 'review')
  expectError(() => board.claimTask('task_dependent', { actor: AGENT_A }), 'task_not_ready')
  const rejectedBlocker = board.rejectTask('task_blocker', { actor: HUMAN })
  assert.equal(rejectedBlocker.task.status, 'open')
  expectError(() => board.claimTask('task_dependent', { actor: AGENT_A }), 'task_not_ready')
  const claimBlocker2 = claim(board, 'task_blocker', AGENT_A)
  board.completeTask('task_blocker', { runId: claimBlocker2.task.activeRunId, leaseToken: claimBlocker2.leaseToken, summary: 'done' })
  board.acceptTask('task_blocker', { actor: HUMAN })
  assert.equal(board.getTask('task_blocker').task.status, 'done')
  const dependent = board.claimTask('task_dependent', { actor: AGENT_A })
  assert.equal(dependent.task.status, 'in_progress')
})

test('a cancelled blocker satisfies dependencies but blocked or failed blockers do not', () => {
  const { board } = makeBoard()
  createTask(board, { id: 'task_cancelled_blocker' })
  createTask(board, { id: 'task_dependent_cancel', blockedBy: ['task_cancelled_blocker'] })
  board.cancelTask('task_cancelled_blocker', { actor: HUMAN })
  assert.equal(board.claimTask('task_dependent_cancel', { actor: AGENT_A }).task.status, 'in_progress')
  createTask(board, { id: 'task_bad_blocker' })
  createTask(board, { id: 'task_dependent_bad', blockedBy: ['task_bad_blocker'] })
  const c = claim(board, 'task_bad_blocker')
  board.blockTask('task_bad_blocker', { runId: c.task.activeRunId, leaseToken: c.leaseToken, reason: 'need input' })
  expectError(() => board.claimTask('task_dependent_bad', { actor: AGENT_A }), 'task_not_ready')
  board.unblockTask('task_bad_blocker', { actor: HUMAN })
  expectError(() => board.claimTask('task_dependent_bad', { actor: AGENT_A }), 'task_not_ready')
  const c2 = claim(board, 'task_bad_blocker')
  board.failTask('task_bad_blocker', { runId: c2.task.activeRunId, leaseToken: c2.leaseToken, error: 'crash' })
  expectError(() => board.claimTask('task_dependent_bad', { actor: AGENT_A }), 'task_not_ready')
  const c3 = claim(board, 'task_bad_blocker')
  board.completeTask('task_bad_blocker', { runId: c3.task.activeRunId, leaseToken: c3.leaseToken, summary: 'done' })
  expectError(() => board.claimTask('task_dependent_bad', { actor: AGENT_A }), 'task_not_ready')
  board.acceptTask('task_bad_blocker', { actor: HUMAN })
  assert.equal(board.claimTask('task_dependent_bad', { actor: AGENT_A }).task.status, 'in_progress')
})

test('all blockers must be satisfied; chains gate transitively', () => {
  const { board } = makeBoard()
  createTask(board, { id: 'task_dep_a' })
  createTask(board, { id: 'task_dep_b' })
  createTask(board, { id: 'task_dep_both', blockedBy: ['task_dep_a', 'task_dep_b'] })
  createTask(board, { id: 'task_dep_chain', blockedBy: ['task_dep_both'] })
  const a = claim(board, 'task_dep_a')
  board.completeTask('task_dep_a', { runId: a.task.activeRunId, leaseToken: a.leaseToken, summary: 'done' })
  board.acceptTask('task_dep_a', { actor: HUMAN })
  expectError(() => board.claimTask('task_dep_both', { actor: AGENT_A }), 'task_not_ready')
  const b = claim(board, 'task_dep_b')
  board.completeTask('task_dep_b', { runId: b.task.activeRunId, leaseToken: b.leaseToken, summary: 'done' })
  expectError(() => board.claimTask('task_dep_both', { actor: AGENT_A }), 'task_not_ready')
  board.acceptTask('task_dep_b', { actor: HUMAN })
  const both = board.claimTask('task_dep_both', { actor: AGENT_A })
  assert.equal(both.task.status, 'in_progress')
  expectError(() => board.claimTask('task_dep_chain', { actor: AGENT_A }), 'task_not_ready')
  board.completeTask('task_dep_both', { runId: both.task.activeRunId, leaseToken: both.leaseToken, summary: 'done' })
  board.acceptTask('task_dep_both', { actor: HUMAN })
  assert.equal(board.claimTask('task_dep_chain', { actor: AGENT_A }).task.status, 'in_progress')
})

test('claim validates blockers before active-run and revision checks on open tasks', () => {
  const { board } = makeBoard()
  createTask(board, { id: 'task_dep_order_parent' })
  createTask(board, { id: 'task_dep_order_child', blockedBy: ['task_dep_order_parent'] })
  expectError(() => board.claimTask('task_dep_order_child', { actor: AGENT_A, expectedRevision: 99 }), 'task_not_ready')
  expectError(() => board.claimTask('task_dep_order_child', { actor: AGENT_A, leaseMs: 0 }), 'invalid_input')
  const parent = claim(board, 'task_dep_order_parent')
  board.completeTask('task_dep_order_parent', { runId: parent.task.activeRunId, leaseToken: parent.leaseToken, summary: 'done' })
  board.acceptTask('task_dep_order_parent', { actor: HUMAN })
  expectError(() => board.claimTask('task_dep_order_child', { actor: AGENT_A, expectedRevision: 99 }), 'revision_conflict')
  const child = board.claimTask('task_dep_order_child', { actor: AGENT_A, expectedRevision: 1 })
  assert.equal(child.task.status, 'in_progress')
})
