import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHost, performAction } from '../lib/index.js'
import { ATTEMPT_CAP_REASON } from '../lib/feedback.js'

const HUMAN = { kind: 'human', id: 'local-owner', name: 'Owner' }

function tempDir(t, prefix = 'dsh-work-feedback-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function fakeController(options = {}) {
  const state = { createCalls: [], promptCalls: [] }
  let created = 0
  return {
    state,
    controller: {
      async create(request) {
        state.createCalls.push(request)
        created += 1
        if (typeof options.create === 'function') return options.create(request, created)
        return { sessionId: options.sessionId || ('session-new-' + created) }
      },
      async prompt(request, signal) {
        state.promptCalls.push({ request, signal })
        if (typeof options.prompt === 'function') return options.prompt(request, signal)
        if (options.failSessions && options.failSessions.has(request.sessionId)) {
          throw new Error('session gone')
        }
        return { accepted: true }
      },
    },
  }
}

function createFakeCtx(controller) {
  const services = new Map()
  services.set('webServer', { register() { return () => {} } })
  services.set('tools', { register() { return () => {} } })
  if (controller) services.set('sessionController', controller)
  return {
    get(name) { return services.get(name) },
    effect(fn) {
      const dispose = fn()
      return typeof dispose === 'function' ? dispose : undefined
    },
    logger: { warn() {}, info() {}, error() {} },
  }
}

function failScript() {
  return "process.stdin.resume(); process.stdin.on('end', () => { process.stdout.write('REVIEW_VERDICT: fail\\nREVIEW_SUMMARY: missing tests\\n') })"
}

function passScript() {
  return "process.stdin.resume(); process.stdin.on('end', () => { process.stdout.write('REVIEW_VERDICT: pass\\nREVIEW_SUMMARY: looks good\\n') })"
}

function setup(t, options = {}) {
  const dshHome = tempDir(t, 'dsh-home-')
  const dataDir = join(dshHome, 'dsh-work')
  const fake = fakeController(options)
  const ctx = createFakeCtx(fake.controller)
  const host = createHost(ctx, {
    dataDir,
    sweepMs: 0,
    promptTimeoutMs: 0,
    agents: options.agents,
  })
  t.after(() => {
    host.review.dispose()
    host.execute.dispose()
  })
  return { host, fake, dshHome, dataDir }
}

function leaseOf(host, taskId) {
  const task = host.service.getTask(taskId).task
  const run = host.service._state.runs[task.activeRunId]
  return { runId: task.activeRunId, leaseToken: run.leaseToken, sessionId: task.sessionId }
}

test('structured block, human answer, and resume the same session', async (t) => {
  const { host, fake } = setup(t)
  const task = host.service.createTask({ title: 'Ask first', description: 'Need a choice' }, { actor: HUMAN }).task
  const started = await host.dispatcher.startTask({ taskId: task.id, target: 'new-session' })
  const lease = leaseOf(host, task.id)
  const question = {
    text: 'Which API should this use?',
    options: [
      { label: 'Keep REST', tradeoff: 'Smaller change, less flexible' },
      { label: 'Switch to RPC', tradeoff: 'More work, clearer contract' },
    ],
    recommended: 'Keep REST',
  }
  const blocked = host.service.blockTask(task.id, { runId: lease.runId, leaseToken: lease.leaseToken, reason: 'need a decision', question })
  assert.equal(blocked.task.status, 'blocked')
  assert.deepEqual(blocked.runs[0].question, question)
  assert.deepEqual(blocked.events.at(-1).data.question, question)
  const answered = await performAction(host, { action: 'answer-block', taskId: task.id, option: 'Keep REST', text: 'Stay compatible.' })
  assert.equal(answered.view.task.status, 'in_progress')
  assert.equal(answered.sessionId, started.sessionId)
  assert.equal(answered.view.task.sessionId, started.sessionId)
  assert.equal(answered.view.task.attempts, 2)
  const resumePrompt = fake.state.promptCalls.at(-1).request
  assert.equal(resumePrompt.sessionId, started.sessionId)
  const promptText = resumePrompt.content[0].text
  assert.ok(promptText.includes('Which API should this use?'))
  assert.ok(promptText.includes('Keep REST'))
  assert.ok(promptText.includes('Stay compatible.'))
  assert.ok(answered.view.events.some((event) => event.type === 'task.commented' && String(event.data.body).includes('Keep REST')))
  assert.equal(fake.state.createCalls.length, 1)
})

