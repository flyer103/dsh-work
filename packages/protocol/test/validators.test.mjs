import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  validateActor,
  validateAssignee,
  validateWorkspace,
  validateResult,
  validateTask,
  validateRun,
  validateQuestion,
  validateEvent,
  validateCreateInput,
} from '../src/index.js'
import { makeBoard, HUMAN, AGENT_A } from './helpers.mjs'

function shape(result) {
  assert.equal(typeof result.ok, 'boolean')
  assert.ok(Array.isArray(result.errors))
  if (result.ok) assert.equal(result.errors.length, 0)
  else {
    assert.ok(result.errors.length > 0)
    for (const error of result.errors) {
      assert.equal(typeof error.path, 'string')
      assert.equal(typeof error.message, 'string')
    }
  }
  return result
}

function validFixtures() {
  const { board, clock } = makeBoard()
  const created = board.createTask(
    { id: 'task_valid', title: 'Valid task', description: 'desc', priority: 'high', workspace: { workspaceId: 'ws', cwd: '/tmp' } },
    { actor: HUMAN },
  )
  const claim = board.claimTask('task_valid', { actor: AGENT_A, leaseMs: 1000 })
  const run = claim.runs[0]
  const heartbeat = board.heartbeatTask('task_valid', {
    runId: run.id, leaseToken: claim.leaseToken, leaseMs: 2000,
  })
  const completed = board.completeTask('task_valid', {
    runId: run.id,
    leaseToken: claim.leaseToken,
    summary: 'summary',
    evidence: ['tests pass'],
    artifacts: [{ path: 'out/report.md', label: 'Report' }],
  })
  return { board, clock, created: created.task, claim, run, heartbeat, completed }
}

test('validators accept canonical board output', () => {
  const { created, claim, run, heartbeat, completed } = validFixtures()
  assert.equal(shape(validateTask(created)).ok, true)
  assert.equal(shape(validateTask(completed.task)).ok, true)
  assert.equal(shape(validateRun(run)).ok, true)
  assert.equal(shape(validateRun(completed.runs[0])).ok, true)
  for (const event of heartbeat.events) assert.equal(shape(validateEvent(event)).ok, true)
  for (const event of completed.events) assert.equal(shape(validateEvent(event)).ok, true)
  const accepted = claim.task.id && completed.task.id
  assert.equal(typeof accepted, 'string')
})

test('validateActor covers kinds, agent id requirement and extra keys', () => {
  assert.equal(shape(validateActor({ kind: 'human' })).ok, true)
  assert.equal(shape(validateActor({ kind: 'human', id: 'h1', name: 'H' })).ok, true)
  assert.equal(shape(validateActor({ kind: 'agent', id: 'a1' })).ok, true)
  assert.equal(shape(validateActor({ kind: 'system', id: 'lease-sweep' })).ok, true)
  assert.equal(shape(validateActor({ kind: 'agent' })).ok, false)
  assert.equal(shape(validateActor({ kind: 'agent', id: '' })).ok, false)
  assert.equal(shape(validateActor({ kind: 'robot', id: 'r' })).ok, false)
  assert.equal(shape(validateActor({ kind: 'human', id: 7 })).ok, false)
  assert.equal(shape(validateActor({ kind: 'human', name: '' })).ok, false)
  assert.equal(shape(validateActor({ kind: 'human', extra: true })).ok, false)
  for (const value of [undefined, null, 'human', 42, [], { }]) {
    assert.equal(shape(validateActor(value)).ok, false)
  }
})

test('validateAssignee enforces unassigned shape and id/name requirement', () => {
  assert.equal(shape(validateAssignee({ kind: 'unassigned' })).ok, true)
  assert.equal(shape(validateAssignee({ kind: 'unassigned', id: 'x' })).ok, false)
  assert.equal(shape(validateAssignee({ kind: 'agent', id: 'a1' })).ok, true)
  assert.equal(shape(validateAssignee({ kind: 'agent', name: 'A' })).ok, true)
  assert.equal(shape(validateAssignee({ kind: 'session', id: 's1' })).ok, true)
  assert.equal(shape(validateAssignee({ kind: 'human', id: 'h1' })).ok, true)
  assert.equal(shape(validateAssignee({ kind: 'agent' })).ok, false)
  assert.equal(shape(validateAssignee({ kind: 'agent', id: '' })).ok, false)
  assert.equal(shape(validateAssignee({ kind: 'bot', id: 'x' })).ok, false)
  assert.equal(shape(validateAssignee({ kind: 'agent', id: 'a', extra: 1 })).ok, false)
  assert.equal(shape(validateAssignee(null)).ok, false)
})

