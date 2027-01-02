import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  apply,
  inject,
  __internals,
  ROUTE_PREFIX,
  STATUS_BY_CODE,
  createHost,
  performAction,
  readJsonBody,
  checkGuard,
  getHeader,
  listWorkspaces,
  humanActor,
} from '../lib/index.js'
import { WorkBoardError } from '../lib/errors.js'
import { TOOL_NAMES } from '../lib/tools.js'

const HUMAN = { kind: 'human', id: 'human-1', name: 'Human One' }
const AGENT_A = { kind: 'agent', id: 'agent-a', name: 'Agent A' }
const OWNER = { kind: 'human', id: 'local-owner', name: 'Owner' }

function createFakeCtx(options = {}) {
  const routes = []
  const registeredTools = []
  const effects = []
  const warnings = []
  const services = new Map()
  if (options.webServer !== false) {
    services.set('webServer', {
      register(route) {
        const record = { route, disposed: false }
        routes.push(record)
        return () => { record.disposed = true }
      },
    })
  }
  if (options.tools !== false) {
    services.set('tools', {
      register(tool) {
        const record = { tool, disposed: false }
        registeredTools.push(record)
        return () => { record.disposed = true }
      },
    })
  }
  if (options.sessionController !== undefined) services.set('sessionController', options.sessionController)
  if (options.workspaceRegistry !== undefined) services.set('workspaceRegistry', options.workspaceRegistry)
  const ctx = {
    get(name) { return services.get(name) },
    effect(fn, label) {
      const entry = { label, dispose: undefined }
      effects.push(entry)
      const result = fn()
      entry.dispose = typeof result === 'function' ? result : undefined
      return entry.dispose
    },
    logger: {
      warn(message) { warnings.push(String(message)) },
      info() {},
      error() {},
    },
  }
  return { ctx, routes, registeredTools, effects, warnings, services }
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-host-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function setupHost(t, options = {}) {
  const dataDir = options.dataDir || tempDir(t)
  const fake = createFakeCtx(options)
  const config = {
    dataDir,
    sweepMs: options.sweepMs ?? 5000,
    promptTimeoutMs: options.promptTimeoutMs ?? 0,
    ...(options.config || {}),
  }
  if (options.leaseSeconds !== undefined) config.leaseSeconds = options.leaseSeconds
  if (options.boardName !== undefined) config.boardName = options.boardName
  const host = createHost(fake.ctx, config)
  t.after(() => {
    for (const entry of fake.effects) {
      try {
        entry.dispose?.()
      } catch {
      }
    }
  })
  return { ...fake, host, dataDir, config }
}

function routeFor(fake, path) {
  const record = fake.routes.find((item) => item.route.path === path)
  assert.ok(record, 'route not registered: ' + path)
  return record.route
}

function makeReq({ method = 'GET', url = '/', headers = {}, body, rawBody } = {}) {
  const chunks = []
  if (rawBody !== undefined) chunks.push(Buffer.from(rawBody, 'utf8'))
  else if (body !== undefined) chunks.push(Buffer.from(JSON.stringify(body), 'utf8'))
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
    ended: false,
    writeHead(status, headers) {
      this.status = status
      this.headers = headers || {}
    },
    end(body) {
      this.body = body === undefined ? '' : String(body)
      this.ended = true
    },
    json() {
      return JSON.parse(this.body)
    },
  }
}

async function callRoute(route, options = {}) {
  const method = options.method || (options.body !== undefined || options.rawBody !== undefined ? 'POST' : 'GET')
  const headers = { ...(options.headers || {}) }
  if (options.guard !== false && !Object.keys(headers).some((key) => key.toLowerCase() === 'x-dsh-work')) {
    headers['x-dsh-work'] = '1'
  }
  if (method === 'POST' && options.contentType !== false && !Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')) {
    headers['content-type'] = 'application/json'
  }
  const req = makeReq({
    method,
    url: options.url || '/',
    headers,
    body: options.body,
    rawBody: options.rawBody,
  })
  const res = makeRes()
  await route.handler(req, res)
  return res
}

async function stateOf(fake) {
  const res = await callRoute(routeFor(fake, ROUTE_PREFIX + 'state'), { url: ROUTE_PREFIX + 'state' })
  assert.equal(res.status, 200)
  return res.json().state
}

function createTaskViaAction(fake, input = {}) {
  return callRoute(routeFor(fake, ROUTE_PREFIX + 'action'), {
    method: 'POST',
    body: { action: 'create-task', title: 'Task', ...input },
  })
}

function assertNoSecrets(value, label) {
  const text = JSON.stringify(value)
  assert.equal(text.includes('leaseToken'), false, label + ' must not expose leaseToken')
  assert.equal(text.toLowerCase().includes('leasems'), false, label + ' must not expose leaseMs')
}

test('index exports inject, apply, internals and wiring shape', () => {
  assert.deepEqual(inject, ['webServer'])
  assert.equal(typeof apply, 'function')
  assert.equal(typeof createHost, 'function')
  assert.equal(typeof performAction, 'function')
  assert.equal(ROUTE_PREFIX, '/dsh-work/api/')
  assert.equal(typeof __internals.checkGuard, 'function')
  assert.equal(typeof __internals.routeError, 'function')
  assert.equal(__internals.STATUS_BY_CODE, STATUS_BY_CODE)
})

