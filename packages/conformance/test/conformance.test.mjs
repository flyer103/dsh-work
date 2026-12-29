import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createReferenceBoard } from '@flyer103/work-board-protocol'
import { WorkBoardService } from '../../dsh-work/lib/service.js'
import { FileStore, emptyState } from '../../dsh-work/lib/store.js'
import {
  CONFORMANCE_TEST_NAMES,
  DEFAULT_ACTORS,
  DEFAULT_LEASE_MS,
  REQUIRED_ADAPTER_METHODS,
  formatResult,
  missingAdapterMethods,
  runConformance,
} from '../src/index.js'

function createPluginAdapter() {
  let state = emptyState()
  const store = {
    load: () => state,
    save: (next) => {
      state = structuredClone(next)
    },
  }
  return new WorkBoardService({ store })
}

test('exports documented constants and helpers', () => {
  assert.equal(DEFAULT_LEASE_MS, 30000)
  assert.equal(CONFORMANCE_TEST_NAMES.length, 15)
  assert.equal(new Set(CONFORMANCE_TEST_NAMES).size, 15)
  assert.equal(REQUIRED_ADAPTER_METHODS.length, 15)
  assert.deepEqual(missingAdapterMethods(createReferenceBoard()), [])
  assert.deepEqual(missingAdapterMethods(null), [...REQUIRED_ADAPTER_METHODS])
  assert.deepEqual(DEFAULT_ACTORS.human, { kind: 'human', id: 'human-1', name: 'Human One' })
  assert.deepEqual(DEFAULT_ACTORS.agentA, { kind: 'agent', id: 'agent-a', name: 'Agent A' })
  assert.deepEqual(DEFAULT_ACTORS.agentB, { kind: 'agent', id: 'agent-b', name: 'Agent B' })
})

test('reference board passes all 15 conformance checks', async () => {
  const result = await runConformance(createReferenceBoard())
  assert.equal(result.ok, true, formatResult(result))
  assert.equal(result.passed, 15)
  assert.equal(result.failed, 0)
  assert.equal(result.tests.length, 15)
  assert.deepEqual(result.tests.map((entry) => entry.name), [...CONFORMANCE_TEST_NAMES])
  for (const entry of result.tests) {
    assert.equal(entry.ok, true)
    assert.equal(entry.error, undefined)
  }
})

test('plugin WorkBoardService passes all 15 checks with an in-memory store', async () => {
  const result = await runConformance(createPluginAdapter())
  assert.equal(result.ok, true, formatResult(result))
  assert.equal(result.passed, 15)
  assert.equal(result.failed, 0)
})

