import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FileStore } from '../lib/store.js'
import { WorkBoardService } from '../lib/service.js'
import { WorkBoardError } from '../lib/errors.js'
import { createWorkTools, TOOL_NAMES } from '../lib/tools.js'

const HUMAN = { kind: 'human', id: 'human-1', name: 'Human One' }

function createBoard(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-tools-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const clock = { now: options.start ?? 3000000 }
  const store = new FileStore({ dataDir: dir })
  const service = new WorkBoardService({ store, now: () => clock.now, defaultLeaseMs: options.defaultLeaseMs ?? 300000 })
  return { dir, store, service, clock }
}

function setup(t, options) {
  const board = createBoard(t, options)
  const list = createWorkTools({ service: board.service })
  const byName = Object.fromEntries(list.map((tool) => [tool.name, tool]))
  return { ...board, list, byName }
}

function execFor(id = 'sess-a') {
  return { agent: { id } }
}

function makeTask(service, input = {}) {
  return service.createTask({ title: 'Tool task', description: 'Details', ...input }, { actor: HUMAN }).task
}

async function expectCode(fn, code) {
  await assert.rejects(fn, (error) => {
    assert.ok(error instanceof WorkBoardError, 'expected WorkBoardError, got ' + error)
    assert.equal(error.code, code)
    return true
  })
}

function assertNoSecrets(value, label) {
  const text = JSON.stringify(value)
  assert.equal(text.includes('leaseToken'), false, label + ' must not contain leaseToken')
  assert.equal(text.includes('leaseMs'), false, label + ' must not contain leaseMs')
}

test('createWorkTools exposes exactly the nine raw tool definitions and no work_accept', (t) => {
  assert.throws(() => createWorkTools(), TypeError)
  assert.throws(() => createWorkTools({}), TypeError)
  const { list } = setup(t)
  const names = list.map((tool) => tool.name)
  assert.deepEqual(names, [...TOOL_NAMES])
  assert.deepEqual(names, ['work_create', 'work_list', 'work_get', 'work_claim', 'work_heartbeat', 'work_complete', 'work_block', 'work_fail', 'work_comment'])
  assert.equal(names.includes('work_accept'), false)
  for (const tool of list) {
    assert.equal(typeof tool.name, 'string')
    assert.equal(typeof tool.description, 'string')
    assert.ok(tool.description.length > 0)
    assert.equal(tool.parameters.type, 'object')
    assert.equal(typeof tool.parameters.properties, 'object')
    assert.equal(tool.parameters.additionalProperties, false)
    assert.equal(typeof tool.output.schema, 'object')
    assert.equal(typeof tool.output.render, 'function')
    const rendered = tool.output.render({}, { ok: true, value: [1] })
    assert.deepEqual(rendered, [{ type: 'text', text: JSON.stringify({ ok: true, value: [1] }, null, 2) }])
    assert.equal(typeof tool.execute, 'function')
  }
  for (const [name, required] of Object.entries({
    work_create: ['title'],
    work_list: undefined,
    work_get: ['taskId'],
    work_claim: ['taskId'],
    work_heartbeat: ['taskId', 'leaseToken'],
    work_complete: ['taskId', 'leaseToken', 'summary'],
    work_block: ['taskId', 'leaseToken', 'reason'],
    work_fail: ['taskId', 'leaseToken', 'error'],
    work_comment: ['taskId', 'body'],
  })) {
    const tool = list.find((item) => item.name === name)
    assert.deepEqual(tool.parameters.required ?? [], required ?? [], name + ' required parameters')
  }
})