test('apply returns no Cordis effect value and still registers the host', (t) => {
  const fake = createFakeCtx()
  const result = apply(fake.ctx, { dataDir: tempDir(t), sweepMs: 0, promptTimeoutMs: 0 })
  t.after(() => {
    for (const entry of fake.effects) entry.dispose?.()
  })
  assert.equal(result, undefined)
  assert.equal(fake.routes.length, 3)
  assert.equal(fake.registeredTools.length, TOOL_NAMES.length)
})

test('apply registers exact routes, nine tools and a swept lease timer, all via effects', (t) => {
  const realSetInterval = globalThis.setInterval
  const realClearInterval = globalThis.clearInterval
  const timers = []
  globalThis.setInterval = (fn, ms) => {
    const timer = {
      fn,
      ms,
      cleared: false,
      unrefCalled: false,
      unref() {
        this.unrefCalled = true
        return this
      },
    }
    timers.push(timer)
    return timer
  }
  globalThis.clearInterval = (timer) => {
    if (timer) timer.cleared = true
  }
  t.after(() => {
    globalThis.setInterval = realSetInterval
    globalThis.clearInterval = realClearInterval
  })
  const fake = setupHost(t, { sweepMs: 25 })
  assert.deepEqual(fake.routes.map((record) => record.route.path).sort(), [
    '/dsh-work/api/action',
    '/dsh-work/api/state',
    '/dsh-work/api/task',
  ])
  for (const record of fake.routes) {
    assert.equal(record.route.kind, 'exact')
    assert.equal(typeof record.route.handler, 'function')
  }
  assert.deepEqual(fake.registeredTools.map((record) => record.tool.name), [...TOOL_NAMES])
  assert.equal(timers.length, 1)
  assert.equal(timers[0].ms, 25)
  assert.equal(timers[0].unrefCalled, true, 'lease timer is unrefed')
  assert.equal(timers[0].cleared, false)
  const sweeperEffect = fake.effects.find((entry) => entry.label === 'dsh-work: lease sweeper')
  assert.ok(sweeperEffect)
  assert.equal(typeof sweeperEffect.dispose, 'function')
  let swept = 0
  const realSweep = fake.host.service.sweep.bind(fake.host.service)
  fake.host.service.sweep = (...args) => {
    swept += 1
    return realSweep(...args)
  }
  timers[0].fn()
  assert.equal(swept, 1)
  sweeperEffect.dispose()
  assert.equal(timers[0].cleared, true, 'effect cleanup clears the interval')
  const stateEffect = fake.effects.find((entry) => entry.label === 'dsh-work: ' + ROUTE_PREFIX + 'state')
  stateEffect.dispose()
  assert.equal(fake.routes.find((record) => record.route.path === ROUTE_PREFIX + 'state').disposed, true)
  const toolEffect = fake.effects.find((entry) => entry.label === 'dsh-work: tool work_create')
  toolEffect.dispose()
  assert.equal(fake.registeredTools.find((record) => record.tool.name === 'work_create').disposed, true)
  assert.equal(fake.warnings.length, 0)
})

test('apply logs and continues when optional webServer or tools are missing', (t) => {
  const fake = setupHost(t, { webServer: false, tools: false })
  assert.equal(fake.routes.length, 0)
  assert.equal(fake.registeredTools.length, 0)
  assert.ok(fake.warnings.some((message) => message.includes('webServer')))
  assert.ok(fake.warnings.some((message) => message.includes('tools')))
  assert.equal(fake.host.tools.length, 9)
  assert.equal(typeof fake.host.service.createTask, 'function')
  const onlyRoutes = setupHost(t, { tools: false })
  assert.equal(onlyRoutes.routes.length, 3)
  assert.ok(onlyRoutes.warnings.some((message) => message.includes('tools')))
  const onlyTools = setupHost(t, { webServer: false })
  assert.equal(onlyTools.registeredTools.length, 9)
  assert.ok(onlyTools.warnings.some((message) => message.includes('webServer')))
})

test('config is defensive and supports dataDir, leaseSeconds, sweepMs, boardName and now', async (t) => {
  const dir = tempDir(t)
  const fake = createFakeCtx()
  const host = createHost(fake.ctx, { dataDir: dir, leaseSeconds: 2, sweepMs: 15, boardName: '  My Board  ' })
  t.after(() => { for (const entry of fake.effects) entry.dispose?.() })
  assert.equal(host.leaseMs, 2000)
  assert.equal(host.sweepMs, 15)
  assert.equal(host.boardName, 'My Board')
  assert.equal(host.store.filePath, join(dir, 'board.json'))
  const fallback = createFakeCtx()
  const host2 = createHost(fallback.ctx, { dataDir: dir, leaseSeconds: 'bad', sweepMs: -5, boardName: '' })
  t.after(() => { for (const entry of fallback.effects) entry.dispose?.() })
  assert.equal(host2.leaseMs, 300000)
  assert.equal(host2.sweepMs, 5000)
  assert.equal(host2.boardName, 'Work Board')
  const envDir = tempDir(t)
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = envDir
  t.after(() => {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  })
  const envCtx = createFakeCtx()
  const host3 = createHost(envCtx.ctx, { dataDir: 123, sweepMs: 0 })
  t.after(() => { for (const entry of envCtx.effects) entry.dispose?.() })
  assert.equal(host3.store.filePath, join(envDir, 'dsh-work', 'board.json'))
  assert.equal(host3.sweepMs, 5000)
  const clockCtx = createFakeCtx()
  const clockHost = createHost(clockCtx.ctx, { dataDir: dir, now: () => 123456, sweepMs: 5000 })
  t.after(() => { for (const entry of clockCtx.effects) entry.dispose?.() })
  const clockRes = await callRoute(routeFor(clockCtx, ROUTE_PREFIX + 'state'), { url: ROUTE_PREFIX + 'state' })
  assert.equal(clockRes.json().state.serverTime, 123456)
  assert.equal(clockHost.now(), 123456)
})

