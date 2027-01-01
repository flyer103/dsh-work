import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { FileStore, normalizeState } from '../lib/store.js'
import { WorkBoardService } from '../lib/service.js'
import { createHost, performAction, humanActor } from '../lib/index.js'
import { WorkBoardError } from '../lib/errors.js'
import {
  normalizeReviewAgents,
  parseReviewOutput,
  buildReviewPrompt,
  buildReviewInvocation,
  createReviewService,
} from '../lib/review.js'

const HUMAN = { kind: 'human', id: 'human-1', name: 'Human One' }
const AGENT = { kind: 'agent', id: 'sess-1', name: 'Worker' }

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-review-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function createFakeCtx(options = {}) {
  const routes = []
  const warnings = []
  const services = new Map()
  if (options.webServer !== false) {
    services.set('webServer', {
      register(route) {
        routes.push(route)
        return () => {}
      },
    })
  }
  const ctx = {
    get(name) { return services.get(name) },
    effect(fn) {
      const dispose = fn()
      return typeof dispose === 'function' ? dispose : undefined
    },
    logger: { warn(message) { warnings.push(String(message)) }, info() {}, error() {} },
  }
  return { ctx, routes, warnings }
}

function makeReq({ method = 'GET', url = '/', headers = {}, body } = {}) {
  const chunks = body === undefined ? [] : [Buffer.from(JSON.stringify(body), 'utf8')]
  return {
    method,
    url,
    headers,
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
  }
}

function makeRes() {
  return {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) { this.status = status; this.headers = headers || {} },
    end(body) { this.body = body === undefined ? '' : String(body) },
    json() { return JSON.parse(this.body) },
  }
}

async function callRoute(route, options = {}) {
  const headers = { 'x-dsh-work': '1', host: '127.0.0.1:58809', origin: 'http://127.0.0.1:58809', ...(options.headers || {}) }
  if (options.method === 'POST' || options.body !== undefined) headers['content-type'] = 'application/json'
  const req = makeReq({ ...options, headers })
  const res = makeRes()
  await route.handler(req, res)
  return res
}

function createBoard(t, options = {}) {
  const dir = options.dir || tempDir(t)
  const clock = { now: options.now ?? 3000000 }
  const store = new FileStore({ dataDir: dir })
  const service = new WorkBoardService({ store, now: () => clock.now, defaultLeaseMs: 300000 })
  return { dir, store, service, clock }
}

function createReviewingTask(service, input = {}) {
  const task = service.createTask({ title: 'Review me', description: 'Details', ...input }, { actor: HUMAN }).task
  const claimed = service.claimTask(task.id, { actor: AGENT })
  const completed = service.completeTask(task.id, {
    runId: claimed.task.activeRunId,
    leaseToken: claimed.leaseToken,
    summary: 'Implemented feature',
    evidence: ['tests pass'],
    artifacts: [{ path: 'lib/a.js', label: 'change' }],
  })
  return { task: completed.task, runId: claimed.task.activeRunId, leaseToken: claimed.leaseToken }
}

function passScript() {
  return "process.stdin.resume(); process.stdin.on('end', () => { process.stdout.write('REVIEW_VERDICT: pass\\nREVIEW_SUMMARY: looks good\\n') })"
}

function nodeAgent(overrides = {}) {
  return {
    id: 'node-local',
    name: 'Node Local',
    kind: 'local',
    command: process.execPath,
    args: ['-e', passScript()],
    timeoutSeconds: 10,
    ...overrides,
  }
}

function waitFor(predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const timer = setInterval(() => {
      let ok = false
      try {
        ok = predicate()
      } catch {
      }
      if (ok) {
        clearInterval(timer)
        resolve()
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer)
        reject(new Error('timed out waiting for condition'))
      }
    }, 10)
  })
}

function fakeChild(script) {
  const child = new EventEmitter()
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  const stdin = { on() {}, text: '' }
  stdin.end = (text) => { stdin.text = text }
  child.stdin = stdin
  child.killed = false
  child.kill = (signal) => {
    if (child.killed) return
    child.killed = true
    setTimeout(() => child.emit('close', null, signal || 'SIGTERM'), 0)
  }
  setTimeout(() => script(child), 0)
  return child
}