test('answer falls back to a fresh session when the original session is gone', async (t) => {
  const { host, fake } = setup(t, {
    prompt: undefined,
  })
  const task = host.service.createTask({ title: 'Gone session' }, { actor: HUMAN }).task
  const started = await host.dispatcher.startTask({ taskId: task.id, target: 'new-session' })
  const lease = leaseOf(host, task.id)
  host.service.blockTask(task.id, { runId: lease.runId, leaseToken: lease.leaseToken, reason: 'need input' })
  fake.controller.prompt = async (request, signal) => {
    fake.state.promptCalls.push({ request, signal })
    if (request.sessionId === started.sessionId && fake.state.promptCalls.length > 1) throw new Error('session gone')
    return { accepted: true }
  }
  const answered = await performAction(host, { action: 'answer-block', taskId: task.id, text: 'Use the default.' })
  assert.equal(answered.view.task.status, 'in_progress')
  assert.notEqual(answered.sessionId, started.sessionId)
  assert.equal(fake.state.createCalls.length, 2)
})

test('human reject re-dispatches to the original session with the reason and previous summary', async (t) => {
  const { host, fake } = setup(t)
  const task = host.service.createTask({ title: 'Reject me' }, { actor: HUMAN }).task
  const started = await host.dispatcher.startTask({ taskId: task.id, target: 'new-session' })
  const lease = leaseOf(host, task.id)
  host.service.completeTask(task.id, { runId: lease.runId, leaseToken: lease.leaseToken, summary: 'first draft' })
  const rejected = await performAction(host, { action: 'reject-task', taskId: task.id, reason: 'add tests' })
  assert.equal(rejected.view.task.status, 'in_progress')
  assert.equal(rejected.sessionId, started.sessionId)
  assert.equal(rejected.view.task.attempts, 2)
  const promptText = fake.state.promptCalls.at(-1).request.content[0].text
  assert.ok(promptText.includes('add tests'))
  assert.ok(promptText.includes('first draft'))
  assert.equal(fake.state.promptCalls.at(-1).request.sessionId, started.sessionId)
})