test('every tool derives its actor only from exec.agent and rejects missing agents', async (t) => {
  const { byName } = setup(t)
  for (const tool of Object.values(byName)) {
    await expectCode(() => tool.execute({}, undefined), 'forbidden')
    await expectCode(() => tool.execute({}, {}), 'forbidden')
    await expectCode(() => tool.execute({}, { agent: {} }), 'forbidden')
    await expectCode(() => tool.execute({}, { agent: { id: '' } }), 'forbidden')
    await expectCode(() => tool.execute({}, { agent: { id: 42 } }), 'forbidden')
  }
  const created = await byName.work_create.execute({ title: 'By session', actor: { kind: 'human', id: 'spoof', name: 'Spoof' }, createdBy: { kind: 'human' } }, execFor('sess-a'))
  assert.deepEqual(created.task.createdBy, { kind: 'agent', id: 'sess-a', name: 'sess-a' })
  const commented = await byName.work_comment.execute({ taskId: created.task.id, body: 'note', actor: { kind: 'human', id: 'spoof' } }, execFor('sess-a'))
  assert.deepEqual(commented.events.at(-1).actor, { kind: 'agent', id: 'sess-a', name: 'sess-a' })
  const claimed = await byName.work_claim.execute({ taskId: created.task.id }, execFor('sess-a'))
  assert.deepEqual(claimed.runs[0].actor, { kind: 'agent', id: 'sess-a', name: 'sess-a' })
  assert.equal(claimed.task.sessionId, 'sess-a')
})

test('work_create, work_list and work_get return public views without lease secrets', async (t) => {
  const { byName } = setup(t)
  const created = await byName.work_create.execute({
    title: 'Created through tool',
    description: 'Body',
    priority: 'high',
    workspace: { workspaceId: 'ws-1', cwd: '/repo' },
  }, execFor('sess-a'))
  assert.equal(created.task.title, 'Created through tool')
  assert.equal(created.task.priority, 'high')
  assert.equal(created.task.status, 'open')
  assert.deepEqual(created.task.workspace, { workspaceId: 'ws-1', cwd: '/repo' })
  assert.equal(created.runs.length, 0)
  assert.equal(created.events[0].type, 'task.created')
  assertNoSecrets(created, 'work_create result')
  const extra = await byName.work_create.execute({ title: 'Second', priority: 'low' }, execFor('sess-b'))
  assertNoSecrets(extra, 'work_create second result')
  const listed = await byName.work_list.execute({}, execFor('sess-a'))
  assert.equal(listed.tasks.length, 2)
  assertNoSecrets(listed, 'work_list result')
  const filtered = await byName.work_list.execute({ status: 'open', assigneeId: 'nobody' }, execFor('sess-a'))
  assert.deepEqual(filtered.tasks, [])
  await expectCode(() => byName.work_list.execute({ status: 'nope' }, execFor('sess-a')), 'invalid_input')
  const ignoredExtra = await byName.work_list.execute({ extra: true }, execFor('sess-a'))
  assert.equal(ignoredExtra.tasks.length, 2, 'tools forward only documented filter fields')
  const got = await byName.work_get.execute({ taskId: created.task.id }, execFor('sess-b'))
  assert.equal(got.task.id, created.task.id)
  assert.equal(got.task.title, 'Created through tool')
  assertNoSecrets(got, 'work_get result')
  await expectCode(() => byName.work_get.execute({ taskId: 'task_missing' }, execFor('sess-a')), 'task_not_found')
  await expectCode(() => byName.work_get.execute({}, execFor('sess-a')), 'invalid_input')
  await expectCode(() => byName.work_create.execute({ title: '' }, execFor('sess-a')), 'invalid_input')
  await expectCode(() => byName.work_create.execute({ title: 'X', blockedBy: ['task_missing'] }, execFor('sess-a')), 'invalid_input')
})

test('work_claim returns a lease token and enforces claim eligibility', async (t) => {
  const { service, byName, clock } = setup(t)
  const task = makeTask(service)
  const claimed = await byName.work_claim.execute({ taskId: task.id }, execFor('sess-a'))
  assert.equal(claimed.task.status, 'in_progress')
  assert.equal(claimed.task.activeRunId, claimed.runs[0].id)
  assert.equal(claimed.task.sessionId, 'sess-a')
  assert.equal(typeof claimed.leaseToken, 'string')
  assert.ok(claimed.leaseToken.length >= 32)
  const viewOnly = { ...claimed }
  delete viewOnly.leaseToken
  assertNoSecrets(viewOnly, 'work_claim view')
  assert.equal('leaseToken' in claimed.runs[0], false)
  assert.equal(JSON.stringify(claimed).includes('leaseMs'), false)
  await expectCode(() => byName.work_claim.execute({ taskId: task.id }, execFor('sess-b')), 'not_claimable')
  const assigned = makeTask(service, { assignee: { kind: 'agent', id: 'sess-b' } })
  await expectCode(() => byName.work_claim.execute({ taskId: assigned.id }, execFor('sess-a')), 'not_claimable')
  const byB = await byName.work_claim.execute({ taskId: assigned.id, leaseMs: 5000 }, execFor('sess-b'))
  assert.equal(byB.task.sessionId, 'sess-b')
  assert.equal(byB.runs[0].leaseExpiresAt, clock.now + 5000)
  const blocked = makeTask(service)
  await expectCode(() => byName.work_claim.execute({ taskId: blocked.id, leaseMs: 0 }, execFor('sess-a')), 'invalid_input')
  await expectCode(() => byName.work_claim.execute({}, execFor('sess-a')), 'invalid_input')
})