test('GET state returns board name, stats, public tasks, workspaces and serverTime', async (t) => {
  const fake = setupHost(t)
  const { service } = fake.host
  const create = (title) => service.createTask({ title }, { actor: HUMAN }).task
  const openTask = create('Open')
  const inProgress = create('In progress')
  const review = create('Review')
  const blocked = create('Blocked')
  const done = create('Done')
  const cancelled = create('Cancelled')
  service.claimTask(inProgress.id, { actor: AGENT_A })
  const reviewClaim = service.claimTask(review.id, { actor: AGENT_A })
  service.completeTask(review.id, { runId: reviewClaim.task.activeRunId, leaseToken: reviewClaim.leaseToken, summary: 'ok' })
  const blockedClaim = service.claimTask(blocked.id, { actor: AGENT_A })
  service.blockTask(blocked.id, { runId: blockedClaim.task.activeRunId, leaseToken: blockedClaim.leaseToken, reason: 'wait' })
  const doneClaim = service.claimTask(done.id, { actor: AGENT_A })
  service.completeTask(done.id, { runId: doneClaim.task.activeRunId, leaseToken: doneClaim.leaseToken, summary: 'ok' })
  service.acceptTask(done.id, { actor: HUMAN })
  service.cancelTask(cancelled.id, { actor: HUMAN })
  assert.equal(openTask.status, 'open')
  const res = await callRoute(routeFor(fake, ROUTE_PREFIX + 'state'), { url: ROUTE_PREFIX + 'state' })
  assert.equal(res.status, 200)
  assert.equal(res.headers['content-type'], 'application/json; charset=utf-8')
  assert.equal(res.headers['cache-control'], 'no-store')
  const payload = res.json()
  assert.equal(payload.ok, true)
  const state = payload.state
  assert.equal(state.board.name, 'Work Board')
  assert.deepEqual(state.board.stats, { open: 1, in_progress: 1, review: 1, blocked: 1, done: 1, cancelled: 1 })
  assert.equal(state.tasks.length, 6)
  assert.deepEqual(state.workspaces, [])
  assert.equal(typeof state.serverTime, 'number')
  assert.equal(state.tasks.find((task) => task.id === inProgress.id).status, 'in_progress')
  assertNoSecrets(payload, 'state payload')
})

test('state workspaces come from workspaceRegistry best-effort', async (t) => {
  const registry = {
    list() {
      return [
        { id: 'ws-1', title: 'Repo', defaultEnvironmentId: 'env-1' },
        { id: 'ws-2', defaultEnvironmentId: 'env-2' },
        { id: '' },
        null,
      ]
    },
    environments: {
      mainDirectory(id) {
        if (id === 'env-1') return '/repo/one'
        if (id === 'env-2') throw new Error('gone')
        return ''
      },
    },
  }
  const fake = setupHost(t, { workspaceRegistry: registry })
  const state = await stateOf(fake)
  assert.deepEqual(state.workspaces, [
    { id: 'ws-1', title: 'Repo', path: '/repo/one' },
    { id: 'ws-2', title: 'ws-2', path: '' },
  ])
  const asyncRegistry = {
    async list() { return [{ id: 'ws-async', title: 'Async', defaultEnvironmentId: 'env' }] },
    environments: { mainDirectory: () => '/async' },
  }
  const fakeAsync = setupHost(t, { workspaceRegistry: asyncRegistry })
  assert.deepEqual((await stateOf(fakeAsync)).workspaces, [{ id: 'ws-async', title: 'Async', path: '/async' }])
  const throwingRegistry = { list() { throw new Error('boom') } }
  const fakeThrowing = setupHost(t, { workspaceRegistry: throwingRegistry })
  assert.deepEqual((await stateOf(fakeThrowing)).workspaces, [])
  const noEnvironments = { list: () => [{ id: 'ws-x', title: 'X', defaultEnvironmentId: 'e' }] }
  const fakeNoEnv = setupHost(t, { workspaceRegistry: noEnvironments })
  assert.deepEqual((await stateOf(fakeNoEnv)).workspaces, [{ id: 'ws-x', title: 'X', path: '' }])
  assert.deepEqual(await listWorkspaces({ get: () => undefined }), [])
})

