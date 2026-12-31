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
  assert.equal(registrations.some(function (entry) { return entry.config.name === 'settings.section' }), false, 'agent settings belong inside the plugin panel, not DSH Settings')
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
  assert.ok(enKeys.length > 120)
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
  for (const key of ['filter.label', 'filter.active', 'filter.completed', 'filter.all', 'filter.accessible', 'empty.cta', 'card.selected', 'card.accessible', 'card.attemptN', 'card.snippetQuestion', 'card.snippetRejected', 'form.cancel', 'detail.copySession', 'detail.copiedLabel', 'detail.attempts', 'detail.activity', 'detail.activitySummary', 'detail.context', 'detail.showMore', 'detail.showLess', 'actions.more', 'action.assignedSession', 'action.runExistingOpen', 'action.sessionHint', 'action.assignOpen', 'action.assignHint', 'action.assigneeIdHint', 'action.assignedHumanNote', 'action.needsHumanDecision', 'action.rejectOpen', 'action.rejectTask', 'action.unblockWithoutAnswer', 'action.cancelOpen', 'action.cancelConfirmTitle', 'action.cancelConfirmBody', 'action.cancelKeep', 'action.editOpen', 'action.editHeading', 'action.blockedByLabel', 'action.blockedByPlaceholder', 'action.blockedByHint', 'action.save', 'action.saving', 'action.updated']) {
    assert.ok(enKeys.includes(key), 'missing ' + key)
    assert.notEqual(api.EN[key], api.ZH[key], key + ' should be localized')
  }
  for (const status of api.STATUSES) assert.ok(enKeys.includes('status.' + status))
  for (const priority of api.PRIORITIES) assert.ok(enKeys.includes('priority.' + priority))
  for (const runStatus of api.RUN_STATUSES) assert.ok(enKeys.includes('run.status.' + runStatus))
  for (const kind of ['agent', 'session', 'human', 'system']) assert.ok(enKeys.includes('assignee.kind.' + kind))
  assert.ok(enKeys.includes('assignee.unassigned'))
  for (const type of ['task.created', 'task.assigned', 'task.updated', 'task.commented', 'task.claimed', 'run.heartbeat', 'run.completed', 'run.blocked', 'run.failed', 'run.expired', 'task.accepted', 'task.rejected', 'task.unblocked', 'task.cancelled']) {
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
  assert.deepEqual(Array.from(api.actionsForStatus('open')), ['run-new', 'run-session', 'edit', 'assign', 'cancel'])
  assert.deepEqual(Array.from(api.actionsForStatus('in_progress')), ['edit', 'cancel'])
  assert.deepEqual(Array.from(api.actionsForStatus('review')), ['accept', 'reject', 'edit'])
  assert.deepEqual(Array.from(api.actionsForStatus('blocked')), ['unblock', 'edit', 'cancel'])
  assert.deepEqual(Array.from(api.actionsForStatus('done')), [])
  assert.deepEqual(Array.from(api.actionsForStatus('cancelled')), [])
  assert.deepEqual(Array.from(api.actionsForStatus('unknown')), [])
  assert.deepEqual(api.capabilities('open'), { runNew: true, runSession: true, assign: true, edit: true, accept: false, reject: false, unblock: false, cancel: true })
  assert.deepEqual(api.capabilities('in_progress'), { runNew: false, runSession: false, assign: false, edit: true, accept: false, reject: false, unblock: false, cancel: true })
  assert.deepEqual(api.capabilities('review'), { runNew: false, runSession: false, assign: false, edit: true, accept: true, reject: true, unblock: false, cancel: false })
  assert.deepEqual(api.capabilities('blocked'), { runNew: false, runSession: false, assign: false, edit: true, accept: false, reject: false, unblock: true, cancel: true })
  assert.deepEqual(api.capabilities('done'), { runNew: false, runSession: false, assign: false, edit: false, accept: false, reject: false, unblock: false, cancel: false })
  assert.deepEqual(api.capabilities('cancelled'), { runNew: false, runSession: false, assign: false, edit: false, accept: false, reject: false, unblock: false, cancel: false })
  assert.equal(new Set(api.STATUSES).size, 6)
})

test('filter groups, live counts, and post-action filter switching', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  assert.deepEqual(Array.from(api.FILTERS), ['active', 'completed', 'all'])
  assert.deepEqual(api.statusesForFilter('active'), ['blocked', 'review', 'open', 'in_progress'])
  assert.deepEqual(api.statusesForFilter('completed'), ['done', 'cancelled'])
  assert.deepEqual(api.statusesForFilter('all'), Array.from(api.STATUSES))
  assert.deepEqual(api.statusesForFilter('unknown'), [])
  const tasks = [
    { id: 't1', status: 'open', priority: 'normal' },
    { id: 't2', status: 'in_progress', priority: 'normal' },
    { id: 't3', status: 'review', priority: 'normal' },
    { id: 't4', status: 'blocked', priority: 'normal' },
    { id: 't5', status: 'done', priority: 'normal' },
    { id: 't6', status: 'cancelled', priority: 'normal' },
    { id: 't7', status: 'weird', priority: 'normal' },
    null,
  ]
  assert.deepEqual(api.filterCounts(tasks), { active: 4, completed: 2, all: 6 })
  assert.deepEqual(api.tasksForFilter(tasks, 'active').map((task) => task.id), ['t1', 't2', 't3', 't4'])
  assert.deepEqual(api.tasksForFilter(tasks, 'completed').map((task) => task.id), ['t5', 't6'])
  assert.equal(api.tasksForFilter(tasks, 'all').length, 6)
  assert.equal(api.statusInFilter('open', 'active'), true)
  assert.equal(api.statusInFilter('done', 'active'), false)
  assert.equal(api.statusInFilter('done', 'all'), true)
  assert.equal(api.filterAfterAction('create'), 'active')
  assert.equal(api.filterAfterAction('run-new'), 'active')
  assert.equal(api.filterAfterAction('run-assigned'), 'active')
  assert.equal(api.filterAfterAction('run-session'), 'active')
  assert.equal(api.filterAfterAction('start'), 'active')
  assert.equal(api.filterAfterAction('reject'), 'active')
  assert.equal(api.filterAfterAction('unblock'), 'active')
  assert.equal(api.filterAfterAction('accept'), 'completed')
  assert.equal(api.filterAfterAction('cancel'), 'completed')
  assert.equal(api.filterAfterAction('assign'), null)
  assert.equal(api.filterAfterAction('unknown'), null)
})