test('worker tools require a lease token and a token is only returned by work_claim', async (t) => {
  const { service, byName, clock } = setup(t)
  const task = makeTask(service)
  const claimed = await byName.work_claim.execute({ taskId: task.id }, execFor('sess-a'))
  const token = claimed.leaseToken
  const noActive = makeTask(service)
  for (const [name, args] of [
    ['work_heartbeat', { taskId: noActive.id, leaseToken: token }],
    ['work_complete', { taskId: noActive.id, leaseToken: token, summary: 'x' }],
    ['work_block', { taskId: noActive.id, leaseToken: token, reason: 'x' }],
    ['work_fail', { taskId: noActive.id, leaseToken: token, error: 'x' }],
  ]) {
    await expectCode(() => byName[name].execute(args, execFor('sess-a')), 'invalid_lease')
    const missingToken = { ...args }
    delete missingToken.leaseToken
    await expectCode(() => byName[name].execute(missingToken, execFor('sess-a')), 'invalid_lease')
    await expectCode(() => byName[name].execute({ ...args, leaseToken: 'wrong-token' }, execFor('sess-a')), 'invalid_lease')
  }
  clock.now += 100
  const beat = await byName.work_heartbeat.execute({ taskId: task.id, leaseToken: token, leaseMs: 9000 }, execFor('sess-a'))
  assert.equal(beat.task.status, 'in_progress')
  assert.equal(beat.runs[0].leaseExpiresAt, clock.now + 9000)
  assert.equal(beat.runs[0].heartbeatAt, clock.now)
  assert.equal(beat.events.at(-1).type, 'run.heartbeat')
  assertNoSecrets(beat, 'work_heartbeat result')
  const comment = await byName.work_comment.execute({ taskId: task.id, body: '  progress  ' }, execFor('sess-a'))
  assert.equal(comment.task.status, 'in_progress')
  assert.equal(comment.events.at(-1).data.body, 'progress')
  assertNoSecrets(comment, 'work_comment result')
  await expectCode(() => byName.work_comment.execute({ taskId: task.id, body: '   ' }, execFor('sess-a')), 'invalid_input')
  await expectCode(() => byName.work_comment.execute({ taskId: task.id }, execFor('sess-a')), 'invalid_input')
  const blocked = await byName.work_block.execute({
    taskId: task.id,
    leaseToken: token,
    reason: '  need info  ',
    question: {
      text: 'Which path?',
      options: [{ label: 'A', tradeoff: 'faster' }, { label: 'B', tradeoff: 'safer' }],
      recommended: 'B',
    },
  }, execFor('sess-a'))
  assert.equal(blocked.task.status, 'blocked')
  assert.equal(blocked.task.lastError, 'need info')
  assert.equal(blocked.runs[0].status, 'blocked')
  assert.equal(blocked.runs[0].reason, 'need info')
  assert.equal(blocked.runs[0].question.recommended, 'B')
  assertNoSecrets(blocked, 'work_block result')
  await expectCode(() => byName.work_block.execute({ taskId: task.id, leaseToken: token }, execFor('sess-a')), 'invalid_lease')
})