test('GET task returns a public view and maps errors', async (t) => {
  const fake = setupHost(t)
  const created = await createTaskViaAction(fake, { title: 'Read me' })
  const taskId = created.json().view.task.id
  const res = await callRoute(routeFor(fake, ROUTE_PREFIX + 'task'), {
    url: ROUTE_PREFIX + 'task?taskId=' + encodeURIComponent(taskId),
  })
  assert.equal(res.status, 200)
  const payload = res.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.view.task.title, 'Read me')
  assert.deepEqual(payload.view.runs, [])
  assert.equal(payload.view.events.length, 1)
  assertNoSecrets(payload, 'task payload')
  const claimed = await fake.registeredTools.find((record) => record.tool.name === 'work_claim').tool.execute({ taskId }, { agent: { id: 'sess-1' } })
  assert.equal(typeof claimed.leaseToken, 'string')
  const withRun = (await callRoute(routeFor(fake, ROUTE_PREFIX + 'task'), { url: ROUTE_PREFIX + 'task?taskId=' + taskId })).json()
  assert.equal(withRun.view.task.status, 'in_progress')
  assert.equal(withRun.view.runs.length, 1)
  assert.equal(withRun.view.runs[0].status, 'running')
  assertNoSecrets(withRun, 'claimed task payload')
  const missing = await callRoute(routeFor(fake, ROUTE_PREFIX + 'task'), { url: ROUTE_PREFIX + 'task?taskId=task_missing' })
  assert.equal(missing.status, 404)
  assert.deepEqual(missing.json(), { ok: false, code: 'task_not_found', message: missing.json().message })
  const noQuery = await callRoute(routeFor(fake, ROUTE_PREFIX + 'task'), { url: ROUTE_PREFIX + 'task' })
  assert.equal(noQuery.status, 400)
  assert.equal(noQuery.json().code, 'invalid_input')
  const emptyQuery = await callRoute(routeFor(fake, ROUTE_PREFIX + 'task'), { url: ROUTE_PREFIX + 'task?taskId=' })
  assert.equal(emptyQuery.status, 400)
  assert.equal(emptyQuery.json().code, 'invalid_input')
  const postTask = await callRoute(routeFor(fake, ROUTE_PREFIX + 'task'), { method: 'POST', body: { taskId } })
  assert.equal(postTask.status, 405)
  assert.equal(postTask.json().code, 'method_not_allowed')
})

test('route guards require x-dsh-work, same-origin, JSON content type and a body limit', async (t) => {
  const fake = setupHost(t)
  const stateRoute = routeFor(fake, ROUTE_PREFIX + 'state')
  const actionRoute = routeFor(fake, ROUTE_PREFIX + 'action')
  const taskRoute = routeFor(fake, ROUTE_PREFIX + 'task')
  const noHeader = await callRoute(stateRoute, { guard: false })
  assert.equal(noHeader.status, 403)
  assert.deepEqual(noHeader.json(), { ok: false, code: 'forbidden', message: noHeader.json().message })
  const wrongHeader = await callRoute(stateRoute, { headers: { 'x-dsh-work': '2' } })
  assert.equal(wrongHeader.status, 403)
  assert.equal(wrongHeader.json().code, 'forbidden')
  const upperHeader = await callRoute(stateRoute, { headers: { 'X-DSH-Work': '1' } })
  assert.equal(upperHeader.status, 200)
  const taskNoHeader = await callRoute(taskRoute, { guard: false, url: ROUTE_PREFIX + 'task?taskId=x' })
  assert.equal(taskNoHeader.status, 403)
  const actionNoHeader = await callRoute(actionRoute, { guard: false, body: { action: 'create-task', title: 'X' } })
  assert.equal(actionNoHeader.status, 403)
  const allowedOrigin = await callRoute(stateRoute, { headers: { origin: 'http://127.0.0.1:60281', host: '127.0.0.1:60281' } })
  assert.equal(allowedOrigin.status, 200)
  const allowedHttps = await callRoute(stateRoute, { headers: { origin: 'https://Example.COM:443', host: 'example.com:443' } })
  assert.equal(allowedHttps.status, 200)
  const mismatchedOrigin = await callRoute(stateRoute, { headers: { origin: 'http://evil.example:60281', host: '127.0.0.1:60281' } })
  assert.equal(mismatchedOrigin.status, 403)
  assert.equal(mismatchedOrigin.json().code, 'forbidden')
  const nullOrigin = await callRoute(stateRoute, { headers: { origin: 'null', host: '127.0.0.1:60281' } })
  assert.equal(nullOrigin.status, 403)
  const missingHost = await callRoute(stateRoute, { headers: { origin: 'http://127.0.0.1:60281' } })
  assert.equal(missingHost.status, 403)
  const mismatchedAction = await callRoute(actionRoute, {
    method: 'POST',
    headers: { origin: 'http://evil.example', host: '127.0.0.1:60281' },
    body: { action: 'create-task', title: 'X' },
  })
  assert.equal(mismatchedAction.status, 403)
  const noContentType = await callRoute(actionRoute, {
    method: 'POST',
    contentType: false,
    body: { action: 'create-task', title: 'X' },
  })
  assert.equal(noContentType.status, 415)
  assert.equal(noContentType.json().code, 'unsupported_media_type')
  const textContentType = await callRoute(actionRoute, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: { action: 'create-task', title: 'X' },
  })
  assert.equal(textContentType.status, 415)
  const charsetContentType = await callRoute(actionRoute, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: { action: 'create-task', title: 'Charset ok' },
  })
  assert.equal(charsetContentType.status, 200)
  const tooLarge = await callRoute(actionRoute, {
    method: 'POST',
    rawBody: JSON.stringify({ action: 'create-task', title: 'x'.repeat(1024 * 1024 + 10) }),
  })
  assert.equal(tooLarge.status, 413)
  assert.equal(tooLarge.json().code, 'payload_too_large')
  const wrongMethod = await callRoute(actionRoute, { method: 'GET', url: ROUTE_PREFIX + 'action' })
  assert.equal(wrongMethod.status, 405)
  assert.equal(wrongMethod.json().code, 'method_not_allowed')
  const postState = await callRoute(stateRoute, { method: 'POST', body: {} })
  assert.equal(postState.status, 405)
  assert.equal(postState.json().code, 'method_not_allowed')
})

