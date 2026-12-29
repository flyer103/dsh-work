import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FileStore, defaultBoardFile, defaultDataDir, emptyState, normalizeState } from '../lib/store.js'

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-store-'))
  t.after(() => {
    try {
      chmodSync(dir, 0o755)
    } catch {
    }
    rmSync(dir, { recursive: true, force: true })
  })
  return dir
}

function sampleState() {
  return {
    version: 1,
    nextSeq: 3,
    tasks: {
      task_a: {
        id: 'task_a',
        title: 'First',
        description: 'Details',
        status: 'in_progress',
        priority: 'high',
        blockedBy: [],
        assignee: { kind: 'agent', id: 'sess-1', name: 'Worker' },
        workspace: { workspaceId: 'ws-1', cwd: '/repo' },
        createdBy: { kind: 'human', id: 'human-1', name: 'Human' },
        createdAt: 1000,
        updatedAt: 2000,
        revision: 3,
        activeRunId: 'run_a',
        sessionId: 'sess-1',
        attempts: 1,
        result: null,
        lastError: null,
      },
    },
    runs: {
      run_a: {
        id: 'run_a',
        taskId: 'task_a',
        status: 'running',
        actor: { kind: 'agent', id: 'sess-1', name: 'Worker' },
        sessionId: 'sess-1',
        leaseExpiresAt: 301000,
        heartbeatAt: 1000,
        startedAt: 1000,
        leaseToken: 'secret-token-value',
        leaseMs: 300000,
      },
    },
    events: [
      { id: 'evt_1', seq: 1, type: 'task.created', taskId: 'task_a', actor: { kind: 'human', id: 'human-1' }, at: 1000 },
      { id: 'evt_2', seq: 2, type: 'task.claimed', taskId: 'task_a', runId: 'run_a', actor: { kind: 'agent', id: 'sess-1' }, at: 1000, data: { runId: 'run_a' } },
    ],
  }
}

test('defaultDataDir honors DSH_HOME and falls back to ~/.dsh/dsh-work', () => {
  assert.equal(defaultDataDir({ DSH_HOME: '/tmp/dsh-home' }), join('/tmp/dsh-home', 'dsh-work'))
  assert.equal(defaultDataDir({ DSH_HOME: '  /tmp/trimmed  ' }), join('/tmp/trimmed', 'dsh-work'))
  const fallback = defaultDataDir({})
  assert.ok(fallback.endsWith(join('.dsh', 'dsh-work')), 'fallback path is under ~/.dsh')
  assert.equal(defaultBoardFile({ env: { DSH_HOME: '/tmp/dsh-home' } }), join('/tmp/dsh-home', 'dsh-work', 'board.json'))
  assert.equal(defaultBoardFile({ dataDir: '/tmp/custom', fileName: 'other.json' }), join('/tmp/custom', 'other.json'))
})

test('FileStore loads a fresh state when the board file is missing', (t) => {
  const dir = tempDir(t)
  const store = new FileStore({ dataDir: dir })
  assert.equal(store.filePath, join(dir, 'board.json'))
  assert.deepEqual(store.load(), emptyState())
  assert.equal(store.exists(), false)
})

test('FileStore saves and reloads the ledger, creating the data directory', (t) => {
  const dir = tempDir(t)
  const dataDir = join(dir, 'nested', 'dsh-work')
  const store = new FileStore({ dataDir })
  const state = sampleState()
  const saved = store.save(state)
  assert.equal(store.exists(), true)
  assert.deepEqual(JSON.parse(readFileSync(join(dataDir, 'board.json'), 'utf8')), state)
  const loaded = new FileStore({ dataDir }).load()
  assert.deepEqual(loaded, state)
  assert.deepEqual(saved, state)
  assert.equal(loaded.runs.run_a.leaseToken, 'secret-token-value', 'internal token persists')
})

test('FileStore writes atomically and leaves no temp files behind', (t) => {
  const dir = tempDir(t)
  const store = new FileStore({ dataDir: dir })
  store.save(sampleState())
  const second = sampleState()
  second.nextSeq = 9
  second.tasks.task_a.title = 'Updated'
  store.save(second)
  const files = readdirSync(dir)
  assert.deepEqual(files, ['board.json'])
  assert.deepEqual(JSON.parse(readFileSync(store.filePath, 'utf8')), second)
  assert.equal(store.writes, 2)
  const mode = statSync(store.filePath).mode & 0o777
  assert.ok((mode & 0o077) === 0, 'board file is not group/world readable')
})

test('FileStore keeps the previous board intact when a write fails', (t) => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    t.skip('root ignores directory permissions')
    return
  }
  const dir = tempDir(t)
  const store = new FileStore({ dataDir: dir })
  const initial = sampleState()
  store.save(initial)
  const next = sampleState()
  next.tasks.task_a.title = 'Should not survive'
  chmodSync(dir, 0o555)
  assert.throws(() => store.save(next))
  chmodSync(dir, 0o755)
  assert.deepEqual(JSON.parse(readFileSync(store.filePath, 'utf8')), initial)
  assert.deepEqual(readdirSync(dir), ['board.json'])
})