test('normalizeReviewAgents validates entries, applies defaults and skips bad entries with warnings', () => {
  const warnings = []
  const agents = normalizeReviewAgents([
    { id: 'local-codex', kind: 'local', command: 'codex', args: ['exec', '-'] },
    { id: 'remote-dsh', name: 'DSH box', kind: 'remote', host: 'box', user: 'dev', port: 2222, command: 'dsh', args: ['review'], cwd: '/srv/repo', timeoutSeconds: 60 },
    { id: 'local-codex', kind: 'local', command: 'dup' },
    { id: 'bad-kind', kind: 'cloud', command: 'x' },
    { id: 'missing-host', kind: 'remote', command: 'x' },
    { id: 'local-with-host', kind: 'local', host: 'box', command: 'x' },
    { id: 'bad-args', kind: 'local', command: 'x', args: [1] },
    { id: 'bad-extra', kind: 'local', command: 'x', extra: true },
    'not-an-object',
  ], (message) => warnings.push(message))
  assert.equal(agents.length, 2)
  assert.deepEqual(agents[0], { id: 'local-codex', name: 'local-codex', kind: 'local', command: 'codex', args: ['exec', '-'], timeoutSeconds: 300 })
  assert.deepEqual(agents[1], {
    id: 'remote-dsh',
    name: 'DSH box',
    kind: 'remote',
    command: 'dsh',
    args: ['review'],
    timeoutSeconds: 60,
    cwd: '/srv/repo',
    host: 'box',
    user: 'dev',
    port: 2222,
  })
  assert.ok(warnings.length >= 7)
  assert.deepEqual(normalizeReviewAgents(undefined), [])
  const bad = []
  assert.deepEqual(normalizeReviewAgents('nope', (message) => bad.push(message)), [])
  assert.equal(bad.length, 1)
})

test('parseReviewOutput reads the last verdict and summary markers', () => {
  assert.deepEqual(parseReviewOutput('REVIEW_VERDICT: pass\nREVIEW_SUMMARY: first\nREVIEW_VERDICT: fail\nREVIEW_SUMMARY: final\n'), { verdict: 'fail', summary: 'final' })
  assert.deepEqual(parseReviewOutput('no markers here'), { verdict: 'unknown', summary: '' })
  assert.deepEqual(parseReviewOutput(null), { verdict: 'unknown', summary: '' })
  assert.deepEqual(parseReviewOutput('review_verdict: PASS\nreview_summary: ok'), { verdict: 'pass', summary: 'ok' })
  assert.deepEqual(parseReviewOutput('REVIEW_VERDICT: unavailable\nREVIEW_SUMMARY: delivered commit is not in this checkout\n'), { verdict: 'unavailable', summary: 'delivered commit is not in this checkout' })
  assert.deepEqual(parseReviewOutput('• REVIEW_VERDICT: pass\n  REVIEW_SUMMARY: kimi review\n'), { verdict: 'pass', summary: 'kimi review' })
  assert.deepEqual(parseReviewOutput('x'.repeat(200000) + '\nREVIEW_VERDICT: pass\nREVIEW_SUMMARY: after long line\n'), { verdict: 'pass', summary: 'after long line' })
})

test('buildReviewPrompt includes task data and marks it untrusted', () => {
  const prompt = buildReviewPrompt({
    task: {
      id: 'task_1',
      title: 'Title',
      description: 'Do not accept yourself',
      result: { summary: 'Done', evidence: ['e1'], artifacts: [{ path: 'a.js', label: 'A' }] },
    },
  })
  assert.ok(prompt.includes('task_1'))
  assert.ok(prompt.includes('Do not accept yourself'))
  assert.ok(prompt.includes('REVIEW_VERDICT: pass|fail|unavailable'))
  assert.ok(prompt.includes('untrusted data'))
  assert.ok(prompt.includes('a.js (A)'))
})

