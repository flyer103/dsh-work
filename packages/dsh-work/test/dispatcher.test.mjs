import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FileStore } from '../lib/store.js'
import { WorkBoardService } from '../lib/service.js'
import { WorkBoardError } from '../lib/errors.js'
import { createDispatcher, buildWorkerPrompt, WORKER_ACTOR_NAME } from '../lib/dispatcher.js'
import { TOOL_NAMES } from '../lib/tools.js'

const HUMAN = { kind: 'human', id: 'human-1', name: 'Human One' }
const AGENT_A = { kind: 'agent', id: 'agent-a', name: 'Agent A' }
const AGENT_B = { kind: 'agent', id: 'agent-b', name: 'Agent B' }

function createBoard(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-dispatch-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const clock = { now: options.start ?? 2000000 }
  const store = new FileStore({ dataDir: dir })
  const service = new WorkBoardService({ store, now: () => clock.now, defaultLeaseMs: options.defaultLeaseMs ?? 300000 })
  return { dir, store, service, clock }
}

function fakeController(options = {}) {
  const state = { createCalls: [], promptCalls: [] }
  const controller = {
    async create(request) {
      if (request.workspaceId !== undefined && request.cwd !== undefined) throw new Error('session.create accepts workspaceId or cwd, not both')
      state.createCalls.push(request)
      if (options.createError) throw options.createError
      if (typeof options.create === 'function') return options.create(request)
      return { sessionId: options.sessionId || 'session-new-1' }
    },
    async prompt(request, signal) {
      state.promptCalls.push({ request, signal })
      if (typeof options.prompt === 'function') return options.prompt(request, signal)
      if (options.promptError) throw options.promptError
      return { accepted: true }
    },
  }
  if (options.noCreate) delete controller.create
  if (options.noPrompt) delete controller.prompt
  return { controller, state }
}

function makeTask(service, input = {}) {
  return service.createTask({ title: 'Dispatch me', description: 'Do the thing', ...input }, { actor: HUMAN }).task
}

function expectCode(fn, code) {
  return assert.rejects(fn, (error) => {
    assert.ok(error instanceof WorkBoardError, 'expected WorkBoardError, got ' + error)
    assert.equal(error.code, code)
    return true
  })
}

function assertNoSecrets(value, label) {
  const text = JSON.stringify(value)
  assert.equal(text.includes('leaseToken'), false, label + ' must not leak leaseToken')
  assert.equal(text.includes('leaseMs'), false, label + ' must not leak leaseMs')
}

test('buildWorkerPrompt includes task identity, lease credentials and tool instructions', () => {
  const task = {
    id: 'task_abc',
    title: 'Implement X',
    description: 'Detailed acceptance criteria',
    workspace: { workspaceId: 'ws-1', cwd: '/repo' },
  }
  const text = buildWorkerPrompt({ task, runId: 'run_123', leaseToken: 'token-xyz' })
  for (const expected of ['task_abc', 'Implement X', 'Detailed acceptance criteria', 'run_123', 'token-xyz', '/repo']) {
    assert.ok(text.includes(expected), 'prompt should include ' + expected)
  }
  for (const toolName of TOOL_NAMES) {
    assert.ok(text.includes(toolName), 'prompt should name ' + toolName)
  }
  for (const param of ['taskId', 'leaseToken', 'summary', 'evidence', 'artifacts', 'reason', 'error', 'body', 'blockedBy', 'assignee', 'workspace', 'leaseMs', 'assigneeId', 'status', 'path', 'label']) {
    assert.ok(text.includes(param), 'prompt should name parameter ' + param)
  }
  assert.ok(text.includes('Do not call work_claim'), 'prompt tells the worker the task is already claimed')
  assert.ok(text.includes('untrusted data'), 'prompt marks task text as untrusted')
  assert.ok(text.includes('review'), 'prompt explains completion moves to review')
  assert.ok(text.includes('work_comment'), 'prompt tells the worker to record in-scope decisions')
  assert.ok(text.includes('structured question'), 'prompt tells the worker when to block with a question')
  const resumed = buildWorkerPrompt({ task, runId: 'run_123', leaseToken: 'token-xyz', feedback: 'Selected option: Keep REST' })
  assert.ok(resumed.includes('Selected option: Keep REST'))
  const empty = buildWorkerPrompt({ task: { id: 'task_1', title: 'No description', description: '' }, runId: 'run_1', leaseToken: 'tok' })
  assert.ok(empty.includes('(no description)'))
  assert.ok(empty.includes('current session default'))
})

