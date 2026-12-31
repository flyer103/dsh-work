import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateTask, validateRun } from '../src/index.js'
import {
  makeBoard, expectError, HUMAN, HUMAN_TWO, AGENT_A, AGENT_B, SYSTEM_ACTOR, assertPublicViewValid,
} from './helpers.mjs'

function setupTask(board, input = {}) {
  return board.createTask({ title: 'Run task', ...input }, { actor: HUMAN }).task.id
}

function toReview(board, taskId, actor = AGENT_A) {
  const claim = board.claimTask(taskId, { actor })
  const view = board.completeTask(taskId, {
    runId: claim.task.activeRunId, leaseToken: claim.leaseToken, summary: 'done',
  })
  return { claim, view, runId: claim.task.activeRunId, leaseToken: claim.leaseToken }
}

function toDone(board, taskId, actor = AGENT_A) {
  const review = toReview(board, taskId, actor)
  const view = board.acceptTask(taskId, { actor: HUMAN })
  return { ...review, view }
}

test('claimTask creates a running run, returns leaseToken once and moves task to in_progress', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  const id = setupTask(board, { id: 'task_claim', description: 'details' })
  const claim = board.claimTask(id, { actor: AGENT_A })
  assert.equal(claim.task.status, 'in_progress')
  assert.equal(claim.task.activeRunId, claim.runs[0].id)
  assert.equal(claim.task.sessionId, 'agent-a')
  assert.equal(claim.task.attempts, 1)
  assert.equal(claim.task.result, null)
  assert.equal(claim.task.lastError, null)
  assert.equal(claim.task.revision, 2)
  assert.equal(claim.task.updatedAt, t0)
  const run = claim.runs[0]
  assert.match(run.id, /^run_[A-Za-z0-9_-]+$/)
  assert.equal(run.taskId, id)
  assert.equal(run.status, 'running')
  assert.deepEqual(run.actor, AGENT_A)
  assert.equal(run.sessionId, 'agent-a')
  assert.equal(run.startedAt, t0)
  assert.equal(run.heartbeatAt, t0)
  assert.equal(run.leaseExpiresAt, t0 + 300000)
  assert.equal('leaseToken' in run, false)
  assert.equal('leaseMs' in run, false)
  assert.equal(typeof claim.leaseToken, 'string')
  assert.ok(claim.leaseToken.length >= 32)
  assert.match(claim.leaseToken, /^[0-9a-f]{32,}$/)
  assert.equal('leaseToken' in claim.task, false)
  assert.deepEqual(Object.keys(claim).sort(), ['events', 'leaseToken', 'runs', 'task'])
  const event = claim.events[claim.events.length - 1]
  assert.equal(event.type, 'task.claimed')
  assert.equal(event.runId, run.id)
  assert.equal(event.data.runId, run.id)
  assert.deepEqual(event.actor, AGENT_A)
  assert.equal(event.at, t0)
  assertPublicViewValid(claim)
  assert.equal(validateTask(claim.task).ok, true)
  assert.equal(validateRun(run).ok, true)
  assert.equal(JSON.stringify(claim.runs).includes(claim.leaseToken), false)
  assert.equal(JSON.stringify(claim.events).includes(claim.leaseToken), false)
})

test('claimTask honors defaultLeaseMs configuration and validates leaseMs', () => {
  const custom = makeBoard({ defaultLeaseMs: 5000 })
  const id = setupTask(custom.board, { id: 'task_lease_config' })
  const claim = custom.board.claimTask(id, { actor: AGENT_A })
  assert.equal(claim.runs[0].leaseExpiresAt, custom.clock.peek() + 5000)
  const short = custom.board.claimTask(setupTask(custom.board, { id: 'task_lease_short' }), { actor: AGENT_A, leaseMs: 25 })
  assert.equal(short.runs[0].leaseExpiresAt, custom.clock.peek() + 25)
  const { board } = makeBoard()
  const fresh = setupTask(board, { id: 'task_bad_lease' })
  for (const leaseMs of [0, -1, 1.5, '1000', null, NaN, Infinity]) {
    expectError(() => board.claimTask(fresh, { actor: AGENT_A, leaseMs }), 'invalid_input')
  }
  const view = board.getTask(fresh)
  assert.equal(view.task.status, 'open')
  assert.equal(view.task.revision, 1)
  assert.deepEqual(view.runs, [])
  assert.equal(view.events.length, 1)
  expectError(() => board.claimTask(fresh, { actor: AGENT_A, expectedRevision: null }), 'invalid_input')
  expectError(() => board.claimTask(fresh, { actor: AGENT_A, expectedRevision: 0 }), 'invalid_input')
})