test('action route validates JSON bodies and maps protocol errors to HTTP statuses', async (t) => {
  const fake = setupHost(t)
  const actionRoute = routeFor(fake, ROUTE_PREFIX + 'action')
  const invalidJson = await callRoute(actionRoute, { method: 'POST', rawBody: '{not json' })
  assert.equal(invalidJson.status, 400)
  assert.equal(invalidJson.json().code, 'invalid_input')
  const emptyBody = await callRoute(actionRoute, { method: 'POST', rawBody: '' })
  assert.equal(emptyBody.status, 400)
  assert.equal(emptyBody.json().code, 'invalid_input')
  const arrayBody = await callRoute(actionRoute, { method: 'POST', rawBody: '[]' })
  assert.equal(arrayBody.status, 400)
  assert.equal(arrayBody.json().code, 'invalid_input')
  const noAction = await callRoute(actionRoute, { method: 'POST', body: { title: 'X' } })
  assert.equal(noAction.status, 400)
  assert.equal(noAction.json().code, 'invalid_input')
  const unknownAction = await callRoute(actionRoute, { method: 'POST', body: { action: 'claim-task', taskId: 'x' } })
  assert.equal(unknownAction.status, 400)
  assert.equal(unknownAction.json().code, 'invalid_input')
  for (const action of ['complete-task', 'accept-as-agent', 'heartbeat-task']) {
    const res = await callRoute(actionRoute, { method: 'POST', body: { action, taskId: 'x' } })
    assert.equal(res.status, 400, action + ' is not an HTTP action')
    assert.equal(res.json().code, 'invalid_input')
  }
  const badTitle = await createTaskViaAction(fake, { title: '   ' })
  assert.equal(badTitle.status, 400)
  assert.equal(badTitle.json().code, 'invalid_input')
  const unknownTask = await callRoute(actionRoute, {
    method: 'POST',
    body: { action: 'accept-task', taskId: 'task_missing' },
  })
  assert.equal(unknownTask.status, 404)
  assert.equal(unknownTask.json().code, 'task_not_found')
  const created = (await createTaskViaAction(fake, { title: 'For errors' })).json().view.task
  const notReview = await callRoute(actionRoute, {
    method: 'POST',
    body: { action: 'accept-task', taskId: created.id },
  })
  assert.equal(notReview.status, 409)
  assert.equal(notReview.json().code, 'task_not_in_review')
  const conflict = await callRoute(actionRoute, {
    method: 'POST',
    body: { action: 'assign-task', taskId: created.id, assignee: { kind: 'agent', id: 'a' }, expectedRevision: 99 },
  })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.json().code, 'revision_conflict')
  const badAssignee = await callRoute(actionRoute, {
    method: 'POST',
    body: { action: 'assign-task', taskId: created.id, assignee: { kind: 'agent' } },
  })
  assert.equal(badAssignee.status, 400)
  assert.equal(badAssignee.json().code, 'invalid_input')
  assert.deepEqual(Object.keys(conflict.json()).sort(), ['code', 'message', 'ok'])
})