test('plugin WorkBoardService passes all 15 checks with FileStore persistence', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-conformance-'))
  try {
    const service = new WorkBoardService({ store: new FileStore({ dataDir: dir }) })
    const result = await runConformance(service)
    assert.equal(result.ok, true, formatResult(result))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('async adapters are awaited', async () => {
  const board = createReferenceBoard()
  const asyncAdapter = {}
  for (const method of REQUIRED_ADAPTER_METHODS) {
    asyncAdapter[method] = (...args) => Promise.resolve().then(() => board[method](...args))
  }
  const result = await runConformance(asyncAdapter)
  assert.equal(result.ok, true, formatResult(result))
})

test('custom actors override the default fixtures', async () => {
  const actors = {
    human: { kind: 'human', id: 'boss-1', name: 'Boss' },
    agentA: { kind: 'agent', id: 'worker-1', name: 'Worker One' },
    agentB: { kind: 'agent', id: 'worker-2', name: 'Worker Two' },
  }
  const board = createReferenceBoard()
  const result = await runConformance(board, { actors })
  assert.equal(result.ok, true, formatResult(result))
  const tasks = await board.listTasks()
  const created = tasks.find((task) => task.title === 'Create a conformance task')
  assert.equal(created.createdBy.kind, 'human')
  assert.equal(created.createdBy.id, 'boss-1')
  const claimedTask = tasks.find((task) => task.title === 'Claim me')
  const claimed = await board.getTask(claimedTask.id)
  assert.equal(claimed.task.sessionId, 'worker-1')
})

test('leaseMs option is forwarded to claims', async () => {
  const board = createReferenceBoard()
  const seen = []
  const adapter = {
    ...board,
    claimTask(taskId, options) {
      if (options && options.leaseMs !== undefined) seen.push(options.leaseMs)
      return board.claimTask(taskId, options)
    },
  }
  const result = await runConformance(adapter, { leaseMs: 5000 })
  assert.equal(result.ok, true, formatResult(result))
  assert(seen.includes(5000), 'expected claimTask to receive leaseMs 5000')
  assert(seen.includes(25), 'expected the lazy-expiry check to use its short lease')
})

test('invalid leaseMs option rejects with RangeError', async () => {
  await assert.rejects(() => runConformance(createReferenceBoard(), { leaseMs: 0 }), RangeError)
  await assert.rejects(() => runConformance(createReferenceBoard(), { leaseMs: -5 }), RangeError)
  await assert.rejects(() => runConformance(createReferenceBoard(), { leaseMs: 'fast' }), RangeError)
})

test('missing adapter methods fail all tests without throwing', async () => {
  const adapter = { createTask: createReferenceBoard().createTask }
  const result = await runConformance(adapter)
  assert.equal(result.ok, false)
  assert.equal(result.passed, 0)
  assert.equal(result.failed, 15)
  assert.equal(result.tests.length, 15)
  for (const entry of result.tests) {
    assert.equal(entry.ok, false)
    assert.match(entry.error, /missing required method/)
  }
  const nullResult = await runConformance(null)
  assert.equal(nullResult.ok, false)
  assert.equal(nullResult.failed, 15)
})

test('adapters whose methods throw are reported per test', async () => {
  const adapter = {}
  for (const method of REQUIRED_ADAPTER_METHODS) {
    adapter[method] = () => {
      throw new Error('unimplemented ' + method)
    }
  }
  const result = await runConformance(adapter)
  assert.equal(result.ok, false)
  assert.equal(result.failed, 15)
  assert.match(result.tests[0].error, /unimplemented createTask/)
})

test('formatResult prints a human-readable summary', () => {
  const text = formatResult({
    ok: false,
    passed: 1,
    failed: 1,
    tests: [
      { name: 'first check', ok: true },
      { name: 'second check', ok: false, error: 'boom' },
    ],
  }, { target: 'demo target', leaseMs: 1000 })
  assert.match(text, /Target: demo target/)
  assert.match(text, /Lease: 1000ms/)
  assert.match(text, /PASS\s+01\s+first check/)
  assert.match(text, /FAIL\s+02\s+second check/)
  assert.match(text, /boom/)
  assert.match(text, /1 passed, 1 failed, 2 total - FAIL/)
})

test('negative: broken heartbeat that drops leaseMs fails the heartbeat check', async () => {
  const board = createReferenceBoard()
  const broken = {
    ...board,
    heartbeatTask(taskId, options) {
      const next = { ...(options || {}) }
      delete next.leaseMs
      return board.heartbeatTask(taskId, next)
    },
  }
  const result = await runConformance(broken)
  assert.equal(result.ok, false)
  assert.equal(result.passed + result.failed, 15)
  const heartbeatCheck = result.tests.find((entry) => entry.name === CONFORMANCE_TEST_NAMES[7])
  assert.equal(heartbeatCheck.ok, false)
  assert.match(heartbeatCheck.error, /leaseExpiresAt|leaseMs/)
  const createCheck = result.tests.find((entry) => entry.name === CONFORMANCE_TEST_NAMES[0])
  assert.equal(createCheck.ok, true, 'unrelated create check should still pass')
})

test('negative: adapter leaking leaseToken in getTask fails read-view checks', async () => {
  const board = createReferenceBoard()
  let token = null
  const broken = {
    ...board,
    claimTask(taskId, options) {
      const view = board.claimTask(taskId, options)
      token = view.leaseToken
      return view
    },
    getTask(taskId) {
      const view = board.getTask(taskId)
      if (token) view.task.leaseToken = token
      return view
    },
  }
  const result = await runConformance(broken)
  assert.equal(result.ok, false)
  const claimCheck = result.tests.find((entry) => entry.name === CONFORMANCE_TEST_NAMES[1])
  assert.equal(claimCheck.ok, false)
  assert.match(claimCheck.error, /leaseToken|secret field/)
})

test('negative: wrong error code fails exact error assertions', async () => {
  const board = createReferenceBoard()
  const broken = {
    ...board,
    claimTask(taskId, options) {
      try {
        return board.claimTask(taskId, options)
      } catch (error) {
        if (error && error.code === 'not_claimable') {
          const replacement = new Error(error.message)
          replacement.code = 'invalid_state'
          throw replacement
        }
        throw error
      }
    },
  }
  const result = await runConformance(broken)
  assert.equal(result.ok, false)
  const secondClaim = result.tests.find((entry) => entry.name === CONFORMANCE_TEST_NAMES[2])
  assert.equal(secondClaim.ok, false)
  assert.match(secondClaim.error, /not_claimable/)
})

test('negative: allowing agent accept fails the review decision check', async () => {
  const board = createReferenceBoard()
  const broken = {
    ...board,
    acceptTask(taskId, options) {
      const actor = options && options.actor ? options.actor : {}
      if (actor.kind === 'agent') {
        return board.acceptTask(taskId, { ...options, actor: { kind: 'human', id: 'human-1', name: 'Human One' } })
      }
      return board.acceptTask(taskId, options)
    },
  }
  const result = await runConformance(broken)
  assert.equal(result.ok, false)
  const acceptCheck = result.tests.find((entry) => entry.name === CONFORMANCE_TEST_NAMES[10])
  assert.equal(acceptCheck.ok, false)
  assert.match(acceptCheck.error, /forbidden/)
})