test('claimTask enforces actor role, task existence and open state', () => {
  const { board } = makeBoard()
  const id = setupTask(board, { id: 'task_gates' })
  expectError(() => board.claimTask(id, { actor: HUMAN }), 'forbidden')
  expectError(() => board.claimTask(id, { actor: SYSTEM_ACTOR }), 'forbidden')
  expectError(() => board.claimTask(id, { actor: { kind: 'human' } }), 'forbidden')
  expectError(() => board.claimTask(id, { actor: { kind: 'agent' } }), 'invalid_input')
  expectError(() => board.claimTask(id, { actor: { kind: 'agent', id: '' } }), 'invalid_input')
  expectError(() => board.claimTask(id, {}), 'invalid_input')
  expectError(() => board.claimTask(id, undefined), 'invalid_input')
  expectError(() => board.claimTask('task_missing', { actor: AGENT_A }), 'task_not_found')
  expectError(() => board.claimTask(null, { actor: AGENT_A }), 'invalid_input')
  expectError(() => board.claimTask(id, { actor: AGENT_A, expectedRevision: 2 }), 'revision_conflict')
  assert.equal(board.getTask(id).task.status, 'open')
  const claim = board.claimTask(id, { actor: AGENT_A, expectedRevision: 1 })
  assert.equal(claim.task.status, 'in_progress')
  const snapshot = JSON.stringify(board.getTask(id))
  expectError(() => board.claimTask(id, { actor: AGENT_A }), 'not_claimable')
  expectError(() => board.claimTask(id, { actor: AGENT_B }), 'not_claimable')
  assert.equal(JSON.stringify(board.getTask(id)), snapshot)
  const reviewId = setupTask(board, { id: 'task_gate_review' })
  toReview(board, reviewId)
  expectError(() => board.claimTask(reviewId, { actor: AGENT_A }), 'not_claimable')
  const blockedId = setupTask(board, { id: 'task_gate_blocked' })
  const blockClaim = board.claimTask(blockedId, { actor: AGENT_A })
  board.blockTask(blockedId, { runId: blockClaim.task.activeRunId, leaseToken: blockClaim.leaseToken, reason: 'wait' })
  expectError(() => board.claimTask(blockedId, { actor: AGENT_A }), 'not_claimable')
  const cancelledId = setupTask(board, { id: 'task_gate_cancelled' })
  board.cancelTask(cancelledId, { actor: HUMAN })
  expectError(() => board.claimTask(cancelledId, { actor: AGENT_A }), 'not_claimable')
  const doneId = setupTask(board, { id: 'task_gate_done' })
  toDone(board, doneId)
  expectError(() => board.claimTask(doneId, { actor: AGENT_A }), 'not_claimable')
})

test('claimTask enforces assignee rules for unassigned, agent, session and human', () => {
  const { board } = makeBoard()
  const assigned = setupTask(board, { id: 'task_assigned_a' })
  board.assignTask(assigned, { actor: HUMAN, assignee: { kind: 'agent', id: 'agent-a', name: 'Agent A' } })
  expectError(() => board.claimTask(assigned, { actor: AGENT_B }), 'not_claimable')
  const claimed = board.claimTask(assigned, { actor: AGENT_A })
  assert.equal(claimed.task.status, 'in_progress')
  const wrong = setupTask(board, { id: 'task_assigned_b' })
  board.assignTask(wrong, { actor: HUMAN, assignee: { kind: 'agent', id: 'agent-b', name: 'Agent B' } })
  expectError(() => board.claimTask(wrong, { actor: AGENT_A, expectedRevision: 2 }), 'not_claimable')
  assert.equal(board.getTask(wrong).task.status, 'open')
  const byName = setupTask(board, { id: 'task_assigned_name' })
  board.assignTask(byName, { actor: HUMAN, assignee: { kind: 'agent', name: 'Agent A' } })
  expectError(() => board.claimTask(byName, { actor: AGENT_B }), 'not_claimable')
  const nameClaim = board.claimTask(byName, { actor: AGENT_A })
  assert.equal(nameClaim.task.status, 'in_progress')
  const crossName = setupTask(board, { id: 'task_assigned_crossname' })
  board.assignTask(crossName, { actor: HUMAN, assignee: { kind: 'agent', id: 'other-id', name: 'Agent A' } })
  const crossClaim = board.claimTask(crossName, { actor: { kind: 'agent', id: 'agent-z', name: 'Agent A' } })
  assert.equal(crossClaim.task.sessionId, 'agent-z')
  const crossId = setupTask(board, { id: 'task_assigned_crossid' })
  board.assignTask(crossId, { actor: HUMAN, assignee: { kind: 'agent', id: 'agent-a', name: 'Different Name' } })
  const crossIdClaim = board.claimTask(crossId, { actor: { kind: 'agent', id: 'agent-a', name: 'Anyone' } })
  assert.equal(crossIdClaim.task.status, 'in_progress')
  const sessionTask = setupTask(board, { id: 'task_assigned_session' })
  board.assignTask(sessionTask, { actor: HUMAN, assignee: { kind: 'session', id: 'sess-1', name: 'Worker' } })
  expectError(() => board.claimTask(sessionTask, { actor: AGENT_A }), 'not_claimable')
  const sessionByName = board.claimTask(sessionTask, { actor: { kind: 'agent', id: 'sess-1', name: 'Whatever' } })
  assert.equal(sessionByName.task.sessionId, 'sess-1')
  const sessionTask2 = setupTask(board, { id: 'task_assigned_session2' })
  board.assignTask(sessionTask2, { actor: HUMAN, assignee: { kind: 'session', id: 'sess-2', name: 'Worker' } })
  const sessionNameClaim = board.claimTask(sessionTask2, { actor: { kind: 'agent', id: 'different', name: 'Worker' } })
  assert.equal(sessionNameClaim.task.sessionId, 'different')
  const humanTask = setupTask(board, { id: 'task_assigned_human' })
  board.assignTask(humanTask, { actor: HUMAN, assignee: { kind: 'human', id: 'human-1', name: 'Human One' } })
  expectError(() => board.claimTask(humanTask, { actor: { kind: 'agent', id: 'human-1', name: 'Human One' } }), 'not_claimable')
  const reassigned = setupTask(board, { id: 'task_reassigned' })
  board.assignTask(reassigned, { actor: HUMAN, assignee: { kind: 'agent', id: 'agent-b' } })
  expectError(() => board.claimTask(reassigned, { actor: AGENT_A }), 'not_claimable')
  board.assignTask(reassigned, { actor: HUMAN, assignee: { kind: 'unassigned' } })
  const anyClaim = board.claimTask(reassigned, { actor: AGENT_A })
  assert.equal(anyClaim.task.status, 'in_progress')
})