test('human action flow: create, assign, comment, accept, reject, unblock, cancel', async (t) => {
  const fake = setupHost(t)
  const actionRoute = routeFor(fake, ROUTE_PREFIX + 'action')
  const callAction = (body) => callRoute(actionRoute, { method: 'POST', body })
  const tool = (name) => fake.registeredTools.find((record) => record.tool.name === name).tool
  const createdRes = await createTaskViaAction(fake, {
    title: '  Human flow  ',
    description: 'Details',
    priority: 'high',
    workspace: { workspaceId: 'ws-1', cwd: '/repo' },
    actor: { kind: 'agent', id: 'spoof' },
  })
  assert.equal(createdRes.status, 200)
  const created = createdRes.json().view
  const taskId = created.task.id
  assert.equal(created.task.title, 'Human flow')
  assert.equal(created.task.priority, 'high')
  assert.deepEqual(created.task.workspace, { workspaceId: 'ws-1', cwd: '/repo' })
  assert.deepEqual(created.task.createdBy, OWNER, 'HTTP actor is always the local human owner')
  const assigned = await callAction({ action: 'assign-task', taskId, assignee: { kind: 'session', id: 'sess-1' }, expectedRevision: 1 })
  assert.equal(assigned.status, 200)
  assert.deepEqual(assigned.json().view.task.assignee, { kind: 'session', id: 'sess-1' })
  assert.equal(assigned.json().view.task.revision, 2)
  const commented = await callAction({ action: 'comment-task', taskId, body: '  Please check  ' })
  assert.equal(commented.status, 200)
  assert.equal(commented.json().view.events.at(-1).type, 'task.commented')
  assert.equal(commented.json().view.events.at(-1).data.body, 'Please check')
  assert.deepEqual(commented.json().view.events.at(-1).actor, OWNER)
  const badComment = await callAction({ action: 'comment-task', taskId, body: '' })
  assert.equal(badComment.status, 400)
  const updated = await callAction({ action: 'update-task', taskId, title: '  Updated flow  ', description: 'New details', priority: 'urgent', blockedBy: [], expectedRevision: 3 })
  assert.equal(updated.status, 200)
  assert.equal(updated.json().view.task.title, 'Updated flow')
  assert.equal(updated.json().view.task.description, 'New details')
  assert.equal(updated.json().view.task.priority, 'urgent')
  assert.equal(updated.json().view.task.revision, 4)
  assert.equal(updated.json().view.events.at(-1).type, 'task.updated')
  assert.deepEqual(updated.json().view.events.at(-1).actor, OWNER)
  const badUpdate = await callAction({ action: 'update-task', taskId, status: 'done' })
  assert.equal(badUpdate.status, 400)
  assert.equal(badUpdate.json().code, 'invalid_input')
  const claimed = await tool('work_claim').execute({ taskId }, { agent: { id: 'sess-1' } })
  assert.equal(claimed.task.sessionId, 'sess-1')
  const notReview = await callAction({ action: 'accept-task', taskId })
  assert.equal(notReview.status, 409)
  const completed = await tool('work_complete').execute({ taskId, leaseToken: claimed.leaseToken, summary: 'done', evidence: ['e'] }, { agent: { id: 'sess-1' } })
  assert.equal(completed.task.status, 'review')
  const reviewConflict = await callAction({ action: 'accept-task', taskId, expectedRevision: 1 })
  assert.equal(reviewConflict.status, 409)
  assert.equal(reviewConflict.json().code, 'revision_conflict')
  const accepted = await callAction({ action: 'accept-task', taskId, expectedRevision: completed.task.revision, actor: { kind: 'agent', id: 'spoof' } })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.json().view.task.status, 'done')
  assert.deepEqual(accepted.json().view.task.result.acceptedBy, OWNER)
  const cancelDone = await callAction({ action: 'cancel-task', taskId })
  assert.equal(cancelDone.status, 409)
  assert.equal(cancelDone.json().code, 'invalid_state')
  const second = (await createTaskViaAction(fake, { title: 'Reject flow' })).json().view.task
  const secondClaim = await tool('work_claim').execute({ taskId: second.id }, { agent: { id: 'sess-2' } })
  await tool('work_complete').execute({ taskId: second.id, leaseToken: secondClaim.leaseToken, summary: 'try' }, { agent: { id: 'sess-2' } })
  const rejected = await callAction({ action: 'reject-task', taskId: second.id, reason: '  redo  ' })
  assert.equal(rejected.status, 200)
  assert.equal(rejected.json().view.task.status, 'open')
  assert.equal(rejected.json().view.task.result.rejectionReason, 'redo')
  const third = (await createTaskViaAction(fake, { title: 'Default reject' })).json().view.task
  const thirdClaim = await tool('work_claim').execute({ taskId: third.id }, { agent: { id: 'sess-3' } })
  await tool('work_complete').execute({ taskId: third.id, leaseToken: thirdClaim.leaseToken, summary: 'try' }, { agent: { id: 'sess-3' } })
  const defaultReject = await callAction({ action: 'reject-task', taskId: third.id })
  assert.equal(defaultReject.json().view.task.result.rejectionReason, 'changes requested')
  const fourth = (await createTaskViaAction(fake, { title: 'Block flow' })).json().view.task
  const fourthClaim = await tool('work_claim').execute({ taskId: fourth.id }, { agent: { id: 'sess-4' } })
  const blocked = await tool('work_block').execute({ taskId: fourth.id, leaseToken: fourthClaim.leaseToken, reason: 'need input' }, { agent: { id: 'sess-4' } })
  assert.equal(blocked.task.status, 'blocked')
  const unblocked = await callAction({ action: 'unblock-task', taskId: fourth.id })
  assert.equal(unblocked.status, 200)
  assert.equal(unblocked.json().view.task.status, 'open')
  assert.equal(unblocked.json().view.task.lastError, null)
  const fifth = (await createTaskViaAction(fake, { title: 'Cancel flow' })).json().view.task
  const fifthClaim = await tool('work_claim').execute({ taskId: fifth.id }, { agent: { id: 'sess-5' } })
  const cancelled = await callAction({ action: 'cancel-task', taskId: fifth.id, reason: 'drop it' })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.json().view.task.status, 'cancelled')
  assert.equal(cancelled.json().view.task.activeRunId, null)
  assert.equal(cancelled.json().view.runs[0].status, 'cancelled')
  assert.equal(cancelled.json().view.events.at(-1).data.reason, 'drop it')
  assertNoSecrets(cancelled.json(), 'cancel action response')
  const state = await stateOf(fake)
  assert.equal(state.tasks.find((task) => task.id === taskId).status, 'done')
  assertNoSecrets(state, 'state after human flow')
})