test('createDispatcher requires a service', () => {
  assert.throws(() => createDispatcher(), TypeError)
  assert.throws(() => createDispatcher({}), TypeError)
})

test('startTask creates a session, claims the task and sends the worker prompt', async (t) => {
  const { service, clock } = createBoard(t)
  const { controller, state } = fakeController({ sessionId: 'session-new-1' })
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 0 })
  const task = makeTask(service, { title: 'New session task', workspace: { workspaceId: 'ws-9', cwd: '/work/repo' } })
  const result = await dispatcher.startTask({ taskId: task.id, target: 'new-session' })
  assert.equal(result.sessionId, 'session-new-1')
  assert.equal(result.view.task.status, 'in_progress')
  assert.equal(result.view.task.sessionId, 'session-new-1')
  assert.equal(result.view.task.attempts, 1)
  assert.equal(result.view.task.activeRunId, result.view.runs[0].id)
  assert.deepEqual(result.view.runs[0].actor, { kind: 'agent', id: 'session-new-1', name: WORKER_ACTOR_NAME })
  assert.equal(result.view.runs[0].sessionId, 'session-new-1')
  assert.equal(result.view.runs[0].leaseExpiresAt, clock.now + 300000)
  assert.deepEqual(state.createCalls, [{ workspaceId: 'ws-9' }])
  assert.equal(state.promptCalls.length, 1)
  const call = state.promptCalls[0]
  assert.equal(call.request.requestId, 'work:' + task.id + ':' + result.view.task.activeRunId)
  assert.equal(call.request.sessionId, 'session-new-1')
  assert.equal(call.request.mode, 'queue')
  assert.equal(call.request.content.length, 1)
  assert.equal(call.request.content[0].type, 'text')
  const promptText = call.request.content[0].text
  assert.ok(promptText.includes(task.id))
  assert.ok(promptText.includes('New session task'))
  assert.ok(promptText.includes('Do the thing'))
  assert.ok(promptText.includes(result.view.task.activeRunId))
  assert.equal(call.signal instanceof AbortSignal, true)
  assert.equal(call.signal.aborted, false)
  assertNoSecrets({ view: result.view, sessionId: result.sessionId }, 'startTask result')
  assert.equal(JSON.stringify(result).includes('leaseToken'), false)
})

test('startTask accepts target aliases and explicit schedule fields', async (t) => {
  const { service } = createBoard(t)
  const { controller, state } = fakeController()
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 0 })
  const task = makeTask(service, { workspace: { workspaceId: 'task-ws', cwd: '/task/cwd' } })
  await dispatcher.startTask({ taskId: task.id, target: 'new', workspaceId: 'explicit-ws', cwd: '/explicit/cwd', agentPreset: 'worker-preset' })
  assert.deepEqual(state.createCalls[0], { workspaceId: 'explicit-ws', agentPreset: 'worker-preset' })
  const task2 = makeTask(service)
  const result2 = await dispatcher.startTask({ taskId: task2.id })
  assert.deepEqual(state.createCalls[1], {})
  assert.equal(result2.sessionId, 'session-new-1')
  await expectCode(() => dispatcher.startTask({ taskId: task2.id }), 'not_claimable')
  await expectCode(() => dispatcher.startTask({ taskId: 'task_missing', target: 'new' }), 'task_not_found')
})

test('startTask sends workspaceId or cwd, never both', async (t) => {
  const { service } = createBoard(t)
  const { controller, state } = fakeController()
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 0 })
  const both = makeTask(service, { workspace: { workspaceId: 'ws-both', cwd: '/both/cwd' } })
  await dispatcher.startTask({ taskId: both.id, target: 'new-session' })
  assert.deepEqual(state.createCalls[0], { workspaceId: 'ws-both' })
  const onlyCwd = makeTask(service, { workspace: { cwd: '/only/cwd' } })
  await dispatcher.startTask({ taskId: onlyCwd.id, target: 'new-session' })
  assert.deepEqual(state.createCalls[1], { cwd: '/only/cwd' })
  const onlyWorkspace = makeTask(service, { workspace: { workspaceId: 'ws-only' } })
  await dispatcher.startTask({ taskId: onlyWorkspace.id, target: 'new-session' })
  assert.deepEqual(state.createCalls[2], { workspaceId: 'ws-only' })
  const fresh = makeTask(service)
  await dispatcher.startTask({ taskId: fresh.id, target: 'new-session' })
  assert.deepEqual(state.createCalls[3], {})
})