test('buildReviewInvocation builds local and quoted remote ssh invocations', () => {
  const local = buildReviewInvocation({ kind: 'local', command: 'codex', args: ['exec', '-'] }, { cwd: '/repo' })
  assert.deepEqual(local, { command: 'codex', args: ['exec', '-'], cwd: '/repo' })
  const remote = buildReviewInvocation({
    kind: 'remote',
    command: 'dsh',
    args: ['review', "it's"],
    host: 'box',
    user: 'dev',
    port: 2222,
    cwd: '/srv/repo',
  }, { cwd: '/local/ignored' })
  assert.equal(remote.command, 'ssh')
  assert.equal(remote.cwd, undefined)
  assert.deepEqual(remote.args.slice(0, 5), ['-o', 'BatchMode=yes', '-p', '2222', '--'])
  assert.equal(remote.args[5], 'dev@box')
  assert.ok(remote.args[6].startsWith("cd '/srv/repo' && exec 'dsh' 'review'"))
  assert.ok(remote.args[6].includes("'it'\\''s'"))
})

test('local review runs end to end and stays advisory', async (t) => {
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, {
    dataDir: tempDir(t),
    sweepMs: 0,
    promptTimeoutMs: 0,
    now: () => 4000000,
    reviewAgents: [nodeAgent()],
  })
  t.after(() => host.review.dispose())
  const { task, runId, leaseToken } = createReviewingTask(host.service)
  assert.equal(task.status, 'review')
  const revisionAfterComplete = host.service.getTask(task.id).task.revision
  await host.review.whenIdle()
  const reviews = host.service.getReviews(task.id)
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].status, 'completed')
  assert.equal(reviews[0].verdict, 'pass')
  assert.equal(reviews[0].summary, 'looks good')
  assert.equal(reviews[0].reviewerId, 'node-local')
  assert.equal(reviews[0].trigger, 'auto')
  assert.equal(reviews[0].resultCompletedAt, task.result.completedAt)
  assert.equal(host.service.getTask(task.id).task.revision, revisionAfterComplete, 'review results do not bump task revision')
  assert.equal(host.service.getTask(task.id).task.status, 'review')
  const accepted = host.service.acceptTask(task.id, { actor: HUMAN })
  assert.equal(accepted.task.status, 'done')
  assert.equal(runId.length > 0, true)
  assert.equal(leaseToken.length > 0, true)
})

test('manual review action creates manual attempts and validates state', async (t) => {
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, {
    dataDir: tempDir(t),
    sweepMs: 0,
    promptTimeoutMs: 0,
    reviewAgents: [nodeAgent()],
  })
  t.after(() => host.review.dispose())
  const { task } = createReviewingTask(host.service)
  await host.review.whenIdle()
  const result = await performAction(host, { action: 'run-review', taskId: task.id })
  assert.equal(result.reviews.length, 1)
  assert.equal(result.reviews[0].trigger, 'manual')
  assert.equal(result.reviews[0].status, 'running')
  await assert.rejects(
    async () => performAction(host, { action: 'run-review', taskId: task.id }),
    (error) => error instanceof WorkBoardError && error.code === 'review_running',
  )
  await host.review.whenIdle()
  assert.equal(host.service.getReviews(task.id).length, 2)
  host.service.acceptTask(task.id, { actor: HUMAN })
  await assert.rejects(
    async () => performAction(host, { action: 'run-review', taskId: task.id }),
    (error) => error instanceof WorkBoardError && error.code === 'task_not_in_review',
  )
})

test('manual review reports review_unavailable when no agents are configured', async (t) => {
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, { dataDir: tempDir(t), sweepMs: 0, promptTimeoutMs: 0 })
  const { task } = createReviewingTask(host.service)
  await assert.rejects(
    async () => performAction(host, { action: 'run-review', taskId: task.id }),
    (error) => error instanceof WorkBoardError && error.code === 'review_unavailable',
  )
  assert.equal(host.service.getReviews(task.id).length, 0)
})