test('start-task action dispatches through sessionController and maps dispatch errors', async (t) => {
  const calls = { create: [], prompt: [] }
  const controller = {
    async create(request) {
      if (request.workspaceId !== undefined && request.cwd !== undefined) throw new Error('session.create accepts workspaceId or cwd, not both')
      calls.create.push(request)
      return { sessionId: 'session-new-1' }
    },
    async prompt(request, signal) {
      calls.prompt.push({ request, signal })
      return { accepted: true }
    },
  }
  const fake = setupHost(t, { sessionController: controller })
  const actionRoute = routeFor(fake, ROUTE_PREFIX + 'action')
  const callAction = (body) => callRoute(actionRoute, { method: 'POST', body })
  const task = (await createTaskViaAction(fake, { title: 'Run me', description: 'Do it', workspace: { workspaceId: 'ws-1', cwd: '/repo' } })).json().view.task
  const started = await callAction({ action: 'start-task', taskId: task.id, target: 'new-session' })
  assert.equal(started.status, 200)
  const payload = started.json()
  assert.equal(payload.ok, true)
  assert.equal(payload.sessionId, 'session-new-1')
  assert.equal(payload.view.task.status, 'in_progress')
  assert.equal(payload.view.task.sessionId, 'session-new-1')
  assert.equal(payload.view.task.attempts, 1)
  assertNoSecrets(payload, 'start-task response')
  assert.deepEqual(calls.create, [{ workspaceId: 'ws-1' }])
  assert.equal(calls.prompt.length, 1)
  assert.equal(calls.prompt[0].request.requestId, 'work:' + task.id + ':' + payload.view.task.activeRunId)
  assert.equal(calls.prompt[0].request.sessionId, 'session-new-1')
  assert.equal(calls.prompt[0].request.mode, 'queue')
  assert.ok(calls.prompt[0].request.content[0].text.includes(task.id))
  assert.ok(calls.prompt[0].request.content[0].text.includes('Do it'))
  assert.ok(calls.prompt[0].request.content[0].text.includes(calls.prompt[0].request.requestId.split(':')[2]))
  assert.equal(calls.prompt[0].signal instanceof AbortSignal, true)
  const task2 = (await createTaskViaAction(fake, { title: 'Existing session' })).json().view.task
  const started2 = await callAction({ action: 'start-task', taskId: task2.id, target: 'session', sessionId: 'session-existing' })
  assert.equal(started2.status, 200)
  assert.equal(started2.json().sessionId, 'session-existing')
  assert.equal(calls.create.length, 1)
  assert.equal(calls.prompt.length, 2)
  assert.equal(calls.prompt[1].request.sessionId, 'session-existing')
  const again = await callAction({ action: 'start-task', taskId: task.id, target: 'new-session' })
  assert.equal(again.status, 409)
  assert.equal(again.json().code, 'not_claimable')
  const missingTask = await callAction({ action: 'start-task', taskId: 'task_missing', target: 'new-session' })
  assert.equal(missingTask.status, 404)
  assert.equal(missingTask.json().code, 'task_not_found')
  const missingId = await callAction({ action: 'start-task', target: 'new-session' })
  assert.equal(missingId.status, 400)
  assert.equal(missingId.json().code, 'invalid_input')
})

test('start-task maps session_unavailable, session_create_failed and prompt_failed over HTTP', async (t) => {
  const noController = setupHost(t)
  const task = (await createTaskViaAction(noController, { title: 'No controller' })).json().view.task
  const unavailable = await callRoute(routeFor(noController, ROUTE_PREFIX + 'action'), {
    method: 'POST',
    body: { action: 'start-task', taskId: task.id, target: 'new-session' },
  })
  assert.equal(unavailable.status, 503)
  assert.deepEqual(unavailable.json(), { ok: false, code: 'session_unavailable', message: unavailable.json().message })
  const createFail = setupHost(t, { sessionController: { create() { throw new Error('create boom') }, prompt() { throw new Error('unused') } } })
  const task2 = (await createTaskViaAction(createFail, { title: 'Create fails' })).json().view.task
  const failed = await callRoute(routeFor(createFail, ROUTE_PREFIX + 'action'), {
    method: 'POST',
    body: { action: 'start-task', taskId: task2.id, target: 'new-session' },
  })
  assert.equal(failed.status, 502)
  assert.equal(failed.json().code, 'session_create_failed')
  assert.equal((await stateOf(createFail)).tasks.find((item) => item.id === task2.id).status, 'open')
  const promptFail = setupHost(t, { sessionController: { create: async () => ({ sessionId: 'session-p' }), prompt: async () => { throw new Error('prompt boom') } } })
  const task3 = (await createTaskViaAction(promptFail, { title: 'Prompt fails' })).json().view.task
  const promptFailed = await callRoute(routeFor(promptFail, ROUTE_PREFIX + 'action'), {
    method: 'POST',
    body: { action: 'start-task', taskId: task3.id, target: 'new-session' },
  })
  assert.equal(promptFailed.status, 502)
  assert.equal(promptFailed.json().code, 'prompt_failed')
  const view = (await callRoute(routeFor(promptFail, ROUTE_PREFIX + 'task'), { url: ROUTE_PREFIX + 'task?taskId=' + task3.id })).json().view
  assert.equal(view.task.status, 'open')
  assert.equal(view.task.lastError, 'prompt failed: prompt boom')
  assert.equal(view.runs[0].status, 'failed')
  assertNoSecrets(view, 'prompt failed view')
})

