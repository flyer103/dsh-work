import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pkgDir = path.resolve(__dirname, '..')
const clientPath = path.join(pkgDir, 'lib', 'client.js')
const source = fs.readFileSync(clientPath, 'utf8')

function createReactStub() {
  return {
    createElement(type, props, ...children) { return { type, props: props || null, children } },
    useState(initial) { return [typeof initial === 'function' ? initial() : initial, function () {}] },
    useEffect() {},
    useCallback(fn) { return fn },
    useRef(initial) { return { current: initial } },
    useMemo(fn) { return fn() },
  }
}

function loadClient() {
  let definition = null
  const previousWindow = globalThis.window
  globalThis.window = { __ModuleLoader__: { load(def) { definition = def } } }
  try {
    new Function(source)()
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  }
  assert.ok(definition, 'client bundle must call window.__ModuleLoader__.load')
  const required = []
  const requireStub = function (id) {
    required.push(id)
    if (id === 'react') return createReactStub()
    throw new Error('unexpected require: ' + id)
  }
  const mod = definition.factory(requireStub)
  return { definition, mod, required }
}

function createApplyContext() {
  const registrations = []
  const localeRegisters = []
  const effects = []
  let enDict = null
  const ctx = {
    effect(fn, label) {
      const dispose = fn()
      effects.push({ label, dispose })
      return dispose
    },
    locale: {
      register(ns, lang, dict) {
        localeRegisters.push({ ns, lang, dict })
        if (lang === 'en') enDict = dict
        return function () {}
      },
      bind(ns) {
        return function (key) {
          if (enDict && Object.prototype.hasOwnProperty.call(enDict, key)) return enDict[key]
          return key
        }
      },
    },
    slots: {
      inject(name, fn) { return fn() },
      register(config, component) {
        registrations.push({ config, component })
        return function () {}
      },
    },
    get() { return undefined },
  }
  return { ctx, registrations, localeRegisters, effects }
}

function jsonResponse(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data }
}

test('client bundle uses the ModuleLoader contract and only requires react', () => {
  const { definition, mod, required } = loadClient()
  assert.equal(definition.id, '@flyer103/dsh-work')
  assert.equal(typeof definition.factory, 'function')
  assert.equal(typeof mod.apply, 'function')
  assert.deepEqual(Array.from(mod.inject), ['slots', 'locale'])
  assert.deepEqual(required, ['react'])
})

test('apply registers main panel, sidebar entry, and both locales', () => {
  const { mod } = loadClient()
  const { ctx, registrations, localeRegisters, effects } = createApplyContext()
  mod.apply(ctx)
  assert.equal(localeRegisters.length, 2)
  const enReg = localeRegisters.find(function (entry) { return entry.lang === 'en' })
  const zhReg = localeRegisters.find(function (entry) { return entry.lang === 'zh' })
  assert.ok(enReg && zhReg)
  assert.equal(enReg.ns, 'dsh-work')
  assert.equal(zhReg.ns, 'dsh-work')
  assert.equal(enReg.dict, mod.__internals.EN)
  assert.equal(zhReg.dict, mod.__internals.ZH)
  const main = registrations.find(function (entry) { return entry.config.name === 'main' })
  assert.ok(main)
  assert.equal(main.config.key, 'dsh-work')
  assert.equal(main.config.locale, 'dsh-work')
  assert.equal(typeof main.component, 'function')
  const sidebar = registrations.find(function (entry) { return entry.config.name === 'sidebar.panellist' })
  assert.ok(sidebar)
  assert.equal(sidebar.config.id, 'dsh-work')
  assert.equal(sidebar.config.order, 45)
  assert.equal(sidebar.config.locale, 'dsh-work')
  assert.equal(typeof sidebar.config.label, 'function')
  assert.equal(sidebar.config.label(), 'Work board')
  assert.equal(typeof sidebar.component, 'function')
  assert.equal(mod.__internals.PANEL_ID, 'dsh-work')
  assert.equal(effects.length, 5)
  for (const effect of effects) {
    if (typeof effect.dispose === 'function') effect.dispose()
  }
})