test('primary actions and progressive disclosure follow the status matrix', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const cases = [
    { status: 'open', assignee: { kind: 'unassigned' }, primary: 'run-new', secondary: ['run-session'], overflow: ['edit', 'assign', 'cancel'] },
    { status: 'open', assignee: undefined, primary: 'run-new', secondary: ['run-session'], overflow: ['edit', 'assign', 'cancel'] },
    { status: 'open', assignee: { kind: 'agent', id: 's1' }, primary: 'run-assigned', secondary: ['run-session'], overflow: ['edit', 'assign', 'cancel'] },
    { status: 'open', assignee: { kind: 'session', id: ' s2 ' }, primary: 'run-assigned', secondary: ['run-session'], overflow: ['edit', 'assign', 'cancel'] },
    { status: 'open', assignee: { kind: 'human', id: 'h1' }, primary: null, secondary: [], overflow: ['edit', 'assign', 'cancel'] },
    { status: 'in_progress', assignee: { kind: 'agent', id: 's1' }, primary: null, secondary: [], overflow: ['edit', 'cancel'] },
    { status: 'review', assignee: { kind: 'unassigned' }, primary: 'accept', secondary: ['reject'], overflow: ['edit'] },
    { status: 'blocked', assignee: { kind: 'unassigned' }, primary: 'unblock', secondary: [], overflow: ['edit', 'cancel'] },
    { status: 'done', assignee: { kind: 'unassigned' }, primary: null, secondary: [], overflow: [] },
    { status: 'cancelled', assignee: { kind: 'unassigned' }, primary: null, secondary: [], overflow: [] },
  ]
  for (const entry of cases) {
    const label = entry.status + ':' + api.normalizeAssigneeKind(entry.assignee)
    assert.equal(api.primaryActionForStatus(entry.status, entry.assignee), entry.primary, label + ' primary')
    assert.deepEqual(api.actionGroupsForTask({ status: entry.status, assignee: entry.assignee }), {
      primary: entry.primary ? [entry.primary] : [],
      secondary: entry.secondary,
      overflow: entry.overflow,
    }, label + ' groups')
  }
  assert.equal(api.primaryActionForStatus('unknown', { kind: 'unassigned' }), null)
  assert.equal(api.primaryActionForStatus('open', null), 'run-new')
  assert.equal(api.primaryActionForStatus('blocked', { kind: 'unassigned' }, { hasQuestion: true }), 'answer')
  assert.deepEqual(api.actionGroupsForTask({ status: 'blocked', assignee: { kind: 'unassigned' } }, { hasQuestion: true }), {
    primary: ['answer'],
    secondary: [],
    overflow: ['unblock', 'edit', 'cancel'],
  })
  assert.equal(api.taskHasBlockQuestion([{ status: 'blocked', question: { text: 'Which path should the note take?' } }]), true)
  assert.equal(api.taskHasBlockQuestion([{ status: 'blocked', question: { options: [{ label: 'Keep the documented scope' }] } }]), true)
  assert.equal(api.taskHasBlockQuestion([{ status: 'blocked', reason: 'waiting on a decision' }]), false)
  assert.deepEqual(api.detailSectionOrder('open'), ['description', 'result', 'reviews', 'executions', 'context', 'activity'])
  assert.deepEqual(api.detailSectionOrder('in_progress'), ['description', 'result', 'reviews', 'executions', 'context', 'activity'])
  assert.deepEqual(api.detailSectionOrder('review'), ['result', 'reviews', 'executions', 'context', 'activity'])
  assert.deepEqual(api.detailSectionOrder('done'), ['result', 'reviews', 'executions', 'context', 'activity'])
  assert.deepEqual(api.detailSectionOrder('blocked'), ['result', 'reviews', 'executions', 'context', 'activity'])
  assert.deepEqual(api.detailSectionOrder('cancelled'), ['result', 'reviews', 'executions', 'context', 'activity'])
  assert.equal(api.normalizeAssigneeKind(null), 'unassigned')
  assert.equal(api.normalizeAssigneeKind({ kind: '' }), 'unassigned')
  assert.equal(api.normalizeAssigneeKind({ kind: 'human' }), 'human')
  assert.equal(api.assignedSessionId({ kind: 'agent', id: '  a1  ' }), 'a1')
  assert.equal(api.assignedSessionId({ kind: 'session', id: 's1' }), 's1')
  assert.equal(api.assignedSessionId({ kind: 'human', id: 'h1' }), '')
  assert.equal(api.assignedSessionId({ kind: 'unassigned' }), '')
  assert.equal(api.assignedSessionId(null), '')
})

test('escape, focus, and modal disclosure helpers are pure and tolerant', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  assert.equal(api.escapeAction({ sheetOpen: true, inspectorOpen: true, busy: '' }), 'sheet')
  assert.equal(api.escapeAction({ sheetOpen: true, inspectorOpen: true, busy: 'create' }), null)
  assert.equal(api.escapeAction({ sheetOpen: true, inspectorOpen: true, busy: 'accept' }), 'sheet')
  assert.equal(api.escapeAction({ sheetOpen: false, inspectorOpen: true, busy: 'accept' }), 'inspector')
  assert.equal(api.escapeAction({ sheetOpen: false, inspectorOpen: false, busy: '' }), null)
  assert.equal(api.escapeAction(null), null)
  let focused = 0
  assert.equal(api.focusElement(null), false)
  assert.equal(api.focusElement({ focus() { focused += 1 } }), true)
  assert.equal(focused, 1)
  assert.equal(api.focusElement({ focus() { throw new Error('blocked') } }), false)
  assert.equal(api.restoreFocus({ focus() { focused += 1 } }, null), true)
  assert.equal(focused, 2)
  const disconnected = { isConnected: false, focus() { focused += 1 } }
  const fallback = { focus() { focused += 1 } }
  assert.equal(api.restoreFocus(disconnected, fallback), true)
  assert.equal(focused, 3)
  assert.equal(api.restoreFocus(disconnected, null), false)
  assert.equal(api.restoreFocus(null, null), false)
})