test('heartbeatTask extends the lease, increments revision once and records the run actor', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  const id = setupTask(board, { id: 'task_heartbeat' })
  const claim = board.claimTask(id, { actor: AGENT_A, leaseMs: 1000 })
  const runId = claim.task.activeRunId
  clock.advance(900)
  const hb1 = board.heartbeatTask(id, { runId, leaseToken: claim.leaseToken })
  assert.equal(hb1.task.status, 'in_progress')
  assert.equal(hb1.task.revision, 3)
  assert.equal(hb1.task.updatedAt, t0 + 900)
  assert.equal(hb1.runs[0].heartbeatAt, t0 + 900)
  assert.equal(hb1.runs[0].leaseExpiresAt, t0 + 1900)
  assert.equal(hb1.runs[0].startedAt, t0)
  assert.equal('leaseToken' in hb1.runs[0], false)
  assert.equal('leaseMs' in hb1.runs[0], false)
  const event = hb1.events[hb1.events.length - 1]
  assert.equal(event.type, 'run.heartbeat')
  assert.equal(event.runId, runId)
  assert.deepEqual(event.actor, AGENT_A)
  assert.equal(event.data.runId, runId)
  clock.advance(500)
  assert.ok(clock.peek() > t0 + 1000)
  const hb2 = board.heartbeatTask(id, { runId, leaseToken: claim.leaseToken, leaseMs: 5000 })
  assert.equal(hb2.task.revision, 4)
  assert.equal(hb2.runs[0].leaseExpiresAt, t0 + 1400 + 5000)
  clock.advance(100)
  const hb3 = board.heartbeatTask(id, { runId, leaseToken: claim.leaseToken })
  assert.equal(hb3.runs[0].leaseExpiresAt, t0 + 1500 + 5000)
  assert.equal(hb3.task.revision, 5)
  assertPublicViewValid(hb3)
})

test('heartbeatTask rejects bad leases and invalid leaseMs atomically', () => {
  const { board, clock } = makeBoard()
  const id = setupTask(board, { id: 'task_heartbeat_bad' })
  const claim = board.claimTask(id, { actor: AGENT_A, leaseMs: 1000 })
  const runId = claim.task.activeRunId
  const token = claim.leaseToken
  const otherId = setupTask(board, { id: 'task_heartbeat_other' })
  const otherClaim = board.claimTask(otherId, { actor: AGENT_B, leaseMs: 1000 })
  const snapshot = JSON.stringify(board.getTask(id))
  for (const options of [
    {}, { runId }, { leaseToken: token }, { runId, leaseToken: '' }, { runId: '', leaseToken: token },
    { runId, leaseToken: token + 'x' }, { runId, leaseToken: token.slice(0, -1) },
    { runId: 'run_missing', leaseToken: token },
    { runId: otherClaim.task.activeRunId, leaseToken: otherClaim.leaseToken },
    { runId, leaseToken: otherClaim.leaseToken },
    { runId, leaseToken: 123 }, { runId: 123, leaseToken: token },
  ]) {
    expectError(() => board.heartbeatTask(id, options), 'invalid_lease')
  }
  expectError(() => board.heartbeatTask(id, { runId, leaseToken: token, leaseMs: 0 }), 'invalid_input')
  expectError(() => board.heartbeatTask(id, { runId, leaseToken: token, leaseMs: -10 }), 'invalid_input')
  expectError(() => board.heartbeatTask(id, { runId, leaseToken: token, leaseMs: '1000' }), 'invalid_input')
  assert.equal(JSON.stringify(board.getTask(id)), snapshot)
  expectError(() => board.heartbeatTask('task_missing', { runId, leaseToken: token }), 'task_not_found')
  const openId = setupTask(board, { id: 'task_heartbeat_open' })
  expectError(() => board.heartbeatTask(openId, { runId, leaseToken: token }), 'invalid_lease')
  clock.advance(1000)
  expectError(() => board.heartbeatTask(id, { runId, leaseToken: token }), 'invalid_lease')
  const expired = board.getTask(id)
  assert.equal(expired.task.status, 'open')
  assert.equal(expired.task.activeRunId, null)
  assert.equal(expired.task.lastError, 'lease expired')
  assert.equal(expired.runs[0].status, 'expired')
})