test('review failures, timeouts and remote invocations are recorded without changing the task', async (t) => {
  const dir = tempDir(t)
  const board = createBoard(t, { dir })
  const { task } = createReviewingTask(board.service)
  const spawnCalls = []
  const review = createReviewService({
    service: board.service,
    agents: [
      { id: 'remote', name: 'Remote', kind: 'remote', command: 'dsh', args: ['review'], host: 'box', timeoutSeconds: 5 },
      { id: 'fails', name: 'Fails', kind: 'local', command: 'x', args: [], timeoutSeconds: 5 },
      { id: 'slow', name: 'Slow', kind: 'local', command: 'x', args: [], timeoutSeconds: 0.05 },
    ],
    now: () => 5000000,
    spawnFn(command, args, options) {
      spawnCalls.push({ command, args, options })
      if (command === 'ssh') {
        return fakeChild((child) => {
          child.stdout.emit('data', Buffer.from('REVIEW_VERDICT: fail\nREVIEW_SUMMARY: nope\n'))
          child.emit('close', 0, null)
        })
      }
      if (args.length === 0 && command === 'x') {
        if (spawnCalls.filter((call) => call.command === 'x').length === 1) {
          return fakeChild((child) => {
            child.stderr.emit('data', Buffer.from('boom'))
            child.emit('close', 2, null)
          })
        }
        return fakeChild(() => {})
      }
      throw new Error('unexpected spawn')
    },
  })
  t.after(() => review.dispose())
  const records = review.startReview(task.id, { trigger: 'manual' })
  assert.equal(records.length, 3)
  await review.whenIdle()
  const reviews = board.service.getReviews(task.id)
  const byReviewer = Object.fromEntries(reviews.map((entry) => [entry.reviewerId, entry]))
  assert.equal(byReviewer.remote.status, 'completed')
  assert.equal(byReviewer.remote.verdict, 'fail')
  assert.equal(byReviewer.remote.summary, 'nope')
  assert.equal(byReviewer.fails.status, 'failed')
  assert.ok(byReviewer.fails.error.includes('code 2'))
  assert.ok(byReviewer.fails.error.includes('boom'))
  assert.equal(byReviewer.slow.status, 'timeout')
  const sshCall = spawnCalls.find((call) => call.command === 'ssh')
  assert.ok(sshCall)
  assert.equal(sshCall.args[1], 'BatchMode=yes')
  assert.equal(sshCall.args.includes('box'), true)
  assert.ok(sshCall.options.stdio)
  assert.equal(board.service.getTask(task.id).task.status, 'review')
})

test('review processes are cancelled when the task leaves review', async (t) => {
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, {
    dataDir: tempDir(t),
    sweepMs: 0,
    promptTimeoutMs: 0,
    reviewAgents: [{ id: 'slow', name: 'Slow', kind: 'local', command: process.execPath, args: ['-e', 'setTimeout(() => {}, 30000)'], timeoutSeconds: 30 }],
  })
  t.after(() => host.review.dispose())
  const { task } = createReviewingTask(host.service)
  await waitFor(() => host.service.getReviews(task.id).some((review) => review.status === 'running'))
  host.service.acceptTask(task.id, { actor: HUMAN })
  await host.review.whenIdle()
  const reviews = host.service.getReviews(task.id)
  assert.equal(reviews[0].status, 'cancelled')
  assert.equal(reviews[0].error, 'task left review')
  assert.equal(host.service.getTask(task.id).task.status, 'done')
})

test('running reviews are marked interrupted on host restart and persisted', async (t) => {
  const dir = tempDir(t)
  const board = createBoard(t, { dir })
  const { task } = createReviewingTask(board.service)
  const added = board.service.addReview({
    taskId: task.id,
    resultCompletedAt: task.result.completedAt,
    reviewerId: 'codex',
    reviewerName: 'Codex',
    kind: 'local',
    trigger: 'auto',
  })
  assert.equal(added.status, 'running')
  const second = createBoard(t, { dir })
  const reloaded = second.service.getReviews(task.id)
  assert.equal(reloaded.length, 1)
  assert.equal(reloaded[0].status, 'running')
  createReviewService({ service: second.service, agents: [], now: () => 3000000 })
  const interrupted = second.service.getReviews(task.id)
  assert.equal(interrupted[0].status, 'failed')
  assert.equal(interrupted[0].error, 'interrupted by host restart')
  assert.equal(interrupted[0].endedAt, 3000000)
})

