import assert from 'node:assert/strict'
import { createReferenceBoard, validateTask, validateRun, validateEvent } from '../src/index.js'

export const HUMAN = Object.freeze({ kind: 'human', id: 'human-1', name: 'Human One' })
export const HUMAN_TWO = Object.freeze({ kind: 'human', id: 'human-2', name: 'Human Two' })
export const AGENT_A = Object.freeze({ kind: 'agent', id: 'agent-a', name: 'Agent A' })
export const AGENT_B = Object.freeze({ kind: 'agent', id: 'agent-b', name: 'Agent B' })
export const SYSTEM_ACTOR = Object.freeze({ kind: 'system', id: 'sys-1', name: 'System One' })

export function makeClock(start = 1700000000000) {
  let time = start
  const fn = () => time
  fn.advance = (ms) => { time += ms }
  fn.set = (value) => { time = value }
  fn.peek = () => time
  return fn
}

export function makeBoard(options = {}) {
  const clock = makeClock(options.start === undefined ? 1700000000000 : options.start)
  const defaultLeaseMs = options.defaultLeaseMs === undefined ? 300000 : options.defaultLeaseMs
  const board = createReferenceBoard({ now: clock, defaultLeaseMs })
  return { board, clock }
}

export function expectError(fn, code) {
  assert.throws(fn, (err) => {
    assert.equal(err.code, code, `expected error code ${code}, got ${err.code} (${err.message})`)
    assert.equal(typeof err.message, 'string')
    return true
  })
}

export function createTask(board, input = {}, actor = HUMAN) {
  return board.createTask({ title: 'Test task', ...input }, { actor })
}

export function claimAndComplete(board, taskId, actor = AGENT_A, options = {}) {
  const claim = board.claimTask(taskId, { actor, ...options })
  const runId = claim.task.activeRunId
  const view = board.completeTask(taskId, {
    runId,
    leaseToken: claim.leaseToken,
    summary: 'done',
    ...(options.complete || {}),
  })
  return { claim, view, runId, leaseToken: claim.leaseToken }
}

export function assertPublicViewValid(view) {
  assert.equal(validateTask(view.task).ok, true, JSON.stringify(validateTask(view.task).errors))
  for (const run of view.runs) {
    assert.equal(validateRun(run).ok, true, JSON.stringify(validateRun(run).errors))
    assert.equal('leaseToken' in run, false)
    assert.equal('leaseMs' in run, false)
  }
  for (const event of view.events) {
    assert.equal(validateEvent(event).ok, true, JSON.stringify(validateEvent(event).errors))
  }
}