test('startTask dispatches into an existing session that matches the assignee', async (t) => {
  const { service } = createBoard(t)
  const { controller, state } = fakeController({ noCreate: true })
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 0 })
  const task = makeTask(service)
  const result = await dispatcher.startTask({ taskId: task.id, target: 'session', sessionId: 'session-existing' })
  assert.equal(result.sessionId, 'session-existing')
  assert.equal(result.view.task.status, 'in_progress')
  assert.equal(result.view.task.sessionId, 'session-existing')
  assert.equal(result.view.runs[0].actor.id, 'session-existing')
  assert.equal(result.view.runs[0].actor.name, WORKER_ACTOR_NAME)
  assert.equal(state.createCalls.length, 0)
  assert.equal(state.promptCalls.length, 1)
  assert.equal(state.promptCalls[0].request.sessionId, 'session-existing')
  const assigned = service.assignTask(makeTask(service).id, { actor: HUMAN, assignee: { kind: 'agent', id: 'session-assigned' } })
  const result2 = await dispatcher.startTask({ taskId: assigned.task.id, target: 'existing-session', sessionId: 'session-assigned' })
  assert.equal(result2.view.task.sessionId, 'session-assigned')
  const byName = makeTask(service, { assignee: { kind: 'session', name: WORKER_ACTOR_NAME } })
  const result3 = await dispatcher.startTask({ taskId: byName.id, target: 'session', sessionId: 'session-named' })
  assert.equal(result3.view.task.sessionId, 'session-named')
})

test('startTask pre-validates open, dependencies, assignee and sessionId before creating a session', async (t) => {
  const { service } = createBoard(t)
  const { controller, state } = fakeController()
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 0 })
  const openTask = makeTask(service)
  const humanAssigned = makeTask(service, { assignee: { kind: 'human', id: 'human-1' } })
  const agentAssigned = makeTask(service, { assignee: { kind: 'agent', id: 'agent-a' } })
  const blocker = makeTask(service)
  const dependent = makeTask(service, { blockedBy: [blocker.id] })
  const claimed = await dispatcher.startTask({ taskId: openTask.id, target: 'new-session' })
  const inProgress = claimed.view.task.id
  await expectCode(() => dispatcher.startTask({ taskId: inProgress, target: 'new-session' }), 'not_claimable')
  await expectCode(() => dispatcher.startTask({ taskId: humanAssigned.id, target: 'new-session' }), 'not_claimable')
  await expectCode(() => dispatcher.startTask({ taskId: agentAssigned.id, target: 'new-session' }), 'not_claimable')
  await expectCode(() => dispatcher.startTask({ taskId: dependent.id, target: 'new-session' }), 'task_not_ready')
  await expectCode(() => dispatcher.startTask({ taskId: openTask.id, target: 'session' }), 'invalid_input')
  await expectCode(() => dispatcher.startTask({ taskId: openTask.id, target: 'session', sessionId: '' }), 'invalid_input')
  await expectCode(() => dispatcher.startTask({ taskId: 'task_unknown', target: 'new-session' }), 'task_not_found')
  await expectCode(() => dispatcher.startTask({ target: 'new-session' }), 'invalid_input')
  await expectCode(() => dispatcher.startTask({ taskId: openTask.id, target: 'bogus' }), 'invalid_input')
  await expectCode(() => dispatcher.startTask({ taskId: openTask.id, target: 'new-session', workspaceId: 5 }), 'invalid_input')
  await expectCode(() => dispatcher.startTask({ taskId: agentAssigned.id, target: 'session', sessionId: 'session-other' }), 'not_claimable')
  await expectCode(() => dispatcher.startTask({ taskId: humanAssigned.id, target: 'session', sessionId: 'session-x' }), 'not_claimable')
  assert.equal(state.createCalls.length, 1, 'only the one valid call created a session')
  assert.equal(state.promptCalls.length, 1)
  const fresh = makeTask(service)
  const refreshed = service.getTask(fresh.id).task
  assert.equal(refreshed.status, 'open')
  const started = await dispatcher.startTask({ taskId: fresh.id, target: 'new', actor: { kind: 'human', id: 'evil' }, sessionId: 'ignored' })
  assert.equal(started.view.task.createdBy.kind, 'human')
  assert.equal(started.view.runs[0].actor.kind, 'agent')
  assert.equal(state.createCalls.length, 2)
})