test('review fail re-dispatches with reviewer summary and output; pass does nothing', async (t) => {
  const failHost = setup(t, {
    agents: [{ id: 'fail-reviewer', name: 'Fail Reviewer', kind: 'local', command: process.execPath, args: ['-e', failScript()], timeoutSeconds: 10 }],
  })
  const failTask = failHost.host.service.createTask({ title: 'Review fail' }, { actor: HUMAN }).task
  const started = await failHost.host.dispatcher.startTask({ taskId: failTask.id, target: 'new-session' })
  const lease = leaseOf(failHost.host, failTask.id)
  failHost.host.service.completeTask(failTask.id, { runId: lease.runId, leaseToken: lease.leaseToken, summary: 'needs work' })
  await failHost.host.review.whenIdle()
  const afterFail = failHost.host.service.getTask(failTask.id)
  assert.equal(afterFail.task.status, 'in_progress')
  assert.equal(afterFail.task.sessionId, started.sessionId)
  assert.equal(afterFail.task.attempts, 2)
  const failPrompt = failHost.fake.state.promptCalls.at(-1).request.content[0].text
  assert.ok(failPrompt.includes('missing tests'))
  assert.ok(failPrompt.includes('REVIEW_VERDICT: fail'))
  const reviews = failHost.host.service.getReviews(failTask.id)
  assert.equal(reviews[0].verdict, 'fail')
  const rejectEvent = afterFail.events.find((event) => event.type === 'task.rejected')
  assert.deepEqual(rejectEvent.actor, { kind: 'system', id: 'agent-review', name: 'Fail Reviewer' })
  assert.deepEqual(afterFail.events.map((event) => event.type).filter((type) => type !== 'run.heartbeat'), [
    'task.created',
    'task.claimed',
    'run.completed',
    'task.rejected',
    'task.claimed',
  ])

  const passHost = setup(t, {
    agents: [{ id: 'pass-reviewer', name: 'Pass Reviewer', kind: 'local', command: process.execPath, args: ['-e', passScript()], timeoutSeconds: 10 }],
  })
  const passTask = passHost.host.service.createTask({ title: 'Review pass' }, { actor: HUMAN }).task
  await passHost.host.dispatcher.startTask({ taskId: passTask.id, target: 'new-session' })
  const passLease = leaseOf(passHost.host, passTask.id)
  passHost.host.service.completeTask(passTask.id, { runId: passLease.runId, leaseToken: passLease.leaseToken, summary: 'done well' })
  const revision = passHost.host.service.getTask(passTask.id).task.revision
  await passHost.host.review.whenIdle()
  const afterPass = passHost.host.service.getTask(passTask.id)
  assert.equal(afterPass.task.status, 'review')
  assert.equal(afterPass.task.revision, revision)
  assert.equal(passHost.host.service.getReviews(passTask.id)[0].verdict, 'pass')
  assert.equal(passHost.fake.state.promptCalls.length, 1)
})

test('automatic rework stops at 3 attempts and assigns the task for a human decision', async (t) => {
  const { host } = setup(t)
  const task = host.service.createTask({ title: 'Cap me' }, { actor: HUMAN }).task
  await host.dispatcher.startTask({ taskId: task.id, target: 'new-session' })
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const lease = leaseOf(host, task.id)
    host.service.completeTask(task.id, { runId: lease.runId, leaseToken: lease.leaseToken, summary: 'attempt ' + attempt })
    await performAction(host, { action: 'reject-task', taskId: task.id, reason: 'try again ' + attempt })
  }
  const capped = host.service.getTask(task.id)
  assert.equal(capped.task.status, 'open')
  assert.equal(capped.task.attempts, 3)
  assert.equal(capped.task.assignee.kind, 'human')
  assert.equal(capped.runs.length, 3)
  assert.equal(capped.events.at(-2).type, 'task.assigned')
  assert.equal(capped.events.at(-1).type, 'task.commented')
  assert.equal(capped.events.at(-1).data.body, ATTEMPT_CAP_REASON)
  assert.equal(capped.events.filter((event) => event.type === 'task.rejected').every((event) => event.actor.kind === 'human'), true)
})

test('review fail at the attempt cap parks the task for a human decision', async (t) => {
  const { host } = setup(t, {
    agents: [{ id: 'fail-reviewer', name: 'Fail Reviewer', kind: 'local', command: process.execPath, args: ['-e', failScript()], timeoutSeconds: 10 }],
  })
  const task = host.service.createTask({ title: 'Review cap' }, { actor: HUMAN }).task
  await host.dispatcher.startTask({ taskId: task.id, target: 'new-session' })
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const lease = leaseOf(host, task.id)
    host.service.completeTask(task.id, { runId: lease.runId, leaseToken: lease.leaseToken, summary: 'attempt ' + attempt })
    await host.review.whenIdle()
    if (attempt < 3) assert.equal(host.service.getTask(task.id).task.status, 'in_progress')
  }
  const capped = host.service.getTask(task.id)
  assert.equal(capped.task.status, 'open')
  assert.equal(capped.task.attempts, 3)
  assert.equal(capped.task.assignee.kind, 'human')
  assert.equal(capped.events.at(-1).data.body, ATTEMPT_CAP_REASON)
  const rejectEvents = capped.events.filter((event) => event.type === 'task.rejected')
  assert.equal(rejectEvents.length, 3)
  assert.equal(rejectEvents.every((event) => event.actor.kind === 'system' && event.actor.id === 'agent-review'), true)
  assert.deepEqual(capped.events.map((event) => event.type).filter((type) => type !== 'run.heartbeat').slice(-4), [
    'run.completed',
    'task.rejected',
    'task.assigned',
    'task.commented',
  ])
})