test('completeTask validates input, moves task to review and stores result and run fields', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  const id = setupTask(board, { id: 'task_complete' })
  const claim = board.claimTask(id, { actor: AGENT_A, leaseMs: 1000 })
  const runId = claim.task.activeRunId
  clock.advance(100)
  const done = board.completeTask(id, {
    runId,
    leaseToken: claim.leaseToken,
    summary: '  Finished work  ',
    evidence: ['  tests pass  ', 'reviewed'],
    artifacts: [{ path: '  out/report.md  ', label: 'Report' }, { path: 'out/data.json' }],
  })
  assert.equal(done.task.status, 'review')
  assert.notEqual(done.task.status, 'done')
  assert.equal(done.task.activeRunId, null)
  assert.equal(done.task.sessionId, 'agent-a')
  assert.equal(done.task.attempts, 1)
  assert.equal(done.task.revision, 3)
  assert.equal(done.task.updatedAt, t0 + 100)
  assert.deepEqual(done.task.result, {
    summary: 'Finished work',
    evidence: ['tests pass', 'reviewed'],
    artifacts: [{ path: 'out/report.md', label: 'Report' }, { path: 'out/data.json' }],
    completedAt: t0 + 100,
  })
  assert.equal('acceptedAt' in done.task.result, false)
  const run = done.runs[0]
  assert.equal(run.status, 'completed')
  assert.equal(run.endedAt, t0 + 100)
  assert.equal(run.summary, 'Finished work')
  assert.deepEqual(run.evidence, ['tests pass', 'reviewed'])
  assert.deepEqual(run.artifacts, [{ path: 'out/report.md', label: 'Report' }, { path: 'out/data.json' }])
  assert.equal('leaseToken' in run, false)
  assert.equal('leaseMs' in run, false)
  const event = done.events[done.events.length - 1]
  assert.equal(event.type, 'run.completed')
  assert.equal(event.runId, runId)
  assert.deepEqual(event.actor, AGENT_A)
  assert.equal(event.data.runId, runId)
  assert.equal(event.data.summary, 'Finished work')
  assertPublicViewValid(done)
  const minimalId = setupTask(board, { id: 'task_complete_minimal' })
  const minimalClaim = board.claimTask(minimalId, { actor: AGENT_A })
  const minimal = board.completeTask(minimalId, {
    runId: minimalClaim.task.activeRunId, leaseToken: minimalClaim.leaseToken, summary: 'ok',
  })
  assert.deepEqual(minimal.task.result.evidence, [])
  assert.deepEqual(minimal.task.result.artifacts, [])
  assert.deepEqual(minimal.runs[0].evidence, [])
  assert.deepEqual(minimal.runs[0].artifacts, [])
})

test('completeTask rejects bad leases and invalid completion input without side effects', () => {
  const { board, clock } = makeBoard()
  const id = setupTask(board, { id: 'task_complete_bad' })
  const claim = board.claimTask(id, { actor: AGENT_A, leaseMs: 1000 })
  const runId = claim.task.activeRunId
  const token = claim.leaseToken
  const snapshot = JSON.stringify(board.getTask(id))
  const badLeaseOptions = [
    { summary: 'x' },
    { runId, summary: 'x' },
    { leaseToken: token, summary: 'x' },
    { runId, leaseToken: token + 'x', summary: 'x' },
    { runId: 'run_missing', leaseToken: token, summary: 'x' },
    { runId, leaseToken: 123, summary: 'x' },
  ]
  for (const options of badLeaseOptions) {
    expectError(() => board.completeTask(id, options), 'invalid_lease')
  }
  const badInputOptions = [
    { runId, leaseToken: token, summary: 7 },
    { runId, leaseToken: token },
    { runId, leaseToken: token, summary: '' },
    { runId, leaseToken: token, summary: '   ' },
    { runId, leaseToken: token, summary: 's'.repeat(20001) },
    { runId, leaseToken: token, summary: 'ok', evidence: 'not-array' },
    { runId, leaseToken: token, summary: 'ok', evidence: [''] },
    { runId, leaseToken: token, summary: 'ok', evidence: [' ok ', ' '] },
    { runId, leaseToken: token, summary: 'ok', evidence: [7] },
    { runId, leaseToken: token, summary: 'ok', evidence: ['e'.repeat(4001)] },
    { runId, leaseToken: token, summary: 'ok', artifacts: 'not-array' },
    { runId, leaseToken: token, summary: 'ok', artifacts: [{ label: 'missing path' }] },
    { runId, leaseToken: token, summary: 'ok', artifacts: [{ path: '   ' }] },
    { runId, leaseToken: token, summary: 'ok', artifacts: [{ path: 'p', label: 5 }] },
    { runId, leaseToken: token, summary: 'ok', artifacts: [{ path: 'p', extra: true }] },
    { runId, leaseToken: token, summary: 'ok', artifacts: Array.from({ length: 101 }, (_, index) => ({ path: `p${index}` })) },
  ]
  for (const options of badInputOptions) {
    expectError(() => board.completeTask(id, options), 'invalid_input')
  }
  assert.equal(JSON.stringify(board.getTask(id)), snapshot)
  const completed = board.completeTask(id, { runId, leaseToken: token, summary: 'done' })
  assert.equal(completed.task.status, 'review')
  expectError(() => board.completeTask(id, { runId, leaseToken: token, summary: 'again' }), 'invalid_lease')
  const otherId = setupTask(board, { id: 'task_complete_other' })
  const otherClaim = board.claimTask(otherId, { actor: AGENT_B })
  expectError(() => board.completeTask(otherId, { runId, leaseToken: token, summary: 'stolen' }), 'invalid_lease')
  expectError(() => board.completeTask(otherId, { runId: otherClaim.task.activeRunId, leaseToken: token, summary: 'ok' }), 'invalid_lease')
  expectError(() => board.completeTask(otherId, { runId, leaseToken: otherClaim.leaseToken, summary: 'ok' }), 'invalid_lease')
  const expiringId = setupTask(board, { id: 'task_complete_expire' })
  const expiringClaim = board.claimTask(expiringId, { actor: AGENT_A, leaseMs: 50 })
  clock.advance(50)
  expectError(() => board.completeTask(expiringId, {
    runId: expiringClaim.task.activeRunId, leaseToken: expiringClaim.leaseToken, summary: 'too late',
  }), 'invalid_lease')
  const after = board.getTask(expiringId)
  assert.equal(after.task.status, 'open')
  assert.equal(after.task.lastError, 'lease expired')
  assert.equal(after.runs[0].status, 'expired')
})