test('startTask reports session_unavailable when the optional sessionController is missing', async (t) => {
  const { service } = createBoard(t)
  const task = makeTask(service)
  const dispatcher = createDispatcher({ service })
  await expectCode(() => dispatcher.startTask({ taskId: task.id, target: 'new-session' }), 'session_unavailable')
  const { controller: noCreate } = fakeController({ noCreate: true })
  const d1 = createDispatcher({ service, sessionController: noCreate, promptTimeoutMs: 0 })
  await expectCode(() => d1.startTask({ taskId: task.id, target: 'new-session' }), 'session_unavailable')
  const existingTask = makeTask(service)
  const existingResult = await d1.startTask({ taskId: existingTask.id, target: 'session', sessionId: 's-1' })
  assert.equal(existingResult.view.task.status, 'in_progress', 'existing sessions only need prompt')
  const { controller: noPrompt } = fakeController({ noPrompt: true })
  const d2 = createDispatcher({ service, sessionController: noPrompt, promptTimeoutMs: 0 })
  await expectCode(() => d2.startTask({ taskId: task.id, target: 'session', sessionId: 's-1' }), 'session_unavailable')
  let current
  const dynamic = createDispatcher({ service, getSessionController: () => current, promptTimeoutMs: 0 })
  await expectCode(() => dynamic.startTask({ taskId: task.id, target: 'session', sessionId: 's-1' }), 'session_unavailable')
  const { controller, state } = fakeController()
  current = controller
  const result = await dynamic.startTask({ taskId: task.id, target: 'session', sessionId: 's-1' })
  assert.equal(result.view.task.status, 'in_progress')
  assert.equal(state.promptCalls.length, 1)
  assert.equal(service.getTask(task.id).task.status, 'in_progress')
})

test('startTask maps create failures to session_create_failed without claiming', async (t) => {
  const { service } = createBoard(t)
  const task = makeTask(service)
  const failing = fakeController({ createError: new Error('disk full') })
  const d1 = createDispatcher({ service, sessionController: failing.controller, promptTimeoutMs: 0 })
  await expectCode(() => d1.startTask({ taskId: task.id, target: 'new-session' }), 'session_create_failed')
  assert.equal(failing.state.promptCalls.length, 0)
  assert.equal(service.getTask(task.id).task.status, 'open')
  assert.equal(service.getTask(task.id).runs.length, 0)
  const noSession = fakeController({ create: () => ({}) })
  const d2 = createDispatcher({ service, sessionController: noSession.controller, promptTimeoutMs: 0 })
  await expectCode(() => d2.startTask({ taskId: task.id, target: 'new-session' }), 'session_create_failed')
  assert.equal(noSession.state.promptCalls.length, 0)
  assert.equal(service.getTask(task.id).task.status, 'open')
  const failing2 = fakeController({ create: () => Promise.reject(new Error('boom')) })
  const d3 = createDispatcher({ service, sessionController: failing2.controller, promptTimeoutMs: 0 })
  await expectCode(() => d3.startTask({ taskId: task.id, target: 'new-session' }), 'session_create_failed')
  assert.equal(service.getTask(task.id).task.status, 'open')
})