test('validateWorkspace accepts null or string fields only', () => {
  assert.equal(shape(validateWorkspace(null)).ok, true)
  assert.equal(shape(validateWorkspace({})).ok, true)
  assert.equal(shape(validateWorkspace({ workspaceId: 'w', cwd: '/repo' })).ok, true)
  assert.equal(shape(validateWorkspace({ workspaceId: 1 })).ok, false)
  assert.equal(shape(validateWorkspace({ cwd: [] })).ok, false)
  assert.equal(shape(validateWorkspace({ other: 'x' })).ok, false)
  assert.equal(shape(validateWorkspace(undefined)).ok, false)
  assert.equal(shape(validateWorkspace('ws')).ok, false)
})

test('validateResult accepts null and complete result shapes', () => {
  assert.equal(shape(validateResult(null)).ok, true)
  const base = { summary: 'ok', evidence: ['a'], artifacts: [{ path: 'p' }], completedAt: 10 }
  assert.equal(shape(validateResult(base)).ok, true)
  assert.equal(shape(validateResult({ ...base, acceptedAt: 11, acceptedBy: HUMAN })).ok, true)
  assert.equal(shape(validateResult({ ...base, rejectionReason: 'redo' })).ok, true)
  assert.equal(shape(validateResult({ ...base, summary: '' })).ok, false)
  assert.equal(shape(validateResult({ ...base, completedAt: -1 })).ok, false)
  assert.equal(shape(validateResult({ ...base, evidence: ['', 'ok'] })).ok, false)
  assert.equal(shape(validateResult({ ...base, artifacts: [{ label: 'no path' }] })).ok, false)
  assert.equal(shape(validateResult({ ...base, artifacts: Array.from({ length: 101 }, (_, i) => ({ path: `p${i}` })) })).ok, false)
  assert.equal(shape(validateResult({ ...base, acceptedBy: { kind: 'agent' } })).ok, false)
  assert.equal(shape(validateResult({ ...base, extra: 1 })).ok, false)
  assert.equal(shape(validateResult({ evidence: [], artifacts: [], completedAt: 1 })).ok, false)
})

test('validateTask rejects missing fields, secrets and malformed values', () => {
  const { created } = validFixtures()
  assert.equal(shape(validateTask({ ...created, status: 'nope' })).ok, false)
  assert.equal(shape(validateTask({ ...created, priority: 'critical' })).ok, false)
  assert.equal(shape(validateTask({ ...created, title: ' padded ' })).ok, false)
  assert.equal(shape(validateTask({ ...created, title: '   ' })).ok, false)
  assert.equal(shape(validateTask({ ...created, description: 'x'.repeat(20001) })).ok, false)
  assert.equal(shape(validateTask({ ...created, blockedBy: ['a', 'a'] })).ok, false)
  assert.equal(shape(validateTask({ ...created, blockedBy: ['' ] })).ok, false)
  assert.equal(shape(validateTask({ ...created, revision: 0 })).ok, false)
  assert.equal(shape(validateTask({ ...created, attempts: -1 })).ok, false)
  assert.equal(shape(validateTask({ ...created, createdBy: { kind: 'agent' } })).ok, false)
  assert.equal(shape(validateTask({ ...created, lastError: '' })).ok, false)
  assert.equal(shape(validateTask({ ...created, leaseToken: 'secret' })).ok, false)
  const { id, ...missingId } = created
  assert.equal(shape(validateTask(missingId)).ok, false)
  assert.equal(id.length > 0, true)
  for (const value of [undefined, null, [], 'task']) {
    assert.equal(shape(validateTask(value)).ok, false)
  }
})

test('validateRun rejects secrets and malformed fields', () => {
  const { run } = validFixtures()
  assert.equal(shape(validateRun({ ...run, leaseToken: 'secret' })).ok, false)
  assert.equal(shape(validateRun({ ...run, leaseMs: 1000 })).ok, false)
  assert.equal(shape(validateRun({ ...run, status: 'paused' })).ok, false)
  assert.equal(shape(validateRun({ ...run, actor: { kind: 'human', id: 'h1' } })).ok, false)
  assert.equal(shape(validateRun({ ...run, sessionId: null })).ok, false)
  assert.equal(shape(validateRun({ ...run, startedAt: -1 })).ok, false)
  assert.equal(shape(validateRun({ ...run, endedAt: 'now' })).ok, false)
  assert.equal(shape(validateRun({ ...run, summary: ' padded ' })).ok, false)
  assert.equal(shape(validateRun({ ...run, evidence: [1] })).ok, false)
  assert.equal(shape(validateRun({ ...run, artifacts: [{ label: 'x' }] })).ok, false)
  assert.equal(shape(validateRun({ ...run, error: '' })).ok, false)
  assert.equal(shape(validateRun({ ...run, reason: 'x'.repeat(4001) })).ok, false)
  assert.equal(shape(validateRun({ ...run, extra: true })).ok, false)
  const { leaseExpiresAt, ...missing } = run
  assert.equal(shape(validateRun(missing)).ok, false)
  assert.equal(typeof leaseExpiresAt, 'number')
})