test('blockTask and unblockTask follow blocked state rules', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  const id = setupTask(board, { id: 'task_block' })
  const claim = board.claimTask(id, { actor: AGENT_A, leaseMs: 1000 })
  const runId = claim.task.activeRunId
  const token = claim.leaseToken
  for (const reason of [undefined, null, '', '   ', 'r'.repeat(4001), 7]) {
    expectError(() => board.blockTask(id, { runId, leaseToken: token, reason }), 'invalid_input')
  }
  expectError(() => board.blockTask(id, { runId, leaseToken: token + 'x', reason: 'x' }), 'invalid_lease')
  expectError(() => board.blockTask(id, { reason: 'x' }), 'invalid_lease')
  clock.advance(10)
  const blocked = board.blockTask(id, { runId, leaseToken: token, reason: '  need clarification  ' })
  assert.equal(blocked.task.status, 'blocked')
  assert.equal(blocked.task.activeRunId, null)
  assert.equal(blocked.task.lastError, 'need clarification')
  assert.equal(blocked.task.revision, 3)
  assert.equal(blocked.task.updatedAt, t0 + 10)
  assert.equal(blocked.runs[0].status, 'blocked')
  assert.equal(blocked.runs[0].endedAt, t0 + 10)
  assert.equal(blocked.runs[0].reason, 'need clarification')
  const event = blocked.events[blocked.events.length - 1]
  assert.equal(event.type, 'run.blocked')
  assert.equal(event.runId, runId)
  assert.equal(event.data.reason, 'need clarification')
  assert.deepEqual(event.actor, AGENT_A)
  assertPublicViewValid(blocked)
  expectError(() => board.blockTask(id, { runId, leaseToken: token, reason: 'again' }), 'invalid_lease')
  expectError(() => board.unblockTask(id, { actor: AGENT_A }), 'forbidden')
  expectError(() => board.unblockTask(id, { actor: SYSTEM_ACTOR }), 'forbidden')
  expectError(() => board.unblockTask(id, { actor: HUMAN, expectedRevision: 2 }), 'revision_conflict')
  expectError(() => board.unblockTask(id, { actor: HUMAN, expectedRevision: '3' }), 'invalid_input')
  assert.equal(board.getTask(id).task.status, 'blocked')
  clock.advance(5)
  const unblocked = board.unblockTask(id, { actor: HUMAN, expectedRevision: 3 })
  assert.equal(unblocked.task.status, 'open')
  assert.equal(unblocked.task.lastError, null)
  assert.equal(unblocked.task.revision, 4)
  assert.equal(unblocked.task.updatedAt, t0 + 15)
  const unblockEvent = unblocked.events[unblocked.events.length - 1]
  assert.equal(unblockEvent.type, 'task.unblocked')
  assert.deepEqual(unblockEvent.actor, HUMAN)
  assert.equal(unblockEvent.at, t0 + 15)
  expectError(() => board.unblockTask(id, { actor: HUMAN }), 'task_not_blocked')
  const openId = setupTask(board, { id: 'task_unblock_open' })
  expectError(() => board.unblockTask(openId, { actor: HUMAN }), 'task_not_blocked')
  const reviewId = setupTask(board, { id: 'task_unblock_review' })
  toReview(board, reviewId)
  expectError(() => board.unblockTask(reviewId, { actor: HUMAN }), 'task_not_blocked')
  const doneId = setupTask(board, { id: 'task_unblock_done' })
  toDone(board, doneId)
  expectError(() => board.unblockTask(doneId, { actor: HUMAN }), 'task_not_blocked')
  expectError(() => board.unblockTask('task_missing', { actor: HUMAN }), 'task_not_found')
  const reclaimed = board.claimTask(id, { actor: AGENT_B })
  assert.equal(reclaimed.task.attempts, 2)
  assert.equal(reclaimed.task.status, 'in_progress')
})

test('blockTask stores an optional structured question on the run and event', () => {
  const { board } = makeBoard()
  const id = setupTask(board, { id: 'task_block_question' })
  const claim = board.claimTask(id, { actor: AGENT_A })
  const question = {
    text: 'Which API should this use?',
    options: [
      { label: 'Keep REST', tradeoff: 'Smaller change, less flexible' },
      { label: 'Switch to RPC', tradeoff: 'More work, clearer contract' },
    ],
    recommended: 'Keep REST',
  }
  expectError(() => board.blockTask(id, {
    runId: claim.task.activeRunId,
    leaseToken: claim.leaseToken,
    reason: 'need a decision',
    question: { text: 'Which API?', options: [] },
  }), 'invalid_input')
  expectError(() => board.blockTask(id, {
    runId: claim.task.activeRunId,
    leaseToken: claim.leaseToken,
    reason: 'need a decision',
    question: { ...question, recommended: 'Missing' },
  }), 'invalid_input')
  const blocked = board.blockTask(id, {
    runId: claim.task.activeRunId,
    leaseToken: claim.leaseToken,
    reason: 'need a decision',
    question,
  })
  assert.equal(blocked.task.status, 'blocked')
  assert.deepEqual(blocked.runs[0].question, question)
  assert.deepEqual(blocked.events.at(-1).data.question, question)
  assert.equal(validateRun(blocked.runs[0]).ok, true)
  assertPublicViewValid(blocked)
})