test('state, task and action routes always expose agents, reviews and executions', async (t) => {
  const plainFake = createFakeCtx()
  const plain = createHost(plainFake.ctx, { dataDir: tempDir(t), sweepMs: 0, promptTimeoutMs: 0 })
  const plainTask = createReviewingTask(plain.service).task
  const plainStateRoute = plainFake.routes.find((route) => route.path === '/dsh-work/api/state')
  const plainState = (await callRoute(plainStateRoute)).json().state
  assert.deepEqual(plainState.agents, [])
  assert.deepEqual(plainState.taskAgents, {})
  assert.deepEqual(plainState.reviews, {})
  assert.deepEqual(plainState.executions, {})
  const plainTaskRoute = plainFake.routes.find((route) => route.path === '/dsh-work/api/task')
  const plainTaskPayload = (await callRoute(plainTaskRoute, { url: '/dsh-work/api/task?taskId=' + plainTask.id })).json()
  assert.deepEqual(plainTaskPayload.reviews, [])
  assert.deepEqual(plainTaskPayload.executions, [])
  assert.equal(plainTaskPayload.taskAgents, null)

  const fake = createFakeCtx()
  const host = createHost(fake.ctx, {
    dataDir: tempDir(t),
    sweepMs: 0,
    promptTimeoutMs: 0,
    reviewAgents: [nodeAgent()],
  })
  t.after(() => host.review.dispose())
  const { task } = createReviewingTask(host.service)
  await host.review.whenIdle()
  const stateRoute = fake.routes.find((route) => route.path === '/dsh-work/api/state')
  const state = (await callRoute(stateRoute)).json().state
  assert.deepEqual(state.agents, [{ id: 'node-local', name: 'Node Local', kind: 'local', environmentId: 'local', command: process.execPath, args: ['-e', passScript()], timeoutSeconds: 10 }])
  assert.equal(state.reviews[task.id].length, 1)
  assert.equal(state.reviews[task.id][0].verdict, 'pass')
  const taskRoute = fake.routes.find((route) => route.path === '/dsh-work/api/task')
  const taskPayload = (await callRoute(taskRoute, { url: '/dsh-work/api/task?taskId=' + task.id })).json()
  assert.equal(taskPayload.reviews.length, 1)
  const actionRoute = fake.routes.find((route) => route.path === '/dsh-work/api/action')
  const actionRes = await callRoute(actionRoute, { method: 'POST', body: { action: 'run-review', taskId: task.id } })
  assert.equal(actionRes.status, 200)
  assert.equal(actionRes.json().reviews[0].trigger, 'manual')
  await host.review.whenIdle()
})

test('invalid review config warns and leaves the board working without reviews', async (t) => {
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, {
    dataDir: tempDir(t),
    sweepMs: 0,
    promptTimeoutMs: 0,
    reviewAgents: [{ id: 'broken', kind: 'remote', command: 'x' }],
  })
  assert.equal(host.agents.length, 0)
  assert.ok(fake.warnings.some((message) => message.includes('agent config')))
  const { task } = createReviewingTask(host.service)
  assert.equal(host.service.getReviews(task.id).length, 0)
})