test('agent re-dispatch failure is recorded as a system comment before falling through', async (t) => {
  const { host, fake } = setup(t, {
    agents: [{
      id: 'node-runner',
      name: 'Node Runner',
      kind: 'local',
      command: process.execPath,
      args: ['-e', "process.stdin.resume(); process.stdin.on('end', () => { process.stdout.write('WORK_STATUS: complete\\nWORK_SUMMARY: first pass\\n') })"],
      timeoutSeconds: 10,
    }],
  })
  const task = host.service.createTask({ title: 'Agent rework' }, { actor: HUMAN }).task
  await performAction(host, { action: 'run-agent', taskId: task.id, agentId: 'node-runner' })
  await host.execute.whenIdle()
  assert.equal(host.service.getTask(task.id).task.status, 'review')
  host.execute.runTask = () => {
    throw new Error('agent gone')
  }
  const rejected = await performAction(host, { action: 'reject-task', taskId: task.id, reason: 'try the other path' })
  const comments = rejected.view.events.filter((event) => event.type === 'task.commented')
  assert.ok(comments.some((event) => event.actor.kind === 'system' && String(event.data.body).includes('Automatic re-dispatch to agent node-runner failed: agent gone')))
  assert.equal(fake.state.createCalls.length >= 1, true)
})

test('plugin host records the feedback event sequence against a temp DSH_HOME ledger', async (t) => {
  const { host, dataDir, fake } = setup(t)
  const task = host.service.createTask({ title: 'End to end', description: 'Sequence' }, { actor: HUMAN }).task
  const started = await host.dispatcher.startTask({ taskId: task.id, target: 'new-session' })
  let lease = leaseOf(host, task.id)
  host.service.blockTask(task.id, {
    runId: lease.runId,
    leaseToken: lease.leaseToken,
    reason: 'need a decision',
    question: {
      text: 'Ship behind a flag?',
      options: [
        { label: 'Yes', tradeoff: 'Safer rollout' },
        { label: 'No', tradeoff: 'Faster, harder to undo' },
      ],
      recommended: 'Yes',
    },
  })
  await performAction(host, { action: 'answer-block', taskId: task.id, option: 'Yes' })
  lease = leaseOf(host, task.id)
  host.service.completeTask(task.id, { runId: lease.runId, leaseToken: lease.leaseToken, summary: 'flag added' })
  await performAction(host, { action: 'reject-task', taskId: task.id, reason: 'cover the default path' })
  const view = host.service.getTask(task.id)
  const types = view.events.map((event) => event.type)
  assert.deepEqual(types.filter((type) => type !== 'run.heartbeat'), [
    'task.created',
    'task.claimed',
    'run.blocked',
    'task.commented',
    'task.unblocked',
    'task.claimed',
    'run.completed',
    'task.rejected',
    'task.claimed',
  ])
  assert.equal(view.task.status, 'in_progress')
  assert.equal(view.task.sessionId, started.sessionId)
  const ledger = JSON.parse(readFileSync(join(dataDir, 'board.json'), 'utf8'))
  assert.equal(ledger.tasks[task.id].status, 'in_progress')
  assert.equal(JSON.stringify(view).includes('leaseToken'), false)
  assert.equal(typeof ledger.runs[view.task.activeRunId].leaseToken, 'string')
  assert.ok(fake.state.promptCalls.length >= 3)
})