test('validateEvent checks identity, type, runId, actor and data secrecy', () => {
  const { completed } = validFixtures()
  const event = completed.events[0]
  assert.equal(shape(validateEvent(event)).ok, true)
  assert.equal(shape(validateEvent({ ...event, seq: 0 })).ok, false)
  assert.equal(shape(validateEvent({ ...event, seq: 1.5 })).ok, false)
  assert.equal(shape(validateEvent({ ...event, type: 'task.deleted' })).ok, false)
  assert.equal(shape(validateEvent({ ...event, actor: { kind: 'agent' } })).ok, false)
  assert.equal(shape(validateEvent({ ...event, at: -1 })).ok, false)
  assert.equal(shape(validateEvent({ ...event, data: 'text' })).ok, false)
  assert.equal(shape(validateEvent({ ...event, data: { leaseToken: 't' } })).ok, false)
  assert.equal(shape(validateEvent({ ...event, data: { nested: { leaseMs: 5 } } })).ok, false)
  assert.equal(shape(validateEvent({ ...event, data: { nested: [{ leaseToken: 't' }] } })).ok, false)
  assert.equal(shape(validateEvent({ ...event, data: { body: 7 } })).ok, false)
  const runEvent = completed.events.find((item) => item.type === 'task.claimed')
  const { runId, ...withoutRunId } = runEvent
  assert.equal(runId.length > 0, true)
  assert.equal(shape(validateEvent(withoutRunId)).ok, false)
  assert.equal(shape(validateEvent({ ...event, unknown: 1 })).ok, false)
})

test('validateCreateInput covers defaults, explicit id and bounds', () => {
  assert.equal(shape(validateCreateInput({ title: 'Build it' })).ok, true)
  assert.equal(shape(validateCreateInput({
    id: 'task_abc-1.2:3', title: ' Build it ', description: 'x'.repeat(20000), priority: 'urgent',
    blockedBy: ['task_a'], assignee: { kind: 'agent', id: 'agent-a' }, workspace: { cwd: '/tmp', workspaceId: 'w' },
  })).ok, true)
  assert.equal(shape(validateCreateInput({ id: 'a', title: 'x' })).ok, true)
  assert.equal(shape(validateCreateInput({ id: '0', title: 'x' })).ok, true)
  assert.equal(shape(validateCreateInput({ title: 'x' })).ok, true)
  for (const id of ['', '-bad', '.bad', '_bad', ':bad', 'has space', 'é', 'a'.repeat(129), 'a/b', 7, null]) {
    assert.equal(shape(validateCreateInput({ id, title: 'x' })).ok, false, `id ${JSON.stringify(id)} should be invalid`)
  }
  assert.equal(shape(validateCreateInput({ title: 'a'.repeat(128) })).ok, true)
  for (const input of [
    undefined, null, [], 'title', {},
    { title: '' }, { title: '   ' }, { title: 'a'.repeat(201) }, { title: 5 },
    { title: 'x', description: 5 }, { title: 'x', description: 'd'.repeat(20001) },
    { title: 'x', priority: 'critical' },
    { title: 'x', blockedBy: 'task_a' }, { title: 'x', blockedBy: ['a', 'a'] }, { title: 'x', blockedBy: [''] }, { title: 'x', blockedBy: [1] },
    { title: 'x', assignee: { kind: 'agent' } }, { title: 'x', assignee: { kind: 'unassigned', id: 'x' } },
    { title: 'x', workspace: { cwd: 5 } }, { title: 'x', workspace: { unknown: 'x' } },
    { title: 'x', actor: HUMAN }, { title: 'x', status: 'open' },
  ]) {
    assert.equal(shape(validateCreateInput(input)).ok, false, `input ${JSON.stringify(input)} should be invalid`)
  }
})

test('validateQuestion accepts a structured block question and rejects bad shapes', () => {
  const question = {
    text: 'Which API should this use?',
    options: [
      { label: 'Keep REST', tradeoff: 'Smaller change' },
      { label: 'Switch to RPC', tradeoff: 'Clearer contract' },
    ],
    recommended: 'Keep REST',
  }
  assert.equal(shape(validateQuestion(question)).ok, true)
  assert.equal(shape(validateQuestion({ text: 'x', options: [] })).ok, false)
  assert.equal(shape(validateQuestion({ ...question, recommended: 'Other' })).ok, false)
  assert.equal(shape(validateQuestion({ ...question, extra: true })).ok, false)
  const { run } = validFixtures()
  assert.equal(shape(validateRun({ ...run, question })).ok, true)
})

test('validators never throw on hostile input', () => {
  const hostile = [undefined, null, 0, 1, NaN, '', 'x', true, [], [1], {}, { kind: 'agent' }, new Date(0), () => {}]
  for (const value of hostile) {
    for (const validator of [validateActor, validateAssignee, validateWorkspace, validateResult, validateTask, validateRun, validateEvent, validateCreateInput]) {
      shape(validator(value))
    }
  }
  const cyclic = {}
  cyclic.self = cyclic
  shape(validateTask(cyclic))
  shape(validateEvent({ ...validFixtures().completed.events[0], data: cyclic }))
})