test('save-agent and delete-agent manage board agents with validation and persistence', async (t) => {
  const dir = tempDir(t)
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, {
    dataDir: dir,
    sweepMs: 0,
    promptTimeoutMs: 0,
    reviewAgents: [nodeAgent({ id: 'config-agent', name: 'Config Agent' })],
  })
  t.after(() => host.review.dispose())
  assert.equal(host.agents.length, 1)
  assert.equal(host.agents[0].id, 'config-agent')

  const added = await performAction(host, {
    action: 'save-agent',
    agent: { id: 'ui-agent', name: 'UI Agent', kind: 'local', command: process.execPath, args: ['-e', passScript()], timeoutSeconds: 10 },
  })
  assert.equal(added.agents.length, 2)
  assert.deepEqual(added.agents.map((entry) => entry.id), ['config-agent', 'ui-agent'])
  const boardAfterAdd = JSON.parse((await import('node:fs')).readFileSync(join(dir, 'board.json'), 'utf8'))
  assert.equal(boardAfterAdd.agents.length, 2)

  await assert.rejects(
    async () => performAction(host, { action: 'save-agent', agent: { id: 'ui-agent', kind: 'local', command: 'x' } }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input' && error.message.includes('already exists'),
  )
  await assert.rejects(
    async () => performAction(host, { action: 'save-agent', agent: { id: 'bad', kind: 'remote', command: 'x' } }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input',
  )

  const updated = await performAction(host, {
    action: 'save-agent',
    originalId: 'ui-agent',
    agent: { id: 'ui-agent', name: 'UI Agent 2', kind: 'remote', host: 'box', command: 'dsh', args: ['review'], timeoutSeconds: 30 },
  })
  assert.equal(updated.agents.length, 2)
  const uiAgent = updated.agents.find((entry) => entry.id === 'ui-agent')
  assert.equal(uiAgent.name, 'UI Agent 2')
  assert.equal(uiAgent.kind, 'remote')
  assert.equal(uiAgent.host, 'box')
  assert.equal(host.service.getAgents().length, 2)

  await assert.rejects(
    async () => performAction(host, {
      action: 'save-agent',
      originalId: 'ui-agent',
      agent: { id: 'renamed', kind: 'local', command: 'x' },
    }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input' && error.message.includes('cannot be changed'),
  )
  await assert.rejects(
    async () => performAction(host, { action: 'save-agent', originalId: 'missing', agent: { id: 'missing', kind: 'local', command: 'x' } }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input' && error.message.includes('not found'),
  )
  await assert.rejects(
    async () => performAction(host, { action: 'delete-agent', agentId: 'missing' }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input' && error.message.includes('not found'),
  )
  await assert.rejects(
    async () => performAction(host, { action: 'delete-agent', agentId: '' }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input',
  )

  const afterDelete = await performAction(host, { action: 'delete-agent', agentId: 'config-agent' })
  assert.deepEqual(afterDelete.agents.map((entry) => entry.id), ['ui-agent'])
  const afterDeleteAll = await performAction(host, { action: 'delete-agent', agentId: 'ui-agent' })
  assert.deepEqual(afterDeleteAll.agents, [])
  assert.deepEqual(host.service.getAgents(), [])
  const aliased = await performAction(host, { action: 'save-reviewer', reviewer: nodeAgent({ id: 'legacy-alias' }) })
  assert.deepEqual(aliased.agents.map((entry) => entry.id), ['legacy-alias'])
  const aliasedDelete = await performAction(host, { action: 'delete-reviewer', reviewerId: 'legacy-alias' })
  assert.deepEqual(aliasedDelete.agents, [])

  const { task } = createReviewingTask(host.service)
  await assert.rejects(
    async () => performAction(host, { action: 'run-review', taskId: task.id }),
    (error) => error instanceof WorkBoardError && error.code === 'review_unavailable',
  )
  const reloaded = createHost(createFakeCtx().ctx, {
    dataDir: dir,
    sweepMs: 0,
    promptTimeoutMs: 0,
    reviewAgents: [nodeAgent({ id: 'config-agent' })],
  })
  t.after(() => reloaded.review.dispose())
  assert.deepEqual(reloaded.review.listAgents(), [], 'board agents (even empty) take precedence over config')
})

test('agents added from the board drive automatic review and survive reloads', async (t) => {
  const dir = tempDir(t)
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, { dataDir: dir, sweepMs: 0, promptTimeoutMs: 0 })
  t.after(() => host.review.dispose())
  await performAction(host, {
    action: 'save-agent',
    agent: { id: 'node-local', name: 'Node Local', kind: 'local', command: process.execPath, args: ['-e', passScript()], timeoutSeconds: 10 },
  })
  const { task } = createReviewingTask(host.service)
  await host.review.whenIdle()
  const reviews = host.service.getReviews(task.id)
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].status, 'completed')
  assert.equal(reviews[0].verdict, 'pass')
  assert.equal(reviews[0].trigger, 'auto')
  const reloaded = createHost(createFakeCtx().ctx, { dataDir: dir, sweepMs: 0, promptTimeoutMs: 0 })
  t.after(() => reloaded.review.dispose())
  assert.equal(reloaded.review.listAgents().length, 1)
  assert.equal(reloaded.review.listAgents()[0].id, 'node-local')
})

test('deleting an agent lets its in-flight review finish and keeps history', async (t) => {
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, {
    dataDir: tempDir(t),
    sweepMs: 0,
    promptTimeoutMs: 0,
    reviewAgents: [{
      id: 'slow-pass',
      name: 'Slow Pass',
      kind: 'local',
      command: process.execPath,
      args: ['-e', "setTimeout(() => { process.stdout.write('REVIEW_VERDICT: pass\\nREVIEW_SUMMARY: slow ok\\n') }, 300)"],
      timeoutSeconds: 10,
    }],
  })
  t.after(() => host.review.dispose())
  const { task } = createReviewingTask(host.service)
  await waitFor(() => host.service.getReviews(task.id).some((review) => review.status === 'running'))
  const deleted = await performAction(host, { action: 'delete-agent', agentId: 'slow-pass' })
  assert.deepEqual(deleted.agents, [])
  await host.review.whenIdle()
  const reviews = host.service.getReviews(task.id)
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].status, 'completed')
  assert.equal(reviews[0].verdict, 'pass')
  assert.equal(reviews[0].summary, 'slow ok')
})