test('client source and CSS encode the HIG interaction contract', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const names = ['API_STATE', 'API_TASK', 'API_ACTION', 'GUARD_HEADERS', 'POLL_MS', 'STATUSES', 'PRIORITIES', 'RUN_STATUSES', 'ACTIONS_BY_STATUS', 'EN', 'ZH', 'CSS', 'readJsonResponse', 'requestJson', 'loadState', 'loadTask', 'buildCreateTaskPayload', 'createTask', 'buildAssignPayload', 'assignTask', 'buildUpdatePayload', 'updateTask', 'buildStartPayload', 'startTask', 'buildRunAgentPayload', 'runAgent', 'buildSetTaskAgentsPayload', 'setTaskAgents', 'buildRejectPayload', 'rejectTask', 'acceptTask', 'unblockTask', 'cancelTask', 'actionsForStatus', 'capabilities', 'computeStats', 'formatActor', 'formatAssignee', 'formatWorkspace', 'formatArtifact', 'summarizeEventData', 'formatTimestamp', 'uiLocale', 'isSafeHttpUrl', 'renderMarkdown', 'firstContentLine', 'cardSnippet', 'detailSectionOrder', 'taskHasBlockQuestion', 'isLongSection', 'MarkdownView', 'CollapsibleBlock', 'MarkdownSection', 'workspaceOptionValue', 'toTaskWorkspace', 'compareTasks', 'copyText', 'WorkBoardPage', 'TaskDetail', 'TaskBoard', 'TaskCard', 'CreateTaskForm', 'WorkBoardIcon', 'FILTERS', 'FILTER_STATUSES', 'statusesForFilter', 'statusInFilter', 'tasksForFilter', 'filterCounts', 'filterAfterAction', 'normalizeAssigneeKind', 'assignedSessionId', 'discoverAgents', 'saveEnvironment', 'deleteEnvironment', 'environmentList', 'environmentById', 'environmentSummary', 'agentEnvironmentId', 'agentEnvironment', 'agentEnvironmentName', 'agentSelectionLabel', 'buildEnvironmentDiscovery', 'executionActorForAgent', 'agentCanClaimTask', 'eligibleAgentsForTask', 'taskAgentSelection', 'selectedReviewAgentIds', 'defaultExecutionAgentId', 'reviewSelectionPatch', 'reviewAgentIdsForRun', 'agentInvocationForPreset', 'agentPresetFor', 'agentSummary', 'primaryActionForStatus', 'actionGroupsForTask', 'escapeAction', 'focusElement', 'restoreFocus', 'NewTaskSheet', 'AgentsSettingsPage']
  for (const name of names) {
    assert.ok(Object.prototype.hasOwnProperty.call(api, name), 'missing export ' + name)
  }
  assert.equal(typeof api.NewTaskSheet, 'function')
  assert.equal(typeof api.TaskCard, 'function')
  assert.ok(!/role:\s*['"]checkbox['"]/.test(source), 'cards and controls must not use checkbox roles')
  const taskCardSource = source.slice(source.indexOf('function TaskCard'), source.indexOf('function TaskBoard'))
  assert.ok(!/type:\s*['"]checkbox['"]/.test(taskCardSource), 'task cards must not use checkbox inputs')
  assert.ok(/aria-pressed/.test(taskCardSource), 'task cards must be pressed-state buttons')
  assert.ok(source.includes("'aria-pressed'"), 'selection/filter controls need aria-pressed')
  assert.ok(source.includes("role: 'group'"), 'filter group needs a group role')
  assert.ok(source.includes("role: 'dialog'"), 'new task sheet needs dialog semantics')
  assert.ok(source.includes("'aria-modal': 'true'"), 'new task sheet needs aria-modal')
  assert.ok(source.includes("'aria-labelledby': titleId"), 'dialog needs a labelled heading')
  assert.ok(source.includes('autoFocus: true'), 'title input must autofocus')
  assert.ok(source.includes("h('details'"), 'activity must use native details')
  assert.ok(source.includes("'aria-expanded'"), 'disclosures need aria-expanded')
  assert.ok(source.includes("role: 'alert'"), 'errors need role=alert')
  assert.ok(source.includes("role: 'status'"), 'copy feedback needs a status message')
  assert.ok(/sheetOpen \? h\(NewTaskSheet/.test(source), 'new task sheet must be conditionally rendered')
  assert.ok(!source.includes('snapshot ? h(CreateTaskForm'), 'create form must not be permanently open')
  assert.ok(source.includes('.dw-root'))
  assert.ok(api.CSS.includes('--dsw-alias-label-primary'))
  assert.ok(api.CSS.includes('prefers-reduced-motion'))
  assert.ok(api.CSS.includes('grid-auto-flow: column'))
  assert.ok(api.CSS.includes('minmax(15.5rem, 1fr)'))
  assert.ok(api.CSS.includes('overflow-x: auto'))
  assert.ok(!api.CSS.includes('max-width: 1279px'))
  assert.ok(api.CSS.includes('max-width: 899px'))
  assert.ok(api.CSS.includes('max-width: 559px'))
  assert.ok(api.CSS.includes('31.25rem'))
  assert.ok(api.CSS.includes('minmax(16.5rem, 1fr)'))
  assert.ok(api.CSS.includes('minmax(15.5rem, 15.5rem)'))
  assert.ok(api.CSS.includes('position: sticky'))
  assert.ok(api.CSS.includes(':focus-visible'))
  assert.ok(!/\.dw-stat(?:s|\b|--)/.test(api.CSS), 'decorative stat pills must be removed')
  assert.ok(!/<iframe/i.test(api.CSS))
  assert.ok(!/<iframe/i.test(source))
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

test('update payload trims, normalizes and omits unset fields', () => {
  const { mod } = loadClient()
  const build = mod.__internals.buildUpdatePayload
  assert.deepEqual(build('t1', {}), { action: 'update-task', taskId: 't1' })
  assert.deepEqual(build('t1', {
    title: '  New title  ',
    description: 'body',
    priority: 'urgent',
    workspace: { workspaceId: 'ws-1', cwd: '/work' },
    blockedBy: [' task_a ', 'task_a', '', 'task_b'],
    expectedRevision: 3,
  }), {
    action: 'update-task',
    taskId: 't1',
    title: 'New title',
    description: 'body',
    priority: 'urgent',
    workspace: { workspaceId: 'ws-1', cwd: '/work' },
    blockedBy: ['task_a', 'task_b'],
    expectedRevision: 3,
  })
  assert.deepEqual(build('t1', { workspace: null, priority: 'bogus' }), {
    action: 'update-task',
    taskId: 't1',
    priority: 'normal',
    workspace: null,
  })
  assert.deepEqual(build('t1', { workspace: {} }), { action: 'update-task', taskId: 't1', workspace: null })
})

test('updateTask posts the update payload to the action route', async () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const previousFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async function (url, init) {
    calls.push({ url, init })
    return jsonResponse({ ok: true, view: { task: { id: 't1' }, runs: [], events: [] } })
  }
  try {
    const result = await api.updateTask('t1', { title: '  Changed  ', priority: 'high' })
    assert.equal(result.ok, true)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/dsh-work/api/action')
    assert.equal(calls[0].init.method, 'POST')
    assert.equal(calls[0].init.headers['x-dsh-work'], '1')
    assert.equal(calls[0].init.headers['content-type'], 'application/json')
    assert.deepEqual(JSON.parse(calls[0].init.body), {
      action: 'update-task',
      taskId: 't1',
      title: 'Changed',
      priority: 'high',
    })
  } finally {
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
  }
})

test('agent review helpers, locale keys and review surface are present', async () => {
  const { mod } = loadClient()
  const api = mod.__internals
  for (const key of ['review.title', 'review.empty', 'review.hint', 'review.run', 'review.started', 'review.output', 'review.kind.local', 'review.kind.remote', 'review.status.running', 'review.status.completed', 'review.status.failed', 'review.status.timeout', 'review.status.cancelled', 'review.status.unavailable', 'review.verdict.pass', 'review.verdict.fail', 'review.verdict.unknown', 'review.verdict.unavailable', 'review.delivery', 'review.unavailableReason', 'review.trigger.auto', 'review.trigger.manual', 'review.selectionLabel', 'review.selectionSummary', 'review.selectionHint', 'review.selectionEmpty', 'review.selectionSaved', 'execution.title', 'execution.output', 'execution.status.running', 'execution.status.completed', 'execution.status.blocked', 'execution.status.failed', 'execution.status.timeout', 'execution.status.cancelled', 'action.reviewStarted', 'action.rejectDefault']) {
    assert.ok(Object.prototype.hasOwnProperty.call(api.EN, key), 'missing EN key ' + key)
    assert.ok(Object.prototype.hasOwnProperty.call(api.ZH, key), 'missing ZH key ' + key)
  }
  assert.notEqual(api.EN['review.title'], api.ZH['review.title'])
  assert.equal(typeof api.runReview, 'function')
  assert.ok(source.includes('dw-review-list'))
  assert.ok(api.CSS.includes('.dw-review'))

  const previousFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async function (url, init) {
    calls.push({ url, init })
    if (String(url).startsWith('/dsh-work/api/task')) {
      return jsonResponse({
        ok: true,
        view: { task: { id: 'task_1', status: 'review' }, runs: [], events: [] },
        reviews: [{ id: 'rev_1', reviewerName: 'Codex', kind: 'local', status: 'completed', verdict: 'pass' }],
      })
    }
    return jsonResponse({ ok: true, reviews: [{ id: 'rev_2', status: 'running' }] })
  }
  try {
    const view = await api.loadTask('task_1')
    assert.equal(view.task.id, 'task_1')
    assert.equal(view.reviews.length, 1)
    assert.equal(view.reviews[0].verdict, 'pass')
    const result = await api.runReview('task_1')
    assert.equal(result.reviews[0].status, 'running')
    assert.equal(calls[1].url, '/dsh-work/api/action')
    assert.equal(calls[1].init.method, 'POST')
    assert.equal(calls[1].init.headers['x-dsh-work'], '1')
    assert.equal(calls[1].init.headers['content-type'], 'application/json')
    assert.deepEqual(JSON.parse(calls[1].init.body), { action: 'run-review', taskId: 'task_1' })
    await api.runReview('task_1', ['codex'])
    assert.deepEqual(JSON.parse(calls[2].init.body), { action: 'run-review', taskId: 'task_1', agentIds: ['codex'] })
  } finally {
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
  }
})

test('agent management helpers, locale keys and settings page are present', async () => {
  const { mod } = loadClient()
  const api = mod.__internals
  for (const key of ['environments.title', 'environments.hint', 'environments.loading', 'environments.add', 'environments.edit', 'environments.delete', 'environments.confirmDelete', 'environments.keep', 'environments.builtin', 'environments.idLabel', 'environments.idHint', 'environments.nameLabel', 'environments.hostLabel', 'environments.hostHint', 'environments.hostRequired', 'environments.userLabel', 'environments.portLabel', 'environments.portInvalid', 'environments.localMachine', 'environments.scan', 'environments.scanning', 'environments.scanAll', 'environments.agentCount', 'environments.saved', 'environments.deleted', 'environments.idRequired', 'environments.inUse', 'environments.save', 'environments.saving', 'agents.title', 'agents.hint', 'agents.loading', 'agents.empty', 'agents.add', 'agents.edit', 'agents.delete', 'agents.confirmDelete', 'agents.keep', 'agents.idLabel', 'agents.idHint', 'agents.nameLabel', 'agents.environmentLabel', 'agents.environmentHint', 'agents.environmentRequired', 'agents.presetLabel', 'agents.preset.claude', 'agents.preset.codex', 'agents.preset.pi', 'agents.preset.kimi', 'agents.preset.custom', 'agents.presetHint', 'agents.availableTitle', 'agents.availableHint', 'agents.availableNone', 'agents.scan', 'agents.scanning', 'agents.addDiscovered', 'agents.added', 'agents.commandLabel', 'agents.commandHint', 'agents.argsLabel', 'agents.cwdLabel', 'agents.cwdHint', 'agents.timeoutLabel', 'agents.timeoutHint', 'agents.advancedOpen', 'agents.advancedHint', 'agents.save', 'agents.saving', 'agents.cancel', 'agents.idRequired', 'agents.commandRequired', 'agents.saved', 'agents.deleted', 'action.runAgentOpen', 'action.runAgentLabel', 'action.runAgentHint', 'action.runAgent', 'action.runAgentStarted', 'action.needAgent']) {
    assert.ok(Object.prototype.hasOwnProperty.call(api.EN, key), 'missing EN key ' + key)
    assert.ok(Object.prototype.hasOwnProperty.call(api.ZH, key), 'missing ZH key ' + key)
  }
  assert.notEqual(api.EN['agents.title'], api.ZH['agents.title'])
  assert.equal(typeof api.AgentsSettingsPage, 'function')
  assert.equal(typeof api.buildSaveAgentPayload, 'function')
  assert.ok(source.includes('dw-agent-list'))
  assert.ok(api.CSS.includes('.dw-agent'))
  assert.ok(source.includes('dw-settings-page'))
  assert.ok(api.CSS.includes('.dw-settings-page'))
  const settingsRule = api.CSS.match(/\.dw-settings-page\s*\{[^}]*\}/)[0]
  assert.ok(settingsRule.includes('flex: 1 1 auto'))
  assert.ok(settingsRule.includes('min-height: 0'))
  assert.ok(settingsRule.includes('overflow-y: auto'))
  assert.ok(api.CSS.includes('.dw-error-note'))
  assert.ok(!api.CSS.includes('--dsw-alias-state-error-secondary'))
  assert.deepEqual(api.agentInvocationForPreset('claude'), { command: 'claude', args: ['-p'] })
  assert.deepEqual(api.agentInvocationForPreset('codex'), { command: 'codex', args: ['exec', '--skip-git-repo-check', '-'] })
  assert.deepEqual(api.agentInvocationForPreset('custom'), { command: '', args: [] })
  assert.equal(api.agentPresetFor({ command: 'claude', args: ['-p'] }), 'claude')
  assert.equal(api.agentPresetFor({ command: 'codex', args: ['exec', '--skip-git-repo-check', '-'] }), 'codex')
  assert.equal(api.agentPresetFor({ command: '/opt/homebrew/bin/node', args: ['-e', 'x'] }), 'custom')
  assert.deepEqual(api.agentInvocationForPreset('pi'), { command: 'pi', args: ['-p', '--no-session'] })
  assert.equal(api.agentInvocationForPreset('kimi').command, '/bin/sh')
  assert.ok(api.agentInvocationForPreset('kimi').args[1].includes('kimi'))
  assert.equal(api.agentPresetFor({ command: '/opt/homebrew/bin/pi', args: ['-p', '--no-session'] }), 'pi')
  assert.equal(api.agentPresetFor({ command: '/bin/sh', args: ['-c', "exec '/Users/me/.local/bin/kimi' -p \"$(cat)\" --output-format text"] }), 'kimi')
  assert.equal(api.agentSummary({ id: 'c', name: 'Claude', kind: 'remote', host: 'vultr', cwd: '/tmp', command: 'claude', args: ['-p'] }), 'ssh vultr · cwd /tmp · claude -p')
  const tFn = function (key) { return api.EN[key] || key }
  const envs = [{ id: 'local', name: 'Local', kind: 'local' }, { id: 'vultr', name: 'Vultr', kind: 'remote', host: 'vultr', user: 'dev', port: 2222 }]
  assert.equal(api.environmentList([])[0].id, 'local')
  assert.equal(api.environmentById(envs, 'vultr').name, 'Vultr')
  assert.equal(api.environmentSummary(envs[0], tFn), 'This machine')
  assert.equal(api.environmentSummary(envs[1], tFn), 'ssh dev@vultr:2222')
  assert.equal(api.agentEnvironmentId({ id: 'x', kind: 'remote', host: 'vultr', user: 'dev', port: 2222 }, envs), 'vultr')
  assert.equal(api.agentEnvironmentName({ id: 'x', kind: 'remote', environmentId: 'vultr' }, envs, tFn), 'Vultr')
  assert.equal(api.agentSelectionLabel({ id: 'x', name: 'Pi', kind: 'remote', environmentId: 'vultr' }, envs, tFn), 'Pi · Vultr')
  const grouped = api.buildEnvironmentDiscovery(envs, [
    { environmentId: 'vultr', kind: 'remote', host: 'vultr', agents: [{ preset: 'pi' }], error: null },
    { environmentId: 'local', kind: 'local', agents: [{ preset: 'claude' }], error: null },
  ])
  assert.deepEqual(grouped.environmentScans.map(function (scan) { return scan.environmentId }), ['local', 'vultr'])
  assert.equal(grouped.local.length, 1)
  assert.equal(grouped.remote.length, 1)
  assert.ok(source.includes('dw-settings-discovery'))
  assert.ok(api.CSS.includes('.dw-agent-env'))
  assert.ok(api.CSS.includes('.dw-review-env'))
  assert.ok(api.CSS.includes('.dw-settings-section'))
  assert.ok(source.includes('environments.title'))
  assert.ok(!source.includes('dsh-work-remote-host'))
  assert.ok(source.includes('agents.availableTitle'))
  assert.ok(source.includes('dw-selection-list'))
  assert.ok(api.CSS.includes('.dw-selection'))
  assert.deepEqual(api.buildSaveAgentPayload({ id: 'codex', kind: 'local', command: 'codex' }), {
    action: 'save-agent',
    agent: { id: 'codex', kind: 'local', command: 'codex' },
  })
  assert.deepEqual(api.buildSaveAgentPayload({ id: 'codex', kind: 'local', command: 'codex' }, 'codex'), {
    action: 'save-agent',
    agent: { id: 'codex', kind: 'local', command: 'codex' },
    originalId: 'codex',
  })

  const previousFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async function (url, init) {
    calls.push({ url, init })
    return jsonResponse({ ok: true, agents: [] })
  }
  try {
    await api.saveAgent({ id: 'codex', kind: 'local', command: 'codex' }, 'old-id')
    assert.equal(calls[0].url, '/dsh-work/api/action')
    assert.equal(calls[0].init.method, 'POST')
    assert.equal(calls[0].init.headers['x-dsh-work'], '1')
    assert.equal(calls[0].init.headers['content-type'], 'application/json')
    assert.deepEqual(JSON.parse(calls[0].init.body), { action: 'save-agent', agent: { id: 'codex', kind: 'local', command: 'codex' }, originalId: 'old-id' })
    await api.deleteAgent('codex')
    assert.deepEqual(JSON.parse(calls[1].init.body), { action: 'delete-agent', agentId: 'codex' })
    await api.saveEnvironment({ id: 'vultr', name: 'Vultr', kind: 'remote', host: 'vultr' }, 'vultr')
    assert.deepEqual(JSON.parse(calls[2].init.body), { action: 'save-environment', environment: { id: 'vultr', name: 'Vultr', kind: 'remote', host: 'vultr' }, originalId: 'vultr' })
    await api.deleteEnvironment('vultr')
    assert.deepEqual(JSON.parse(calls[3].init.body), { action: 'delete-environment', environmentId: 'vultr' })
    await api.discoverAgents(['vultr', ' vultr ', 'local'])
    assert.deepEqual(JSON.parse(calls[4].init.body), { action: 'discover-agents', environmentIds: ['vultr', 'local'] })
    await api.discoverAgents([])
    assert.deepEqual(JSON.parse(calls[5].init.body), { action: 'discover-agents' })
  } finally {
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
  }
})


test('agent run, selection and eligibility helpers follow the protocol claim rule', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const agents = [
    { id: 'codex', name: 'Codex Local', kind: 'local', command: 'codex' },
    { id: 'remote', name: 'Remote Box', kind: 'remote', host: 'box', command: 'dsh' },
  ]
  assert.deepEqual(api.executionActorForAgent(agents[0]), { id: 'agent:codex', name: 'Codex Local' })
  assert.equal(api.agentCanClaimTask(agents[0], { assignee: { kind: 'unassigned' } }), true)
  assert.equal(api.agentCanClaimTask(agents[0], { assignee: { kind: 'human', id: 'h1' } }), false)
  assert.equal(api.agentCanClaimTask(agents[0], { assignee: { kind: 'agent', id: 'agent:codex' } }), true)
  assert.equal(api.agentCanClaimTask(agents[0], { assignee: { kind: 'session', id: 'agent:codex' } }), true)
  assert.equal(api.agentCanClaimTask(agents[0], { assignee: { kind: 'agent', id: 'agent:other' } }), false)
  assert.equal(api.agentCanClaimTask(agents[0], { assignee: { kind: 'agent', name: 'Codex Local' } }), true)
  assert.deepEqual(api.eligibleAgentsForTask(agents, { assignee: { kind: 'unassigned' } }).map((a) => a.id), ['codex', 'remote'])
  assert.deepEqual(api.eligibleAgentsForTask(agents, { assignee: { kind: 'agent', id: 'agent:remote' } }).map((a) => a.id), ['remote'])
  assert.deepEqual(api.eligibleAgentsForTask(agents, { assignee: { kind: 'human' } }), [])
  assert.deepEqual(api.taskAgentSelection({ t1: { executeAgentId: 'codex' } }, 't1'), { executeAgentId: 'codex' })
  assert.deepEqual(api.taskAgentSelection(null, 't1'), {})
  assert.deepEqual(api.selectedReviewAgentIds(agents, {}), ['codex', 'remote'])
  assert.deepEqual(api.selectedReviewAgentIds(agents, { reviewAgentIds: [] }), [])
  assert.deepEqual(api.selectedReviewAgentIds(agents, { reviewAgentIds: ['remote', 'gone'] }), ['remote'])
  assert.deepEqual(api.reviewSelectionPatch(agents, ['codex', 'remote']), { reviewAgentIds: null })
  assert.deepEqual(api.reviewSelectionPatch(agents, ['codex']), { reviewAgentIds: ['codex'] })
  assert.equal(api.reviewAgentIdsForRun({}, ['codex', 'remote']), undefined)
  assert.deepEqual(api.reviewAgentIdsForRun({ reviewAgentIds: ['codex'] }, ['codex']), ['codex'])
  assert.equal(api.defaultExecutionAgentId(agents, { executeAgentId: 'remote' }), 'remote')
  assert.equal(api.defaultExecutionAgentId(agents, { executeAgentId: 'gone' }), 'codex')
  assert.equal(api.defaultExecutionAgentId([], {}), '')
  assert.deepEqual(api.buildRunAgentPayload('t1', ' codex '), { action: 'run-agent', taskId: 't1', agentId: 'codex' })
  assert.deepEqual(api.buildSetTaskAgentsPayload('t1', { executeAgentId: 'codex', reviewAgentIds: ['remote'] }), { action: 'set-task-agents', taskId: 't1', executeAgentId: 'codex', reviewAgentIds: ['remote'] })
  assert.deepEqual(api.buildSetTaskAgentsPayload('t1', { reviewAgentIds: null }), { action: 'set-task-agents', taskId: 't1', reviewAgentIds: null })
  assert.deepEqual(api.actionGroupsForTask({ status: 'open', assignee: { kind: 'unassigned' } }, { hasAgents: true }).secondary, ['run-agent', 'run-session'])
  assert.deepEqual(api.actionGroupsForTask({ status: 'open', assignee: { kind: 'unassigned' } }).secondary, ['run-session'])
  assert.deepEqual(api.actionGroupsForTask({ status: 'open', assignee: { kind: 'human' } }, { hasAgents: true }).secondary, [])
  assert.ok(source.includes('dsh-work-run-agent'))
  assert.ok(source.includes('dsh-work-review-agent-'))
  assert.ok(!source.includes("name: 'settings.section'"), 'agent settings belong inside the Work board panel, not DSH system Settings')
  assert.ok(source.includes("role: 'tab'"), 'Work board uses in-panel Board/Settings tabs')
  assert.ok(source.includes('tab.settings') && source.includes('tab.board'))
  assert.ok(!source.includes('AgentsSheet'), 'agent management must not be a plugin-owned modal')
  assert.ok(!source.includes('Close agents'), 'settings is an in-panel tab, not a modal with a close action')
  assert.ok(source.includes('aria-busy'))
})

test('runAgent and setTaskAgents post to the action route', async () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const previousFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async function (url, init) {
    calls.push({ url, init })
    return jsonResponse({ ok: true })
  }
  try {
    await api.runAgent('t1', 'codex')
    await api.setTaskAgents('t1', { executeAgentId: 'codex', reviewAgentIds: ['remote'] })
    assert.deepEqual(JSON.parse(calls[0].init.body), { action: 'run-agent', taskId: 't1', agentId: 'codex' })
    assert.deepEqual(JSON.parse(calls[1].init.body), { action: 'set-task-agents', taskId: 't1', executeAgentId: 'codex', reviewAgentIds: ['remote'] })
    assert.equal(calls[0].init.headers['x-dsh-work'], '1')
    assert.equal(calls[0].init.headers['content-type'], 'application/json')
  } finally {
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
  }
})

function expandTree(node) {
  if (node == null || node === false) return node
  if (Array.isArray(node)) return node.map(expandTree)
  if (typeof node !== 'object') return node
  if (typeof node.type === 'function') {
    const props = Object.assign({}, node.props || {}, { children: node.children })
    return expandTree(node.type(props))
  }
  return {
    type: node.type,
    props: node.props,
    children: expandTree(node.children),
  }
}

function walkTree(node, visit) {
  if (node == null || node === false) return
  if (Array.isArray(node)) {
    for (const child of node) walkTree(child, visit)
    return
  }
  if (typeof node !== 'object') return
  visit(node)
  walkTree(node.children, visit)
}

function collectTreeText(node) {
  if (node == null || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(collectTreeText).join('')
  if (typeof node === 'object') return collectTreeText(node.children)
  return ''
}

function sectionTitles(tree) {
  const titles = []
  walkTree(tree, function (entry) {
    const className = entry.props && entry.props.className ? String(entry.props.className) : ''
    if (entry.type === 'h3' && className.indexOf('dw-section-title') !== -1) titles.push(collectTreeText(entry))
    if (entry.type === 'summary' && className.indexOf('dw-activity-summary') !== -1) titles.push(collectTreeText(entry))
  })
  return titles
}

test('blocked detail with a question leads with answer and hides unblock from the primary slot', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const t = function (key) { return api.ZH[key] || key }
  const task = {
    id: 'task_blocked',
    title: '编写安全说明',
    description: '## 背景\n需要一份安全说明。',
    status: 'blocked',
    priority: 'normal',
    assignee: { kind: 'unassigned' },
    revision: 3,
    attempts: 1,
    lastError: '需要确认权限口径',
  }
  const tree = expandTree(api.TaskDetail({
    t: t,
    taskId: task.id,
    task: task,
    view: {
      task: task,
      runs: [{
        id: 'run_blocked',
        status: 'blocked',
        reason: '需要确认权限口径',
        question: {
          text: '请确认按哪种口径撰写？',
          options: [{ label: '只写已文档化内容', tradeoff: '不臆造' }],
          recommended: '只写已文档化内容',
        },
      }],
      events: [],
    },
    reviews: [{ id: 'rev_old', reviewerId: 'local-codex', reviewerName: 'Codex CLI', status: 'completed', verdict: 'fail', summary: '上一轮需要补充权限口径。' }],
    executions: [],
    agents: [{ id: 'local-codex', name: 'Codex CLI', kind: 'local' }],
  }))
  const text = collectTreeText(tree)
  assert.ok(text.includes('回答并继续'))
  assert.ok(text.includes('请确认按哪种口径撰写？'))
  assert.ok(!text.includes('当前状态没有可执行的操作。'))
  const buttons = []
  walkTree(tree, function (entry) {
    if (entry.type === 'button') buttons.push(collectTreeText(entry))
  })
  assert.equal(buttons[0], '×')
  assert.ok(buttons.includes('回答并继续'))
  assert.ok(buttons.includes('更多操作'))
  assert.ok(!buttons.includes('解除阻塞'))
  assert.ok(text.indexOf('请确认按哪种口径撰写？') < text.indexOf('更多操作'))
  assert.ok(text.indexOf('回答并继续') < text.indexOf('任务描述与运行信息'))
  const titles = sectionTitles(tree)
  assert.ok(titles.includes('任务描述与运行信息'))
  assert.ok(titles.indexOf('任务描述与运行信息') < titles.findIndex(function (title) { return title.indexOf('活动记录') === 0 }))
  assert.ok(!titles.includes('结果'))
  assert.ok(text.includes('需要一份安全说明'))
  let reviewsDetails = null
  walkTree(tree, function (entry) {
    const className = entry.props && entry.props.className ? String(entry.props.className) : ''
    if (entry.type === 'details' && className.indexOf('dw-reviews') !== -1) reviewsDetails = entry
  })
  assert.ok(reviewsDetails)
  assert.equal(reviewsDetails.props.open, undefined)
  assert.ok(titles.includes('Agent 评审'))
  assert.ok(text.indexOf('请确认按哪种口径撰写？') < text.indexOf('Agent 评审'))
  assert.ok(text.indexOf('回答并继续') < text.indexOf('Agent 评审'))
  assert.ok(text.indexOf('Agent 评审') < text.indexOf('任务描述与运行信息'))
})

test('review detail shows result and reviews before the collapsed description', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const t = function (key) { return api.ZH[key] || key }
  const task = {
    id: 'task_review',
    title: '增加可见重试',
    description: '## 范围\n只处理超时重试。',
    status: 'review',
    priority: 'high',
    assignee: { kind: 'unassigned' },
    revision: 4,
    attempts: 1,
    result: {
      summary: '已加上超时重试。',
      evidence: ['unit tests passed'],
      artifacts: [{ label: 'retry helper', path: 'src/retry.js' }],
    },
  }
  const tree = expandTree(api.TaskDetail({
    t: t,
    taskId: task.id,
    task: task,
    view: {
      task: task,
      runs: [{ id: 'run_review', status: 'completed', summary: '已加上超时重试。' }],
      events: [],
    },
    reviews: [{ id: 'rev_1', reviewerId: 'local-codex', reviewerName: 'Codex CLI', status: 'completed', verdict: 'pass', summary: '可以通过。' }],
    executions: [],
    agents: [{ id: 'local-codex', name: 'Codex CLI', kind: 'local' }],
  }))
  const titles = sectionTitles(tree)
  assert.equal(titles[0], '结果')
  assert.equal(titles[1], 'Agent 评审')
  assert.ok(titles.includes('任务描述与运行信息'))
  assert.ok(titles.indexOf('结果') < titles.indexOf('任务描述与运行信息'))
  assert.ok(titles.indexOf('Agent 评审') < titles.indexOf('任务描述与运行信息'))
  const text = collectTreeText(tree)
  let headerText = ''
  walkTree(tree, function (entry) {
    if (entry.props && entry.props.className === 'dw-detail-head') headerText = collectTreeText(entry)
  })
  assert.ok(headerText.includes('增加可见重试'))
  assert.ok(!headerText.includes('task_review'))
  assert.ok(!headerText.includes('修订号'))
  assert.ok(text.includes('评审 Agent：1 个已选'))
  assert.ok(!text.includes('local-codex'))
  assert.ok(text.includes('已加上超时重试。'))
  assert.ok(text.includes('驳回并返工…'))
  assert.ok(!text.includes('当前状态没有可执行的操作。'))
})

test('review detail shows an unable-to-review result with its reason', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const t = function (key) { return api.ZH[key] || key }
  const task = {
    id: 'task_review',
    title: 'Ship retry helper',
    description: 'Add a retry helper.',
    status: 'review',
    priority: 'normal',
    assignee: { kind: 'unassigned' },
    revision: 3,
    attempts: 1,
    result: { summary: 'Retry helper added.', evidence: [], artifacts: [] },
  }
  const tree = expandTree(api.TaskDetail({
    t: t,
    taskId: task.id,
    task: task,
    view: { task: task, runs: [], events: [] },
    reviews: [{
      id: 'rev_unavailable',
      reviewerId: 'remote-reviewer',
      reviewerName: 'Remote Reviewer',
      kind: 'remote',
      status: 'unavailable',
      verdict: 'unavailable',
      summary: 'delivered commit is missing',
      error: 'delivered commit is missing',
      delivery: { kind: 'git', branch: 'main', commit: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' },
    }],
    executions: [],
    agents: [{ id: 'remote-reviewer', name: 'Remote Reviewer', kind: 'remote' }],
  }))
  const text = collectTreeText(tree)
  assert.equal(text.split('无法评审').length - 1, 1)
  assert.ok(text.includes('交付的 commit 不存在'))
  assert.equal(text.includes('delivered commit is missing'), false)
  assert.ok(text.includes('交付版本'))
  assert.ok(text.includes('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'))
  assert.ok(!text.includes('不通过'))
})

test('open detail keeps the description visible and omits the empty-action line', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const t = function (key) { return api.ZH[key] || key }
  const task = {
    id: 'task_open',
    title: '整理接入说明',
    description: '## 背景\n需要一份接入说明。',
    status: 'open',
    priority: 'high',
    assignee: { kind: 'unassigned' },
    revision: 1,
    attempts: 0,
  }
  const tree = expandTree(api.TaskDetail({
    t: t,
    taskId: task.id,
    task: task,
    view: { task: task, runs: [], events: [] },
    reviews: [],
    executions: [],
    agents: [],
  }))
  const titles = sectionTitles(tree)
  assert.equal(titles[0], '描述')
  assert.ok(titles.includes('任务描述与运行信息'))
  assert.ok(!collectTreeText(tree).includes('当前状态没有可执行的操作。'))
  assert.equal(api.ZH['filter.active'], '未结束')
  assert.equal(api.EN['filter.active'], 'Active')
  assert.ok(!source.includes("t('detail.noActions')"))
})