test('routeError maps every documented code and HTTP status', () => {
  const expected = {
    invalid_input: 400,
    task_not_found: 404,
    revision_conflict: 409,
    forbidden: 403,
    session_unavailable: 503,
    session_create_failed: 502,
    prompt_failed: 502,
    not_claimable: 409,
    task_not_ready: 409,
    invalid_lease: 409,
    task_not_in_review: 409,
    task_not_blocked: 409,
    invalid_state: 409,
  }
  for (const [code, status] of Object.entries(expected)) {
    const info = __internals.routeError(undefined, new WorkBoardError(code, 'message for ' + code))
    assert.equal(info.status, status, code + ' maps to ' + status)
    assert.equal(info.code, code)
    assert.equal(info.message, 'message for ' + code)
  }
  assert.equal(__internals.routeError(undefined, new WorkBoardError('something_else', 'msg')).status, 409)
  const internal = __internals.routeError(undefined, new Error('boom'))
  assert.deepEqual(internal, { status: 500, code: 'internal_error', message: 'boom' })
})

test('header guard helpers, body reader and human actor are defensive', async () => {
  assert.equal(getHeader({ headers: { 'X-Dsh-Work': '1' } }, 'x-dsh-work'), '1')
  assert.equal(getHeader({ headers: { 'x-dsh-work': ['1', '2'] } }, 'x-dsh-work'), '1, 2')
  assert.equal(getHeader({}, 'x-dsh-work'), undefined)
  assert.equal(getHeader(null, 'x'), undefined)
  assert.equal(checkGuard({ headers: { 'x-dsh-work': '1' } }), null)
  assert.equal(checkGuard({ headers: {} }).status, 403)
  assert.equal(checkGuard({ headers: { 'x-dsh-work': '1', origin: 'ftp://x', host: 'x' } }).status, 403)
  assert.deepEqual(humanActor(), OWNER)
  const req = {
    async *[Symbol.asyncIterator]() {
      yield Buffer.from('{"a":')
      yield Buffer.from('1}')
    },
  }
  assert.deepEqual(await readJsonBody(req), { a: 1 })
  const bigReq = {
    async *[Symbol.asyncIterator]() {
      yield Buffer.alloc(11, 97)
    },
  }
  await assert.rejects(() => readJsonBody(bigReq, 10), (error) => {
    assert.ok(error instanceof WorkBoardError)
    assert.equal(error.code, 'payload_too_large')
    return true
  })
  await assert.rejects(() => readJsonBody({ async *[Symbol.asyncIterator]() { yield Buffer.from('nope') } }, 100), (error) => {
    assert.equal(error.code, 'invalid_input')
    return true
  })
})

test('sweeper timer runs sweep and logs failures without throwing', (t) => {
  const realSetInterval = globalThis.setInterval
  const realClearInterval = globalThis.clearInterval
  const timers = []
  globalThis.setInterval = (fn, ms) => {
    const timer = { fn, ms, cleared: false, unref() { return this } }
    timers.push(timer)
    return timer
  }
  globalThis.clearInterval = (timer) => { if (timer) timer.cleared = true }
  t.after(() => {
    globalThis.setInterval = realSetInterval
    globalThis.clearInterval = realClearInterval
  })
  const fake = setupHost(t, { sweepMs: 10 })
  const originalSweep = fake.host.service.sweep.bind(fake.host.service)
  let calls = 0
  fake.host.service.sweep = () => {
    calls += 1
    return originalSweep()
  }
  timers[0].fn()
  assert.equal(calls, 1)
  fake.host.service.sweep = () => { throw new Error('sweep boom') }
  assert.doesNotThrow(() => timers[0].fn())
  assert.ok(fake.warnings.some((message) => message.includes('lease sweep failed')))
})

test('registered tools integrate with the same service as the HTTP routes', async (t) => {
  const fake = setupHost(t)
  const tool = (name) => fake.registeredTools.find((record) => record.tool.name === name).tool
  const created = await tool('work_create').execute({ title: 'From tool', description: 'Tool made' }, { agent: { id: 'sess-tool' } })
  const taskId = created.task.id
  assert.equal(created.task.createdBy.id, 'sess-tool')
  const claimed = await tool('work_claim').execute({ taskId }, { agent: { id: 'sess-tool' } })
  assert.equal(claimed.task.status, 'in_progress')
  const state = await stateOf(fake)
  assert.equal(state.board.stats.in_progress, 1)
  assert.equal(state.tasks[0].sessionId, 'sess-tool')
  assertNoSecrets(state, 'state route after tool claim')
  const taskView = (await callRoute(routeFor(fake, ROUTE_PREFIX + 'task'), { url: ROUTE_PREFIX + 'task?taskId=' + taskId })).json()
  assert.equal(taskView.view.task.activeRunId, claimed.task.activeRunId)
  assertNoSecrets(taskView, 'task route after tool claim')
  const done = await tool('work_complete').execute({ taskId, leaseToken: claimed.leaseToken, summary: 'tool done' }, { agent: { id: 'sess-tool' } })
  assert.equal(done.task.status, 'review')
  const accepted = await callRoute(routeFor(fake, ROUTE_PREFIX + 'action'), {
    method: 'POST',
    body: { action: 'accept-task', taskId, expectedRevision: done.task.revision },
  })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.json().view.task.status, 'done')
})

test('performAction works directly for action dispatch tests', async (t) => {
  const fake = setupHost(t)
  const created = await performAction(fake.host, { action: 'create-task', title: 'Direct' })
  assert.equal(created.view.task.title, 'Direct')
  await assert.rejects(() => performAction(fake.host, null), (error) => {
    assert.equal(error.code, 'invalid_input')
    return true
  })
  await assert.rejects(() => performAction(fake.host, { action: 'nope' }), (error) => {
    assert.equal(error.code, 'invalid_input')
    return true
  })
})
