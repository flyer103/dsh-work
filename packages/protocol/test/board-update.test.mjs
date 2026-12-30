import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateUpdateInput, validateEvent } from '../src/index.js'
import {
  makeBoard, expectError, HUMAN, AGENT_A, assertPublicViewValid,
} from './helpers.mjs'

test('updateTask partially updates content, workspace and dependencies with task.updated', () => {
  const { board, clock } = makeBoard()
  const blocker = board.createTask({ title: 'Blocker' }, { actor: HUMAN }).task
  const created = board.createTask({ title: 'Before', description: 'old', priority: 'low' }, { actor: HUMAN })
  clock.advance(5)
  const updated = board.updateTask(created.task.id, {
    actor: HUMAN,
    title: '  After  ',
    description: 'new',
    priority: 'urgent',
    workspace: { workspaceId: 'ws', cwd: '/tmp/ws' },
    blockedBy: [blocker.id],
  })
  assertPublicViewValid(updated)
  assert.equal(updated.task.title, 'After')
  assert.equal(updated.task.description, 'new')
  assert.equal(updated.task.priority, 'urgent')
  assert.deepEqual(updated.task.workspace, { workspaceId: 'ws', cwd: '/tmp/ws' })
  assert.deepEqual(updated.task.blockedBy, [blocker.id])
  assert.equal(updated.task.revision, 2)
  assert.equal(updated.task.updatedAt, clock.peek())
  const event = updated.events[updated.events.length - 1]
  assert.equal(event.type, 'task.updated')
  assert.deepEqual(event.actor, HUMAN)
  assert.equal(event.data.changes.title, 'After')
  assert.equal(event.data.changes.priority, 'urgent')
  assert.equal(validateEvent(event).ok, true)

  const partial = board.updateTask(created.task.id, { actor: HUMAN, priority: 'high' })
  assert.equal(partial.task.title, 'After')
  assert.equal(partial.task.description, 'new')
  assert.equal(partial.task.priority, 'high')
  assert.deepEqual(partial.task.blockedBy, [blocker.id])
  assert.equal(partial.task.revision, 3)

  const cleared = board.updateTask(created.task.id, { actor: HUMAN, workspace: null, blockedBy: [] })
  assert.equal(cleared.task.workspace, null)
  assert.deepEqual(cleared.task.blockedBy, [])
  assert.equal(cleared.task.revision, 4)
})

test('updateTask validates fields, actors, state, cycles and expectedRevision', () => {
  const { board } = makeBoard()
  const blocker = board.createTask({ title: 'Blocker' }, { actor: HUMAN }).task
  const task = board.createTask({ title: 'Target' }, { actor: HUMAN }).task
  for (const bad of [
    {}, { status: 'done' }, { title: '' }, { title: '   ' }, { title: 't'.repeat(201) }, { title: 5 },
    { description: 5 }, { description: 'd'.repeat(20001) }, { priority: 'critical' },
    { blockedBy: 'task_a' }, { blockedBy: [5] }, { blockedBy: [blocker.id, blocker.id] },
    { blockedBy: ['task_missing_update'] }, { blockedBy: [task.id] },
    { workspace: { cwd: 5 } }, { workspace: { other: 'x' } },
  ]) {
    expectError(() => board.updateTask(task.id, { actor: HUMAN, ...bad }), 'invalid_input')
  }
  expectError(() => board.updateTask(task.id, { title: 'No actor' }), 'invalid_input')
  expectError(() => board.updateTask(task.id, { actor: { kind: 'robot', id: 'r' }, title: 'Bad' }), 'invalid_input')
  expectError(() => board.updateTask(task.id, { actor: AGENT_A, title: 'Agent' }), 'forbidden')
  expectError(() => board.updateTask(task.id, { actor: { kind: 'system', id: 's' }, title: 'System' }), 'forbidden')
  expectError(() => board.updateTask('task_missing_update', { actor: HUMAN, title: 'Missing' }), 'task_not_found')

  const cycleA = board.createTask({ title: 'Cycle A' }, { actor: HUMAN }).task
  const cycleB = board.createTask({ title: 'Cycle B', blockedBy: [cycleA.id] }, { actor: HUMAN }).task
  expectError(() => board.updateTask(cycleA.id, { actor: HUMAN, blockedBy: [cycleB.id] }), 'invalid_input')

  const before = board.getTask(task.id)
  expectError(() => board.updateTask(task.id, { actor: HUMAN, title: 'Stale', expectedRevision: 99 }), 'revision_conflict')
  const after = board.getTask(task.id)
  assert.equal(after.task.revision, before.task.revision)
  assert.equal(after.task.title, 'Target')
  assert.equal(after.events.length, before.events.length)
  const cas = board.updateTask(task.id, { actor: HUMAN, title: 'CAS', expectedRevision: before.task.revision })
  assert.equal(cas.task.title, 'CAS')
  assert.equal(cas.task.revision, before.task.revision + 1)

  const active = board.createTask({ title: 'Active' }, { actor: HUMAN }).task
  const claim = board.claimTask(active.id, { actor: AGENT_A })
  const activeUpdated = board.updateTask(active.id, { actor: HUMAN, title: 'Active updated' })
  assert.equal(activeUpdated.task.status, 'in_progress')
  assert.equal(activeUpdated.task.activeRunId, claim.task.activeRunId)
  board.completeTask(active.id, { runId: claim.task.activeRunId, leaseToken: claim.leaseToken, summary: 'done' })
  const reviewUpdated = board.updateTask(active.id, { actor: HUMAN, description: 'Review updated' })
  assert.equal(reviewUpdated.task.status, 'review')
  board.acceptTask(active.id, { actor: HUMAN })
  expectError(() => board.updateTask(active.id, { actor: HUMAN, title: 'Done edit' }), 'invalid_state')

  const cancelled = board.createTask({ title: 'Cancelled' }, { actor: HUMAN }).task
  board.cancelTask(cancelled.id, { actor: HUMAN })
  expectError(() => board.updateTask(cancelled.id, { actor: HUMAN, title: 'Cancelled edit' }), 'invalid_state')
})

test('validateUpdateInput accepts partial valid fields and rejects malformed input', () => {
  for (const input of [
    { title: 'x' }, { description: '' }, { priority: 'low' }, { workspace: null },
    { workspace: {} }, { blockedBy: [] }, { blockedBy: ['task_a', 'task_b'] },
    { title: '  padded  ', description: 'd'.repeat(20000), priority: 'urgent', workspace: { cwd: '/x' }, blockedBy: ['a'] },
  ]) {
    assert.equal(validateUpdateInput(input).ok, true, JSON.stringify(input))
  }
  for (const input of [
    null, [], {}, { status: 'open' }, { title: '' }, { title: '   ' }, { title: 'a'.repeat(201) },
    { title: 5 }, { description: 5 }, { description: 'd'.repeat(20001) }, { priority: 'critical' },
    { blockedBy: 'a' }, { blockedBy: [5] }, { blockedBy: ['a', 'a'] }, { workspace: { cwd: 5 } },
    { workspace: { other: 'x' } }, { actor: HUMAN },
  ]) {
    assert.equal(validateUpdateInput(input).ok, false, JSON.stringify(input))
  }
})