test('locale dictionaries are complete and cover every referenced UI key', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const enKeys = Object.keys(api.EN).sort()
  const zhKeys = Object.keys(api.ZH).sort()
  assert.deepEqual(enKeys, zhKeys)
  assert.ok(enKeys.length > 80)
  for (const key of enKeys) {
    assert.equal(typeof api.EN[key], 'string', 'EN ' + key)
    assert.equal(typeof api.ZH[key], 'string', 'ZH ' + key)
    assert.ok(api.EN[key].length > 0, 'EN ' + key + ' empty')
    assert.ok(api.ZH[key].length > 0, 'ZH ' + key + ' empty')
  }
  for (const key of ['panel', 'title', 'subtitle', 'loading', 'retry', 'dismiss', 'form.titleRequired', 'detail.copy', 'action.newSession', 'action.accept', 'action.reject', 'action.unblock', 'action.cancel']) {
    assert.ok(enKeys.includes(key), 'missing ' + key)
    assert.notEqual(api.EN[key], api.ZH[key])
  }
  for (const status of api.STATUSES) assert.ok(enKeys.includes('status.' + status))
  for (const priority of api.PRIORITIES) assert.ok(enKeys.includes('priority.' + priority))
  for (const runStatus of api.RUN_STATUSES) assert.ok(enKeys.includes('run.status.' + runStatus))
  for (const kind of ['agent', 'session', 'human', 'system']) assert.ok(enKeys.includes('assignee.kind.' + kind))
  assert.ok(enKeys.includes('assignee.unassigned'))
  for (const type of ['task.created', 'task.assigned', 'task.commented', 'task.claimed', 'run.heartbeat', 'run.completed', 'run.blocked', 'run.failed', 'run.expired', 'task.accepted', 'task.rejected', 'task.unblocked', 'task.cancelled']) {
    assert.ok(enKeys.includes('event.' + type), 'missing event.' + type)
  }
  const regex = /\bt\('([a-zA-Z0-9_.-]+)'\)/g
  let match
  let checked = 0
  while ((match = regex.exec(source)) !== null) {
    checked += 1
    assert.ok(Object.prototype.hasOwnProperty.call(api.EN, match[1]), 'EN missing static key ' + match[1])
    assert.ok(Object.prototype.hasOwnProperty.call(api.ZH, match[1]), 'ZH missing static key ' + match[1])
  }
  assert.ok(checked > 30, 'expected to find static locale keys')
})