test('active columns, timestamps, event values, and card chrome follow the visual contract', () => {
  const { mod } = loadClient()
  const api = mod.__internals
  const tZh = function (key) { return api.ZH[key] || key }
  const tEn = function (key) { return api.EN[key] || key }
  assert.equal(api.uiLocale(tZh), 'zh-CN')
  assert.equal(api.uiLocale(tEn), 'en-US')
  const stamp = Date.UTC(2026, 11, 30, 13, 56)
  const zhStamp = api.formatTimestamp(stamp, 'zh-CN')
  assert.match(zhStamp, /^2026\/12\/3[01] \d{2}:\d{2}$/)
  assert.equal(api.summarizeEventData({ data: { reason: 'changes requested' } }, tZh), '需要修改')
  assert.equal(api.summarizeEventData({ data: { reason: 'cancelled' } }, tZh), '已取消')
  assert.equal(api.summarizeEventData({ data: { reason: 'changes requested' } }, tEn), 'Changes requested')
  const card = expandTree(api.TaskCard({
    t: tZh,
    selected: true,
    task: { id: 't1', title: '整理说明', status: 'open', priority: 'normal', attempts: 1 },
  }))
  const cardText = collectTreeText(card)
  assert.ok(!cardText.includes('待领取'))
  assert.ok(!cardText.includes('普通'))
  assert.ok(!cardText.includes('已选中'))
  assert.equal(card.props['aria-pressed'], 'true')
  const highCard = expandTree(api.TaskCard({
    t: tZh,
    task: { id: 't2', title: '紧急修复', status: 'blocked', priority: 'high', attempts: 2, lastError: '需要确认口径' },
  }))
  const highText = collectTreeText(highCard)
  assert.ok(highText.includes('高'))
  assert.ok(highText.includes('提问：需要确认口径'))
  const unableCard = expandTree(api.TaskCard({
    t: tZh,
    task: { id: 't3', title: '核对说明', status: 'review', priority: 'normal', attempts: 1, result: { completedAt: 20 } },
    reviews: [{ reviewerId: 'r1', status: 'unavailable', verdict: 'unavailable', resultCompletedAt: 20, startedAt: 21 }],
  }))
  const unableText = collectTreeText(unableCard)
  assert.ok(unableText.includes('无法评审'))
  const rerunCard = expandTree(api.TaskCard({
    t: tZh,
    task: { id: 't4', title: '复核说明', status: 'review', priority: 'normal', attempts: 1, result: { completedAt: 20 } },
    reviews: [
      { reviewerId: 'r1', status: 'unavailable', verdict: 'unavailable', resultCompletedAt: 20, startedAt: 21 },
      { reviewerId: 'r1', status: 'completed', verdict: 'pass', resultCompletedAt: 20, startedAt: 30 },
    ],
  }))
  assert.equal(collectTreeText(rerunCard).includes('无法评审'), false)
  const doneCard = expandTree(api.TaskCard({
    t: tZh,
    task: { id: 't5', title: '已验收说明', status: 'done', priority: 'normal', attempts: 1, result: { completedAt: 20 } },
    reviews: [
      { reviewerId: 'r1', status: 'unavailable', verdict: 'unavailable', resultCompletedAt: 10, startedAt: 11 },
      { reviewerId: 'r1', status: 'completed', verdict: 'pass', resultCompletedAt: 20, startedAt: 30 },
    ],
  }))
  assert.equal(collectTreeText(doneCard).includes('无法评审'), false)
  const acceptedUnavailableCard = expandTree(api.TaskCard({
    t: tZh,
    task: { id: 't6', title: '人工验收说明', status: 'done', priority: 'normal', attempts: 1, result: { completedAt: 20 } },
    reviews: [{ reviewerId: 'r1', status: 'unavailable', verdict: 'unavailable', resultCompletedAt: 20, startedAt: 21 }],
  }))
  assert.equal(collectTreeText(acceptedUnavailableCard).includes('无法评审'), false)
  assert.equal(api.localizeUnavailableReason('delivered commit is missing', tZh), '交付的 commit 不存在')
  assert.equal(api.localizeUnavailableReason('delivered commit a1b2c3d4e5f6789012345678abcdef0123456789 is missing', tZh), '交付的 commit 不存在：a1b2c3d4e5f6789012345678abcdef0123456789')
  assert.equal(api.localizeUnavailableReason('executor workspace is missing, so the recorded delivery base cannot be read', tZh), '执行工作区缺失：因此无法读取已记录的交付基线')
  assert.equal(api.localizeUnavailableReason('cannot access delivered work', tZh), 'cannot access delivered work')
  assert.equal(api.ZH['card.unavailable'], '无法评审')
  assert.ok(!source.includes('智能体'))
  assert.ok(!source.includes('进入 review'))
  assert.equal(api.ZH['review.selectionSummary'], '评审 Agent：{count} 个已选')
  assert.equal(api.ZH['review.title'], 'Agent 评审')
  assert.equal(api.EN['review.title'], 'Agent reviews')
  assert.ok(!api.CSS.includes('text-transform: uppercase'))
  assert.equal(api.ZH['agents.hint'].includes('之后可在任务执行与评审时选择使用这些 Agent'), true)
})