test('work_complete and work_fail end the active run with validated inputs', async (t) => {
  const { service, byName, clock } = setup(t)
  const task = makeTask(service)
  const claimed = await byName.work_claim.execute({ taskId: task.id }, execFor('sess-a'))
  const token = claimed.leaseToken
  await expectCode(() => byName.work_complete.execute({ taskId: task.id, leaseToken: token }, execFor('sess-a')), 'invalid_input')
  await expectCode(() => byName.work_complete.execute({ taskId: task.id, leaseToken: token, summary: 'x', evidence: [1] }, execFor('sess-a')), 'invalid_input')
  await expectCode(() => byName.work_complete.execute({ taskId: task.id, leaseToken: token, summary: 'x', artifacts: [{ path: '' }] }, execFor('sess-a')), 'invalid_input')
  clock.now += 25
  const done = await byName.work_complete.execute({
    taskId: task.id,
    leaseToken: token,
    summary: '  Done well  ',
    evidence: ['  npm test  '],
    artifacts: [{ path: '/tmp/report.txt', label: 'Report' }],
  }, execFor('sess-a'))
  assert.equal(done.task.status, 'review')
  assert.equal(done.task.activeRunId, null)
  assert.equal(done.task.result.summary, 'Done well')
  assert.deepEqual(done.task.result.evidence, ['npm test'])
  assert.deepEqual(done.task.result.artifacts, [{ path: '/tmp/report.txt', label: 'Report' }])
  assert.equal(done.task.result.completedAt, clock.now)
  assert.equal(done.runs[0].status, 'completed')
  assertNoSecrets(done, 'work_complete result')
  await expectCode(() => byName.work_complete.execute({ taskId: task.id, leaseToken: token, summary: 'again' }, execFor('sess-a')), 'invalid_lease')
  const failTask = makeTask(service)
  const failClaim = await byName.work_claim.execute({ taskId: failTask.id }, execFor('sess-b'))
  await expectCode(() => byName.work_fail.execute({ taskId: failTask.id, leaseToken: failClaim.leaseToken }, execFor('sess-b')), 'invalid_input')
  const failed = await byName.work_fail.execute({ taskId: failTask.id, leaseToken: failClaim.leaseToken, error: '  boom  ' }, execFor('sess-b'))
  assert.equal(failed.task.status, 'open')
  assert.equal(failed.task.activeRunId, null)
  assert.equal(failed.task.lastError, 'boom')
  assert.equal(failed.runs[0].status, 'failed')
  assert.equal(failed.runs[0].error, 'boom')
  assert.equal(failed.events.at(-1).type, 'run.failed')
  assertNoSecrets(failed, 'work_fail result')
  const retried = await byName.work_claim.execute({ taskId: failTask.id }, execFor('sess-b'))
  assert.equal(retried.task.attempts, 2)
  assert.notEqual(retried.leaseToken, failClaim.leaseToken)
})

test('expired lease invalidates the token for worker tools', async (t) => {
  const { service, byName, clock } = setup(t)
  const task = makeTask(service)
  const claimed = await byName.work_claim.execute({ taskId: task.id, leaseMs: 100 }, execFor('sess-a'))
  clock.now += 100
  await expectCode(() => byName.work_complete.execute({ taskId: task.id, leaseToken: claimed.leaseToken, summary: 'late' }, execFor('sess-a')), 'invalid_lease')
  const view = service.getTask(task.id)
  assert.equal(view.task.status, 'open')
  assert.equal(view.task.lastError, 'lease expired')
  assert.equal(view.runs[0].status, 'expired')
  const reclaimed = await byName.work_claim.execute({ taskId: task.id }, execFor('sess-b'))
  assert.equal(reclaimed.task.attempts, 2)
  assert.equal(reclaimed.task.status, 'in_progress')
  await expectCode(() => byName.work_heartbeat.execute({ taskId: task.id, leaseToken: claimed.leaseToken }, execFor('sess-a')), 'invalid_lease')
})

test('tool execute validates argument shapes', async (t) => {
  const { byName } = setup(t)
  await expectCode(() => byName.work_list.execute('nope', execFor()), 'invalid_input')
  await expectCode(() => byName.work_create.execute(null, execFor()), 'invalid_input')
  await expectCode(() => byName.work_get.execute([], execFor()), 'invalid_input')
})