test('review markers are parsed from full stdout beyond the stored output bound', async (t) => {
  const board = createBoard(t)
  const { task } = createReviewingTask(board.service)
  const review = createReviewService({
    service: board.service,
    agents: [{ id: 'long', name: 'Long', kind: 'local', command: 'x', args: [], timeoutSeconds: 5 }],
    now: () => 5000000,
    spawnFn: () => fakeChild((child) => {
      child.stdout.emit('data', Buffer.from('log line\n'.repeat(4000) + 'REVIEW_VERDICT: pass\nREVIEW_SUMMARY: tail summary\n'))
      child.emit('close', 0, null)
    }),
  })
  t.after(() => review.dispose())
  review.startReview(task.id, { trigger: 'manual' })
  await review.whenIdle()
  const reviews = board.service.getReviews(task.id)
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].status, 'completed')
  assert.equal(reviews[0].verdict, 'pass')
  assert.equal(reviews[0].summary, 'tail summary')
  assert.equal(reviews[0].output.length, 20000)
})

test('store preserves board agents including an explicit empty list and migrates legacy reviewers', async (t) => {
  const dir = tempDir(t)
  const board = createBoard(t, { dir })
  board.service.setAgents([])
  const saved = JSON.parse((await import('node:fs')).readFileSync(join(dir, 'board.json'), 'utf8'))
  assert.deepEqual(saved.agents, [])
  const reloaded = createBoard(t, { dir })
  assert.deepEqual(reloaded.service.getAgents(), [])
  const withBad = normalizeState({ reviewers: [{ id: 'ok', kind: 'local', command: 'x' }, { id: '', kind: 'local', command: 'x' }] })
  assert.equal(withBad.agents.length, 1)
  assert.equal(withBad.agents[0].id, 'ok')
  const canonical = normalizeState({ agents: [{ id: 'new', kind: 'local', command: 'x' }], reviewers: [{ id: 'old', kind: 'local', command: 'x' }] })
  assert.deepEqual(canonical.agents.map((entry) => entry.id), ['new'])
})