test('FileStore quarantines a corrupt board file and starts clean', (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'board.json')
  const corrupt = '{not valid json at all'
  writeFileSync(file, corrupt, 'utf8')
  const store = new FileStore({ dataDir: dir })
  const state = store.load()
  assert.deepEqual(state, emptyState())
  assert.ok(store.recovery, 'recovery info is recorded')
  assert.equal(store.recovery.backupPath.startsWith(file + '.corrupt-'), true)
  assert.equal(readFileSync(store.recovery.backupPath, 'utf8'), corrupt)
  assert.equal(existsSync(file), false)
  const files = readdirSync(dir)
  assert.equal(files.length, 1)
  assert.ok(files[0].includes('.corrupt-'))
  store.save(sampleState())
  assert.equal(existsSync(file), true)
  assert.deepEqual(new FileStore({ dataDir: dir }).load(), sampleState())
})

test('FileStore quarantines non-object JSON state', (t) => {
  const dir = tempDir(t)
  const file = join(dir, 'board.json')
  writeFileSync(file, '[1,2,3]', 'utf8')
  const store = new FileStore({ dataDir: dir })
  assert.deepEqual(store.load(), emptyState())
  assert.ok(store.recovery.backupPath)
  assert.equal(readFileSync(store.recovery.backupPath, 'utf8'), '[1,2,3]')
})

test('normalizeState fills missing task/run/event defaults and repairs nextSeq', () => {
  const raw = {
    version: 99,
    nextSeq: 2,
    tasks: {
      task_x: {
        title: 'Partial',
        status: 'weird',
        priority: 'nope',
        blockedBy: ['task_y', 42],
        assignee: { kind: 'unassigned', id: 'bad' },
        createdBy: { kind: 'human', id: 'h1' },
        revision: 0,
        attempts: -3,
        result: { summary: 'kept' },
      },
      broken: 'not-an-object',
      '': { title: 'empty id' },
    },
    runs: {
      run_x: { taskId: 'task_x', status: 'bogus', actor: { kind: 'agent', id: 's1' }, sessionId: 's1', leaseToken: 'tok', leaseMs: 500, startedAt: 20, heartbeatAt: 30, leaseExpiresAt: 530 },
      broken: 5,
    },
    events: [
      { seq: 5, type: 'task.created', taskId: 'task_x', at: 10 },
      { seq: 2, type: 'task.commented', taskId: 'task_x', at: 5, actor: { kind: 'human', id: 'h1' }, data: { body: 'hi' } },
      { seq: 'bad', type: 'task.created' },
      'nope',
    ],
  }
  const state = normalizeState(raw)
  assert.equal(state.version, 1)
  assert.equal(state.nextSeq, 6, 'nextSeq follows the highest event seq')
  assert.deepEqual(Object.keys(state.tasks), ['task_x'])
  const task = state.tasks.task_x
  assert.equal(task.id, 'task_x')
  assert.equal(task.title, 'Partial')
  assert.equal(task.description, '')
  assert.equal(task.status, 'open')
  assert.equal(task.priority, 'normal')
  assert.deepEqual(task.blockedBy, ['task_y'])
  assert.deepEqual(task.assignee, { kind: 'unassigned' })
  assert.equal(task.workspace, null)
  assert.equal(task.revision, 1)
  assert.equal(task.attempts, 0)
  assert.equal(task.activeRunId, null)
  assert.equal(task.sessionId, null)
  assert.equal(task.lastError, null)
  assert.equal(task.result.summary, 'kept')
  assert.deepEqual(task.result.evidence, [])
  assert.deepEqual(task.result.artifacts, [])
  assert.equal(task.result.completedAt, 0)
  assert.equal(task.createdAt, task.updatedAt)
  assert.equal(state.runs.run_x.id, 'run_x')
  assert.equal(state.runs.run_x.status, 'failed')
  assert.equal(state.runs.run_x.leaseToken, 'tok')
  assert.equal(state.runs.run_x.leaseMs, 500)
  assert.equal(state.runs.run_x.heartbeatAt, 30)
  assert.equal(state.events.length, 2)
  assert.deepEqual(state.events.map((event) => event.seq), [2, 5])
  assert.equal(state.events[0].id, 'evt_2')
  assert.equal(state.events[0].actor.kind, 'human')
  assert.deepEqual(state.events[1].actor, { kind: 'system', id: 'unknown' })
})

test('normalizeState keeps an explicit larger nextSeq and rejects non-object roots', () => {
  const state = normalizeState({ nextSeq: 42, events: [{ seq: 1, type: 'task.created', taskId: 't', at: 1 }] })
  assert.equal(state.nextSeq, 42)
  assert.deepEqual(normalizeState(null), emptyState())
  assert.deepEqual(normalizeState([]), emptyState())
  assert.deepEqual(normalizeState('nope'), emptyState())
})

test('FileStore accepts a direct filePath or filePath string option', (t) => {
  const dir = tempDir(t)
  const filePath = join(dir, 'custom', 'ledger.json')
  const store = new FileStore({ filePath })
  assert.equal(store.filePath, filePath)
  store.save(sampleState())
  assert.deepEqual(new FileStore(filePath).load(), sampleState())
})