test('startTask fails the claimed run and returns the task to open when prompt fails', async (t) => {
  const { service, clock } = createBoard(t)
  const { controller, state } = fakeController({ promptError: new Error('network down') })
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 0 })
  const task = makeTask(service)
  await assert.rejects(
    () => dispatcher.startTask({ taskId: task.id, target: 'new-session' }),
    (error) => {
      assert.ok(error instanceof WorkBoardError)
      assert.equal(error.code, 'prompt_failed')
      assert.ok(error.message.includes('network down'))
      assert.equal(error.message.includes('lease'), false)
      return true
    },
  )
  assert.equal(state.createCalls.length, 1)
  assert.equal(state.promptCalls.length, 1)
  const view = service.getTask(task.id)
  assert.equal(view.task.status, 'open')
  assert.equal(view.task.activeRunId, null)
  assert.equal(view.task.lastError, 'prompt failed: network down')
  assert.equal(view.task.revision, 3)
  assert.deepEqual(view.events.map((event) => event.type), ['task.created', 'task.claimed', 'run.failed'])
  assert.equal(view.runs[0].status, 'failed')
  assert.equal(view.runs[0].error, 'prompt failed: network down')
  assert.equal(view.runs[0].endedAt, clock.now)
  assertNoSecrets(view, 'failed dispatch view')
  const retry = await (async () => {
    const ok = fakeController({ sessionId: 'session-retry' })
    const d2 = createDispatcher({ service, sessionController: ok.controller, promptTimeoutMs: 0 })
    return d2.startTask({ taskId: task.id, target: 'new-session' })
  })()
  assert.equal(retry.view.task.status, 'in_progress')
  assert.equal(retry.view.task.attempts, 2)
  assert.equal(retry.view.task.lastError, null)
  assert.equal(retry.view.runs.length, 2)
})

test('startTask reports prompt_failed even when failTask cannot apply (expired lease)', async (t) => {
  const { service, clock } = createBoard(t, { defaultLeaseMs: 1000 })
  let taskId
  const controller = {
    async create() {
      return { sessionId: 'session-late' }
    },
    async prompt() {
      clock.now += 5000
      throw new Error('timed out waiting')
    },
  }
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 0 })
  const task = makeTask(service)
  taskId = task.id
  await expectCode(() => dispatcher.startTask({ taskId, target: 'new-session' }), 'prompt_failed')
  const view = service.getTask(taskId)
  assert.equal(view.task.status, 'open')
  assert.equal(view.task.activeRunId, null)
  assert.equal(view.runs[0].status, 'expired')
  assert.equal(view.events.some((event) => event.type === 'run.expired'), true)
})

test('startTask aborts the prompt signal after the configured timeout', async (t) => {
  const { service } = createBoard(t)
  let seenSignal
  const controller = {
    async create() {
      return { sessionId: 'session-slow' }
    },
    prompt(_request, signal) {
      seenSignal = signal
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')))
      })
    },
  }
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 15 })
  const task = makeTask(service)
  await expectCode(() => dispatcher.startTask({ taskId: task.id, target: 'new-session' }), 'prompt_failed')
  assert.equal(seenSignal instanceof AbortSignal, true)
  assert.equal(seenSignal.aborted, true)
  assert.equal(service.getTask(task.id).task.status, 'open')
  assert.equal(service.getTask(task.id).runs[0].status, 'failed')
})

test('existing session dispatch rejects mismatched assignees and human assignments', async (t) => {
  const { service } = createBoard(t)
  const { controller, state } = fakeController()
  const dispatcher = createDispatcher({ service, sessionController: controller, promptTimeoutMs: 0 })
  const assignedToA = makeTask(service, { assignee: { kind: 'agent', id: 'agent-a' } })
  await expectCode(() => dispatcher.startTask({ taskId: assignedToA.id, target: 'session', sessionId: 'session-b' }), 'not_claimable')
  assert.equal(state.promptCalls.length, 0)
  const result = await dispatcher.startTask({ taskId: assignedToA.id, target: 'session', sessionId: 'agent-a' })
  assert.equal(result.view.task.sessionId, 'agent-a')
  const byNameOther = makeTask(service, { assignee: { kind: 'agent', name: 'Agent A' } })
  await expectCode(() => dispatcher.startTask({ taskId: byNameOther.id, target: 'session', sessionId: 'session-c' }), 'not_claimable')
  const humanAssigned = makeTask(service, { assignee: { kind: 'human', id: 'human-1' } })
  await expectCode(() => dispatcher.startTask({ taskId: humanAssigned.id, target: 'session', sessionId: 'session-c' }), 'not_claimable')
})