test('failTask returns task to open with lastError; re-claim clears result and lastError', () => {
  const { board, clock } = makeBoard()
  const id = setupTask(board, { id: 'task_fail' })
  const claim = board.claimTask(id, { actor: AGENT_A })
  const runId = claim.task.activeRunId
  const token = claim.leaseToken
  for (const error of [undefined, null, '', '  ', 'e'.repeat(4001), 7]) {
    expectError(() => board.failTask(id, { runId, leaseToken: token, error }), 'invalid_input')
  }
  expectError(() => board.failTask(id, { runId: 'run_x', leaseToken: token, error: 'boom' }), 'invalid_lease')
  expectError(() => board.failTask(id, { runId, leaseToken: token + 'x', error: 'boom' }), 'invalid_lease')
  clock.advance(20)
  const failed = board.failTask(id, { runId, leaseToken: token, error: '  tool crashed  ' })
  assert.equal(failed.task.status, 'open')
  assert.equal(failed.task.activeRunId, null)
  assert.equal(failed.task.lastError, 'tool crashed')
  assert.equal(failed.task.revision, 3)
  assert.equal(failed.runs[0].status, 'failed')
  assert.equal(failed.runs[0].endedAt, clock.peek())
  assert.equal(failed.runs[0].error, 'tool crashed')
  const event = failed.events[failed.events.length - 1]
  assert.equal(event.type, 'run.failed')
  assert.equal(event.data.error, 'tool crashed')
  assert.equal(event.runId, runId)
  expectError(() => board.failTask(id, { runId, leaseToken: token, error: 'again' }), 'invalid_lease')
  const second = board.claimTask(id, { actor: AGENT_B })
  assert.equal(second.task.attempts, 2)
  assert.equal(second.task.lastError, null)
  assert.equal(second.task.result, null)
  assert.equal(second.task.sessionId, 'agent-b')
  assert.equal(second.runs.length, 2)
  assert.equal(second.runs[0].status, 'failed')
  assert.equal(second.runs[1].status, 'running')
  expectError(() => board.completeTask(id, { runId, leaseToken: token, summary: 'stale' }), 'invalid_lease')
  const completed = board.completeTask(id, {
    runId: second.task.activeRunId, leaseToken: second.leaseToken, summary: 'second try',
  })
  assert.equal(completed.task.status, 'review')
  assert.equal(completed.task.attempts, 2)
})

test('acceptTask is human-only, review-only, records acceptance and CAS', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  const id = setupTask(board, { id: 'task_accept' })
  expectError(() => board.acceptTask(id, { actor: HUMAN }), 'task_not_in_review')
  expectError(() => board.acceptTask(id, { actor: AGENT_A }), 'forbidden')
  const review = toReview(board, id)
  assert.equal(review.view.task.status, 'review')
  assert.equal(review.view.task.revision, 3)
  expectError(() => board.acceptTask(id, { actor: AGENT_A }), 'forbidden')
  expectError(() => board.acceptTask(id, { actor: SYSTEM_ACTOR }), 'forbidden')
  expectError(() => board.acceptTask(id, {}), 'invalid_input')
  expectError(() => board.acceptTask(id, { actor: HUMAN, expectedRevision: 2 }), 'revision_conflict')
  expectError(() => board.acceptTask(id, { actor: HUMAN, expectedRevision: 0 }), 'invalid_input')
  assert.equal(board.getTask(id).task.status, 'review')
  clock.advance(100)
  const accepted = board.acceptTask(id, { actor: HUMAN, expectedRevision: 3 })
  assert.equal(accepted.task.status, 'done')
  assert.equal(accepted.task.revision, 4)
  assert.equal(accepted.task.updatedAt, t0 + 100)
  assert.equal(accepted.task.result.acceptedAt, t0 + 100)
  assert.deepEqual(accepted.task.result.acceptedBy, HUMAN)
  assert.equal(accepted.task.result.summary, 'done')
  assert.equal(accepted.task.result.completedAt, t0)
  assert.deepEqual(accepted.task.result.evidence, [])
  assert.deepEqual(accepted.task.result.artifacts, [])
  const event = accepted.events[accepted.events.length - 1]
  assert.equal(event.type, 'task.accepted')
  assert.deepEqual(event.actor, HUMAN)
  assert.equal(event.at, t0 + 100)
  assert.equal(accepted.runs[0].status, 'completed')
  assertPublicViewValid(accepted)
  expectError(() => board.acceptTask(id, { actor: HUMAN }), 'task_not_in_review')
  expectError(() => board.acceptTask(id, { actor: AGENT_A }), 'forbidden')
  expectError(() => board.acceptTask('task_missing', { actor: HUMAN }), 'task_not_found')
  const blockedId = setupTask(board, { id: 'task_accept_blocked' })
  const blockedClaim = board.claimTask(blockedId, { actor: AGENT_A })
  board.blockTask(blockedId, { runId: blockedClaim.task.activeRunId, leaseToken: blockedClaim.leaseToken, reason: 'blocked' })
  expectError(() => board.acceptTask(blockedId, { actor: HUMAN }), 'task_not_in_review')
  const activeId = setupTask(board, { id: 'task_accept_active' })
  board.claimTask(activeId, { actor: AGENT_A })
  expectError(() => board.acceptTask(activeId, { actor: HUMAN }), 'task_not_in_review')
  const cancelledId = setupTask(board, { id: 'task_accept_cancelled' })
  board.cancelTask(cancelledId, { actor: HUMAN })
  expectError(() => board.acceptTask(cancelledId, { actor: HUMAN }), 'task_not_in_review')
})