test('API helpers send guard headers and exact action payloads', async () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const previousFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async function (url, init) {
    calls.push({ url, init })
    if (String(url).startsWith('/dsh-work/api/state')) {
      return jsonResponse({ ok: true, state: { board: { name: 'Board', stats: {} }, tasks: [], workspaces: [], serverTime: 123 } })
    }
    if (String(url).startsWith('/dsh-work/api/task')) {
      return jsonResponse({ ok: true, view: { task: { id: 'task_1' }, runs: [], events: [] } })
    }
    const body = JSON.parse(init.body)
    if (body.action === 'start-task') {
      return jsonResponse({ ok: true, view: { task: { id: body.taskId } }, sessionId: 'session-1' })
    }
    return jsonResponse({ ok: true, view: { task: { id: body.taskId || 'task_x' } } })
  }
  try {
    const state = await api.loadState()
    assert.equal(state.board.name, 'Board')
    assert.equal(calls[0].url, '/dsh-work/api/state')
    assert.equal(calls[0].init.method, 'GET')
    assert.equal(calls[0].init.headers['x-dsh-work'], '1')
    assert.equal(calls[0].init.headers.accept, 'application/json')

    const view = await api.loadTask('task/1 x')
    assert.equal(calls[1].url, '/dsh-work/api/task?taskId=task%2F1%20x')
    assert.equal(calls[1].init.method, 'GET')
    assert.equal(calls[1].init.headers['x-dsh-work'], '1')
    assert.equal(view.task.id, 'task_1')

    const created = await api.createTask({ title: '  Build board  ', description: 'details', priority: 'high', workspace: { workspaceId: 'ws-1', cwd: '/work/ws-1' } })
    assert.equal(created.ok, true)
    assert.equal(calls[2].url, '/dsh-work/api/action')
    assert.equal(calls[2].init.method, 'POST')
    assert.equal(calls[2].init.headers['x-dsh-work'], '1')
    assert.equal(calls[2].init.headers['content-type'], 'application/json')
    assert.deepEqual(JSON.parse(calls[2].init.body), {
      action: 'create-task',
      title: 'Build board',
      description: 'details',
      priority: 'high',
      workspace: { workspaceId: 'ws-1', cwd: '/work/ws-1' },
    })

    await api.createTask({ title: 'Minimal' })
    assert.deepEqual(JSON.parse(calls[3].init.body), { action: 'create-task', title: 'Minimal', description: '', priority: 'normal' })
    assert.equal(Object.prototype.hasOwnProperty.call(JSON.parse(calls[3].init.body), 'workspace'), false)

    await api.createTask({ title: 'Fallback', priority: 'bogus', workspace: null })
    assert.equal(JSON.parse(calls[4].init.body).priority, 'normal')

    const startedNew = await api.startTask('task_1')
    assert.equal(startedNew.sessionId, 'session-1')
    assert.deepEqual(JSON.parse(calls[5].init.body), { action: 'start-task', taskId: 'task_1', target: 'new-session' })

    await api.startTask('task_1', { sessionId: '  session 9  ' })
    assert.deepEqual(JSON.parse(calls[6].init.body), { action: 'start-task', taskId: 'task_1', target: 'session', sessionId: 'session 9' })

    await api.assignTask('task_1', { kind: 'agent', id: '  agent-7  ' })
    assert.deepEqual(JSON.parse(calls[7].init.body), { action: 'assign-task', taskId: 'task_1', assignee: { kind: 'agent', id: 'agent-7' } })

    await api.assignTask('task_1', { kind: 'session', id: 'session-3' })
    assert.deepEqual(JSON.parse(calls[8].init.body), { action: 'assign-task', taskId: 'task_1', assignee: { kind: 'session', id: 'session-3' } })

    await api.acceptTask('task_1')
    assert.deepEqual(JSON.parse(calls[9].init.body), { action: 'accept-task', taskId: 'task_1' })

    await api.rejectTask('task_1')
    assert.deepEqual(JSON.parse(calls[10].init.body), { action: 'reject-task', taskId: 'task_1' })

    await api.rejectTask('task_1', '  please add tests  ')
    assert.deepEqual(JSON.parse(calls[11].init.body), { action: 'reject-task', taskId: 'task_1', reason: 'please add tests' })

    await api.unblockTask('task_1')
    assert.deepEqual(JSON.parse(calls[12].init.body), { action: 'unblock-task', taskId: 'task_1' })

    await api.cancelTask('task_1')
    assert.deepEqual(JSON.parse(calls[13].init.body), { action: 'cancel-task', taskId: 'task_1' })

    for (const call of calls) {
      assert.equal(call.init.headers['x-dsh-work'], '1', 'guard header on ' + call.url)
    }
    for (const call of calls.slice(2)) {
      assert.equal(call.init.method, 'POST')
      assert.equal(call.init.headers['content-type'], 'application/json')
      assert.equal(typeof call.init.body, 'string')
    }
  } finally {
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
  }
})

test('API helpers surface server error codes and non-JSON failures', async () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const previousFetch = globalThis.fetch
  try {
    globalThis.fetch = async function () {
      return { ok: false, status: 409, json: async () => ({ ok: false, code: 'revision_conflict', message: 'Task changed' }) }
    }
    await assert.rejects(function () { return api.acceptTask('task_1') }, function (error) {
      assert.equal(error.message, 'Task changed')
      assert.equal(error.code, 'revision_conflict')
      return true
    })
    globalThis.fetch = async function () {
      return { ok: true, status: 200, json: async () => ({ ok: false, code: 'invalid_input', message: 'Bad title' }) }
    }
    await assert.rejects(function () { return api.createTask({ title: '' }) }, function (error) {
      assert.equal(error.message, 'Bad title')
      assert.equal(error.code, 'invalid_input')
      return true
    })
    globalThis.fetch = async function () {
      return { ok: false, status: 500, json: async () => { throw new SyntaxError('not json') } }
    }
    await assert.rejects(function () { return api.loadState() }, { message: 'HTTP 500' })
  } finally {
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
  }
})