test('rejectTask allows human or system, is review-only, defaults reason, preserves result and CAS', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  const id = setupTask(board, { id: 'task_reject' })
  toReview(board, id)
  expectError(() => board.rejectTask(id, { actor: AGENT_A }), 'forbidden')
  expectError(() => board.rejectTask(id, {}), 'invalid_input')
  expectError(() => board.rejectTask(id, { actor: HUMAN, expectedRevision: 2 }), 'revision_conflict')
  for (const reason of ['', '   ', 'r'.repeat(4001), 7, null]) {
    expectError(() => board.rejectTask(id, { actor: HUMAN, reason }), 'invalid_input')
  }
  assert.equal(board.getTask(id).task.status, 'review')
  clock.advance(10)
  const rejected = board.rejectTask(id, { actor: HUMAN, expectedRevision: 3 })
  assert.equal(rejected.task.status, 'open')
  assert.equal(rejected.task.revision, 4)
  assert.equal(rejected.task.updatedAt, t0 + 10)
  assert.equal(rejected.task.result.summary, 'done')
  assert.equal(rejected.task.result.rejectionReason, 'changes requested')
  assert.equal(rejected.task.result.completedAt, t0)
  assert.equal('acceptedAt' in rejected.task.result, false)
  const event = rejected.events[rejected.events.length - 1]
  assert.equal(event.type, 'task.rejected')
  assert.deepEqual(event.actor, HUMAN)
  assert.equal(event.data.reason, 'changes requested')
  assertPublicViewValid(rejected)
  expectError(() => board.rejectTask(id, { actor: HUMAN }), 'task_not_in_review')
  const reclaimed = board.claimTask(id, { actor: AGENT_A })
  assert.equal(reclaimed.task.result, null)
  assert.equal(reclaimed.task.attempts, 2)
  assert.equal(reclaimed.task.status, 'in_progress')
  const second = board.completeTask(id, {
    runId: reclaimed.task.activeRunId, leaseToken: reclaimed.leaseToken, summary: 'fixed',
  })
  const explicit = board.rejectTask(id, { actor: HUMAN, reason: '  still missing tests  ' })
  assert.equal(explicit.task.result.rejectionReason, 'still missing tests')
  assert.equal(second.task.status, 'review')
  const openId = setupTask(board, { id: 'task_reject_open' })
  expectError(() => board.rejectTask(openId, { actor: HUMAN }), 'task_not_in_review')
  const doneId = setupTask(board, { id: 'task_reject_done' })
  toDone(board, doneId)
  expectError(() => board.rejectTask(doneId, { actor: HUMAN }), 'task_not_in_review')
  const systemId = setupTask(board, { id: 'task_reject_system' })
  toReview(board, systemId)
  const systemRejected = board.rejectTask(systemId, { actor: SYSTEM_ACTOR, reason: 'agent review failed' })
  assert.equal(systemRejected.task.status, 'open')
  assert.deepEqual(systemRejected.events.at(-1).actor, SYSTEM_ACTOR)
  expectError(() => board.acceptTask(systemId, { actor: SYSTEM_ACTOR }), 'forbidden')
})

test('cancelTask cancels active runs, enforces terminal states and CAS', () => {
  const { board, clock } = makeBoard()
  const t0 = clock.peek()
  const openId = setupTask(board, { id: 'task_cancel_open' })
  const cancelledOpen = board.cancelTask(openId, { actor: HUMAN })
  assert.equal(cancelledOpen.task.status, 'cancelled')
  assert.equal(cancelledOpen.task.revision, 2)
  const openEvent = cancelledOpen.events[cancelledOpen.events.length - 1]
  assert.equal(openEvent.type, 'task.cancelled')
  assert.equal(openEvent.data.reason, 'cancelled')
  assert.deepEqual(openEvent.actor, HUMAN)
  assert.equal('runId' in openEvent, false)
  expectError(() => board.cancelTask(openId, { actor: HUMAN }), 'invalid_state')
  const explicitId = setupTask(board, { id: 'task_cancel_reason' })
  const explicit = board.cancelTask(explicitId, { actor: HUMAN, reason: '  duplicate  ' })
  assert.equal(explicit.events[explicit.events.length - 1].data.reason, 'duplicate')
  const blockedId = setupTask(board, { id: 'task_cancel_blocked' })
  const blockedClaim = board.claimTask(blockedId, { actor: AGENT_A })
  board.blockTask(blockedId, { runId: blockedClaim.task.activeRunId, leaseToken: blockedClaim.leaseToken, reason: 'wait' })
  expectError(() => board.cancelTask(blockedId, { actor: AGENT_A }), 'forbidden')
  expectError(() => board.cancelTask(blockedId, { actor: SYSTEM_ACTOR }), 'forbidden')
  expectError(() => board.cancelTask(blockedId, { actor: HUMAN, reason: '' }), 'invalid_input')
  expectError(() => board.cancelTask(blockedId, { actor: HUMAN, reason: 'r'.repeat(4001) }), 'invalid_input')
  expectError(() => board.cancelTask(blockedId, { actor: HUMAN, expectedRevision: 99 }), 'revision_conflict')
  assert.equal(board.getTask(blockedId).task.status, 'blocked')
  const cancelledBlocked = board.cancelTask(blockedId, { actor: HUMAN, expectedRevision: 3 })
  assert.equal(cancelledBlocked.task.status, 'cancelled')
  assert.equal(cancelledBlocked.task.revision, 4)
  const activeId = setupTask(board, { id: 'task_cancel_active' })
  const activeClaim = board.claimTask(activeId, { actor: AGENT_A, leaseMs: 5000 })
  const runId = activeClaim.task.activeRunId
  clock.advance(10)
  const cancelledActive = board.cancelTask(activeId, { actor: HUMAN, reason: '  no longer needed  ', expectedRevision: 2 })
  assert.equal(cancelledActive.task.status, 'cancelled')
  assert.equal(cancelledActive.task.activeRunId, null)
  assert.equal(cancelledActive.task.revision, 3)
  assert.equal(cancelledActive.runs[0].status, 'cancelled')
  assert.equal(cancelledActive.runs[0].endedAt, t0 + 10)
  assert.equal(cancelledActive.runs[0].reason, 'no longer needed')
  const cancelEvent = cancelledActive.events[cancelledActive.events.length - 1]
  assert.equal(cancelEvent.type, 'task.cancelled')
  assert.equal(cancelEvent.runId, runId)
  assert.equal(cancelEvent.data.reason, 'no longer needed')
  assert.equal(cancelEvent.data.runId, runId)
  assert.equal('leaseToken' in cancelledActive.runs[0], false)
  assertPublicViewValid(cancelledActive)
  expectError(() => board.heartbeatTask(activeId, { runId, leaseToken: activeClaim.leaseToken }), 'invalid_lease')
  expectError(() => board.completeTask(activeId, { runId, leaseToken: activeClaim.leaseToken, summary: 'late' }), 'invalid_lease')
  const reviewId = setupTask(board, { id: 'task_cancel_review' })
  toReview(board, reviewId)
  const cancelledReview = board.cancelTask(reviewId, { actor: HUMAN })
  assert.equal(cancelledReview.task.status, 'cancelled')
  assert.equal(cancelledReview.task.result.summary, 'done')
  assert.equal(cancelledReview.runs[0].status, 'completed')
  expectError(() => board.acceptTask(reviewId, { actor: HUMAN }), 'task_not_in_review')
  const doneId = setupTask(board, { id: 'task_cancel_done' })
  toDone(board, doneId)
  expectError(() => board.cancelTask(doneId, { actor: HUMAN }), 'invalid_state')
  const finalId = setupTask(board, { id: 'task_cancel_final' })
  expectError(() => board.cancelTask(finalId, { actor: HUMAN, expectedRevision: 2 }), 'revision_conflict')
  assert.equal(board.getTask(finalId).task.revision, 1)
  expectError(() => board.cancelTask(finalId, { actor: HUMAN, expectedRevision: 0 }), 'invalid_input')
  const finalCancelled = board.cancelTask(finalId, { actor: HUMAN, expectedRevision: 1 })
  assert.equal(finalCancelled.task.revision, 2)
  expectError(() => board.cancelTask('task_missing', { actor: HUMAN }), 'task_not_found')
})

test('full lifecycle increments revision once per mutation and emits one event per mutation', () => {
  const { board, clock } = makeBoard()
  const id = setupTask(board, { id: 'task_lifecycle' })
  board.assignTask(id, { actor: HUMAN, assignee: { kind: 'agent', id: 'agent-a' } })
  const claim = board.claimTask(id, { actor: AGENT_A })
  const runId = claim.task.activeRunId
  board.heartbeatTask(id, { runId, leaseToken: claim.leaseToken })
  board.commentTask(id, { actor: HUMAN, body: 'progress?' })
  const completed = board.completeTask(id, { runId, leaseToken: claim.leaseToken, summary: 'done' })
  assert.equal(completed.task.revision, 6)
  const rejected = board.rejectTask(id, { actor: HUMAN, reason: 'redo' })
  assert.equal(rejected.task.revision, 7)
  const secondClaim = board.claimTask(id, { actor: AGENT_A })
  assert.equal(secondClaim.task.revision, 8)
  assert.equal(secondClaim.task.attempts, 2)
  const secondComplete = board.completeTask(id, {
    runId: secondClaim.task.activeRunId, leaseToken: secondClaim.leaseToken, summary: 'fixed',
  })
  assert.equal(secondComplete.task.revision, 9)
  const accepted = board.acceptTask(id, { actor: HUMAN })
  assert.equal(accepted.task.revision, 10)
  assert.equal(accepted.runs.length, 2)
  assert.deepEqual(accepted.runs.map((run) => run.status), ['completed', 'completed'])
  assert.deepEqual(accepted.events.map((event) => event.type), [
    'task.created', 'task.assigned', 'task.claimed', 'run.heartbeat', 'task.commented',
    'run.completed', 'task.rejected', 'task.claimed', 'run.completed', 'task.accepted',
  ])
  assert.deepEqual(accepted.events.map((event) => event.seq), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.deepEqual(accepted.events.map((event) => event.id), [
    'evt_1', 'evt_2', 'evt_3', 'evt_4', 'evt_5', 'evt_6', 'evt_7', 'evt_8', 'evt_9', 'evt_10',
  ])
  assert.equal(accepted.task.updatedAt, clock.peek())
  assertPublicViewValid(accepted)
})