test('status to actions mapping matches the board contract', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  assert.deepEqual(Array.from(api.actionsForStatus('open')), ['run-new', 'run-session', 'assign', 'cancel'])
  assert.deepEqual(Array.from(api.actionsForStatus('in_progress')), ['cancel'])
  assert.deepEqual(Array.from(api.actionsForStatus('review')), ['accept', 'reject'])
  assert.deepEqual(Array.from(api.actionsForStatus('blocked')), ['unblock', 'cancel'])
  assert.deepEqual(Array.from(api.actionsForStatus('done')), [])
  assert.deepEqual(Array.from(api.actionsForStatus('cancelled')), [])
  assert.deepEqual(Array.from(api.actionsForStatus('unknown')), [])
  assert.deepEqual(api.capabilities('open'), { runNew: true, runSession: true, assign: true, accept: false, reject: false, unblock: false, cancel: true })
  assert.deepEqual(api.capabilities('in_progress'), { runNew: false, runSession: false, assign: false, accept: false, reject: false, unblock: false, cancel: true })
  assert.deepEqual(api.capabilities('review'), { runNew: false, runSession: false, assign: false, accept: true, reject: true, unblock: false, cancel: false })
  assert.deepEqual(api.capabilities('blocked'), { runNew: false, runSession: false, assign: false, accept: false, reject: false, unblock: true, cancel: true })
  assert.deepEqual(api.capabilities('done'), { runNew: false, runSession: false, assign: false, accept: false, reject: false, unblock: false, cancel: false })
  assert.deepEqual(api.capabilities('cancelled'), { runNew: false, runSession: false, assign: false, accept: false, reject: false, unblock: false, cancel: false })
  assert.equal(new Set(api.STATUSES).size, 6)
})

test('stats and formatting helpers tolerate host gaps', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const stats = api.computeStats([{ status: 'open' }, { status: 'open' }, { status: 'review' }, { status: 'weird' }, null])
  assert.equal(stats.total, 5)
  assert.equal(stats.open, 2)
  assert.equal(stats.review, 1)
  assert.equal(stats.blocked, 0)
  assert.equal(stats.done, 0)
  const t = function (key) { return key }
  assert.equal(api.formatAssignee({ kind: 'unassigned' }, t), 'assignee.unassigned')
  assert.equal(api.formatAssignee({ kind: 'agent', id: 'a1' }, t), 'assignee.kind.agent · a1')
  assert.equal(api.formatWorkspace(null, t), 'detail.none')
  assert.equal(api.formatWorkspace({ workspaceId: 'ws', cwd: '/x' }, t), 'ws · /x')
  assert.equal(api.workspaceOptionValue({ id: 'w1', title: 'One', path: '/one' }), 'w1')
  assert.deepEqual(api.toTaskWorkspace({ id: 'w1', title: 'One', path: '/one' }), { workspaceId: 'w1', cwd: '/one' })
  assert.equal(api.toTaskWorkspace({ title: 'No path' }), null)
  assert.equal(api.POLL_MS, 3000)
  assert.ok(api.CSS.includes('--dsw-alias-label-primary'))
  assert.ok(api.CSS.includes('.dw-root'))
  assert.ok(!/<iframe/i.test(api.CSS))
})

test('package metadata, detail doc, and icon exist', () => {
  const en = JSON.parse(fs.readFileSync(path.join(pkgDir, 'locale', 'en.json'), 'utf8'))
  const zh = JSON.parse(fs.readFileSync(path.join(pkgDir, 'locale', 'zh.json'), 'utf8'))
  for (const meta of [en.meta, zh.meta]) {
    assert.equal(typeof meta.title, 'string')
    assert.ok(meta.title.length > 0)
    assert.equal(typeof meta.description, 'string')
    assert.ok(meta.description.length > 0)
    assert.equal(meta.detail, 'docs/DETAIL.md')
  }
  assert.notEqual(en.meta.title, zh.meta.title)
  const svg = fs.readFileSync(path.join(pkgDir, 'icon.svg'), 'utf8')
  assert.match(svg, /^<svg[\s>]/)
  assert.ok(svg.length <= 256 * 1024)
  assert.ok(svg.includes('</svg>'))
  assert.ok(!/<script/i.test(svg))
  assert.ok(!/<image/i.test(svg))
  assert.ok(!/href\s*=/.test(svg))
  assert.ok(fs.existsSync(path.join(pkgDir, 'docs', 'DETAIL.md')))
  const detail = fs.readFileSync(path.join(pkgDir, 'docs', 'DETAIL.md'), 'utf8')
  assert.ok(detail.length > 100)
})

test('assign payload supports clearing to unassigned', () => {
  const { mod } = loadClient()
  const build = mod.__internals.buildAssignPayload
  assert.deepEqual(build('t1', { kind: 'unassigned' }), { action: 'assign-task', taskId: 't1', assignee: { kind: 'unassigned' } })
  assert.deepEqual(build('t1', { kind: 'session', id: '  s1  ', name: ' Worker ' }), { action: 'assign-task', taskId: 't1', assignee: { kind: 'session', id: 's1', name: 'Worker' } })
})
