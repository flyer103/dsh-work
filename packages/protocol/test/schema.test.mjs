import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import {
  validateActor, validateTask, validateRun, validateEvent, validateCreateInput,
} from '../src/index.js'
import {
  makeBoard, HUMAN, HUMAN_TWO, AGENT_A, AGENT_B, SYSTEM_ACTOR, assertPublicViewValid,
} from './helpers.mjs'

const DRAFT = 'https://json-schema.org/draft/2020-12/schema'

function loadSchema(name) {
  return JSON.parse(readFileSync(new URL(`../schemas/${name}`, import.meta.url), 'utf8'))
}

const schemas = {
  actor: loadSchema('actor.schema.json'),
  task: loadSchema('task.schema.json'),
  run: loadSchema('run.schema.json'),
  event: loadSchema('event.schema.json'),
  createInput: loadSchema('create-task-input.schema.json'),
}

function resolveRef(ref, root) {
  assert.ok(ref.startsWith('#/'), `unsupported ref ${ref}`)
  return ref.slice(2).split('/').map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))
    .reduce((node, key) => node[key], root)
}

function typeMatches(type, value) {
  if (type === 'null') return value === null
  if (type === 'boolean') return typeof value === 'boolean'
  if (type === 'string') return typeof value === 'string'
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value)
  if (type === 'integer') return typeof value === 'number' && Number.isInteger(value)
  if (type === 'array') return Array.isArray(value)
  if (type === 'object') return typeof value === 'object' && value !== null && !Array.isArray(value)
  throw new Error(`unsupported type ${type}`)
}

function validateSchema(schema, value, root = schema) {
  if (schema === true) return true
  if (schema === false) return false
  if (schema.$ref) return validateSchema(resolveRef(schema.$ref, root), value, root)
  if ('const' in schema && !isDeepStrictEqual(value, schema.const)) return false
  if (schema.enum && !schema.enum.some((item) => isDeepStrictEqual(value, item))) return false
  if (schema.not && validateSchema(schema.not, value, root)) return false
  if (schema.allOf && !schema.allOf.every((sub) => validateSchema(sub, value, root))) return false
  if (schema.anyOf && !schema.anyOf.some((sub) => validateSchema(sub, value, root))) return false
  if (schema.oneOf) {
    const matches = schema.oneOf.filter((sub) => validateSchema(sub, value, root)).length
    if (matches !== 1) return false
  }
  if (schema.if) {
    const condition = validateSchema(schema.if, value, root)
    if (condition && schema.then && !validateSchema(schema.then, value, root)) return false
    if (!condition && schema.else && !validateSchema(schema.else, value, root)) return false
  }
  if (schema.type && !typeMatches(schema.type, value)) return false
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    if (schema.required && !schema.required.every((key) => Object.prototype.hasOwnProperty.call(value, key))) return false
    if (schema.properties) {
      for (const [key, sub] of Object.entries(schema.properties)) {
        if (Object.prototype.hasOwnProperty.call(value, key) && !validateSchema(sub, value[key], root)) return false
      }
    }
    if (schema.propertyNames) {
      for (const key of Object.keys(value)) {
        if (!validateSchema(schema.propertyNames, key, root)) return false
      }
    }
    if (schema.additionalProperties !== undefined) {
      const known = new Set(Object.keys(schema.properties ?? {}))
      for (const key of Object.keys(value)) {
        if (known.has(key)) continue
        if (schema.additionalProperties === false) return false
        if (typeof schema.additionalProperties === 'object' && !validateSchema(schema.additionalProperties, value[key], root)) return false
      }
    }
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) return false
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return false
    if (schema.uniqueItems && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) return false
    if (schema.items && typeof schema.items === 'object') {
      for (const item of value) if (!validateSchema(schema.items, item, root)) return false
    }
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) return false
    if (schema.maxLength !== undefined && value.length > schema.maxLength) return false
    if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) return false
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) return false
    if (schema.maximum !== undefined && value > schema.maximum) return false
  }
  return true
}

test('schemas declare JSON Schema draft 2020-12 and cover required object kinds', () => {
  for (const name of ['actor', 'task', 'run', 'event', 'createInput']) {
    assert.equal(schemas[name].$schema, DRAFT, `${name} must use draft 2020-12`)
    assert.equal(typeof schemas[name].title, 'string')
  }
  assert.equal(schemas.task.$schema, DRAFT)
  assert.equal(schemas.run.$schema, DRAFT)
  assert.equal(schemas.event.$schema, DRAFT)
})

test('actor schema matches validateActor on valid and invalid fixtures', () => {
  const cases = [
    [HUMAN, true], [{ kind: 'human' }, true], [AGENT_A, true], [{ kind: 'agent', id: 'a' }, true],
    [{ kind: 'system', id: 'lease-sweep' }, true], [SYSTEM_ACTOR, true],
    [{ kind: 'agent' }, false], [{ kind: 'agent', id: '' }, false], [{ kind: 'agent', id: 5 }, false],
    [{ kind: 'robot', id: 'r' }, false], [{ kind: 'human', name: '' }, false],
    [{ kind: 'human', extra: true }, false], [null, false], [[], false], ['human', false],
  ]
  for (const [actor, expected] of cases) {
    assert.equal(validateSchema(schemas.actor, actor), expected, `schema actor ${JSON.stringify(actor)}`)
    assert.equal(validateActor(actor).ok, expected, `validator actor ${JSON.stringify(actor)}`)
  }
})

test('create-task input schema matches validateCreateInput', () => {
  const valid = [
    { title: 'x' },
    { title: '  padded  ', description: '', priority: 'normal', blockedBy: [], assignee: { kind: 'unassigned' }, workspace: null },
    { id: 'task_explicit-1.2:3', title: 'Build', description: 'd'.repeat(20000), priority: 'low', blockedBy: ['task_a'], assignee: { kind: 'agent', name: 'A' }, workspace: { workspaceId: 'w', cwd: '/tmp' } },
    { id: 'a', title: 'a'.repeat(200) },
    { id: 'a'.repeat(128), title: 'x' },
    { title: 'x', assignee: { kind: 'session', id: 's' }, workspace: {} },
  ]
  for (const input of valid) {
    assert.equal(validateSchema(schemas.createInput, input), true, `schema input ${JSON.stringify(input).slice(0, 120)}`)
    assert.equal(validateCreateInput(input).ok, true, `validator input ${JSON.stringify(input).slice(0, 120)}`)
  }
  const invalid = [
    null, [], {}, { title: '' }, { title: '   ' }, { title: 'a'.repeat(201) }, { title: 5 },
    { id: '', title: 'x' }, { id: ' bad', title: 'x' }, { id: '-bad', title: 'x' }, { id: 'a'.repeat(129), title: 'x' },
    { title: 'x', description: 5 }, { title: 'x', description: 'd'.repeat(20001) },
    { title: 'x', priority: 'critical' }, { title: 'x', blockedBy: ['a', 'a'] }, { title: 'x', blockedBy: [''] },
    { title: 'x', blockedBy: [1] }, { title: 'x', assignee: { kind: 'agent' } }, { title: 'x', assignee: { kind: 'unassigned', id: 'a' } },
    { title: 'x', workspace: { cwd: 1 } }, { title: 'x', workspace: { other: 'x' } },
    { title: 'x', actor: HUMAN }, { title: 'x', status: 'open' },
  ]
  for (const input of invalid) {
    assert.equal(validateSchema(schemas.createInput, input), false, `schema input ${JSON.stringify(input).slice(0, 120)}`)
    assert.equal(validateCreateInput(input).ok, false, `validator input ${JSON.stringify(input).slice(0, 120)}`)
  }
})

function buildWorkflow() {
  const { board, clock } = makeBoard()
  const views = []
  const push = (view) => { views.push(view); return view }
  const t1 = push(board.createTask({ id: 'task_schema_1', title: 'Schema one', description: 'd', priority: 'high', workspace: { workspaceId: 'w', cwd: '/tmp' } }, { actor: HUMAN })).task.id
  push(board.commentTask(t1, { actor: HUMAN, body: 'note' }))
  let claim = board.claimTask(t1, { actor: AGENT_A, leaseMs: 100 })
  views.push(claim)
  push(board.heartbeatTask(t1, { runId: claim.task.activeRunId, leaseToken: claim.leaseToken, leaseMs: 1000 }))
  push(board.completeTask(t1, { runId: claim.task.activeRunId, leaseToken: claim.leaseToken, summary: 'first', evidence: ['e'], artifacts: [{ path: 'p', label: 'L' }] }))
  push(board.rejectTask(t1, { actor: HUMAN, reason: 'redo' }))
  claim = board.claimTask(t1, { actor: AGENT_A, leaseMs: 100 })
  views.push(claim)
  push(board.blockTask(t1, { runId: claim.task.activeRunId, leaseToken: claim.leaseToken, reason: 'need input' }))
  push(board.unblockTask(t1, { actor: HUMAN }))
  claim = board.claimTask(t1, { actor: AGENT_A, leaseMs: 100 })
  views.push(claim)
  push(board.failTask(t1, { runId: claim.task.activeRunId, leaseToken: claim.leaseToken, error: 'boom' }))
  claim = board.claimTask(t1, { actor: AGENT_A, leaseMs: 100 })
  views.push(claim)
  push(board.completeTask(t1, { runId: claim.task.activeRunId, leaseToken: claim.leaseToken, summary: 'second' }))
  push(board.acceptTask(t1, { actor: HUMAN }))
  const t2 = push(board.createTask({ id: 'task_schema_2', title: 'Cancel', assignee: { kind: 'agent', id: 'agent-a' } }, { actor: HUMAN })).task.id
  push(board.assignTask(t2, { actor: HUMAN, assignee: { kind: 'agent', id: 'agent-a', name: 'Agent A' } }))
  claim = board.claimTask(t2, { actor: AGENT_A, leaseMs: 1000 })
  views.push(claim)
  push(board.cancelTask(t2, { actor: HUMAN, reason: 'stop' }))
  const t3 = push(board.createTask({ id: 'task_schema_3', title: 'Expire' }, { actor: HUMAN })).task.id
  claim = board.claimTask(t3, { actor: AGENT_A, leaseMs: 100 })
  views.push(claim)
  clock.advance(1000)
  push(board.sweep())
  push(board.getTask(t3))
  push(board.listTasks())
  return { views, board }
}

test('all workflow tasks, public runs and events satisfy schemas and validators', () => {
  const { views, board } = buildWorkflow()
  const eventTypes = new Set()
  let checkedTasks = 0
  let checkedRuns = 0
  let checkedEvents = 0
  const checkView = (view) => {
    if (!view || !view.task || !Array.isArray(view.runs) || !Array.isArray(view.events)) return
    assertPublicViewValid(view)
    assert.equal(validateSchema(schemas.task, view.task), true, JSON.stringify(view.task))
    assert.equal(validateTask(view.task).ok, true)
    checkedTasks += 1
    for (const run of view.runs) {
      assert.equal('leaseToken' in run, false)
      assert.equal('leaseMs' in run, false)
      assert.equal(validateSchema(schemas.run, run), true, JSON.stringify(run))
      assert.equal(validateRun(run).ok, true)
      checkedRuns += 1
    }
    for (const event of view.events) {
      assert.equal(validateSchema(schemas.event, event), true, JSON.stringify(event))
      assert.equal(validateEvent(event).ok, true)
      eventTypes.add(event.type)
      checkedEvents += 1
    }
  }
  for (const view of views) {
    if (Array.isArray(view)) for (const task of view) checkView(board.getTask(task.id))
    else checkView(view)
  }
  assert.ok(checkedTasks >= 10)
  assert.ok(checkedRuns >= 10)
  assert.ok(checkedEvents >= 20)
  assert.deepEqual([...eventTypes].sort(), [
    'run.blocked', 'run.completed', 'run.expired', 'run.failed', 'run.heartbeat',
    'task.accepted', 'task.assigned', 'task.cancelled', 'task.claimed', 'task.commented',
    'task.created', 'task.rejected', 'task.unblocked',
  ])
})

test('schemas and validators both reject malformed or leaking objects', () => {
  const { board, clock } = makeBoard()
  const id = board.createTask({ id: 'task_schema_bad', title: 'Bad', description: 'd' }, { actor: HUMAN }).task.id
  const claim = board.claimTask(id, { actor: AGENT_A, leaseMs: 100 })
  clock.advance(10)
  const completed = board.completeTask(id, {
    runId: claim.task.activeRunId, leaseToken: claim.leaseToken, summary: 'ok',
    evidence: ['e'], artifacts: [{ path: 'p' }],
  })
  const task = completed.task
  const run = completed.runs[0]
  const event = completed.events[0]
  const taskCases = [
    task,
    { ...task, status: 'bogus' },
    { ...task, priority: 'critical' },
    { ...task, title: ' padded ' },
    { ...task, title: '' },
    { ...task, revision: 0 },
    { ...task, attempts: -1 },
    { ...task, blockedBy: ['a', 'a'] },
    { ...task, blockedBy: [''] },
    { ...task, description: 'd'.repeat(20001) },
    { ...task, lastError: '' },
    { ...task, activeRunId: '' },
    { ...task, leaseToken: 'secret' },
    { ...task, unknown: true },
    JSON.parse(JSON.stringify(task)).result && { ...task, result: { ...task.result, summary: '' } },
    { ...task, result: { ...task.result, artifacts: [{ path: '   ' }] } },
    { ...task, result: { ...task.result, artifacts: Array.from({ length: 101 }, (_, i) => ({ path: `p${i}` })) } },
    { ...task, createdBy: { kind: 'agent' } },
  ]
  for (const item of taskCases) {
    if (!item) continue
    const schemaOk = validateSchema(schemas.task, item)
    const validatorOk = validateTask(item).ok
    assert.equal(schemaOk, validatorOk, `task agreement for ${JSON.stringify(item).slice(0, 80)}`)
  }
  assert.equal(validateSchema(schemas.task, { ...task }), true)
  assert.equal(validateTask({ ...task }).ok, true)
  assert.equal(schemaCheckTaskSecrets(task), true)
  const runCases = [
    run,
    { ...run, leaseToken: 'secret' },
    { ...run, leaseMs: 123 },
    { ...run, status: 'paused' },
    { ...run, actor: { kind: 'human', id: 'h' } },
    { ...run, actor: { kind: 'agent' } },
    { ...run, sessionId: null },
    { ...run, startedAt: -1 },
    { ...run, endedAt: 'x' },
    { ...run, summary: '' },
    { ...run, evidence: [''] },
    { ...run, artifacts: [{ label: 'no path' }] },
    { ...run, error: '' },
    { ...run, reason: 'r'.repeat(4001) },
    { ...run, extra: 1 },
    (() => { const { heartbeatAt, ...rest } = run; return rest })(),
  ]
  for (const item of runCases) {
    const schemaOk = validateSchema(schemas.run, item)
    const validatorOk = validateRun(item).ok
    assert.equal(schemaOk, validatorOk, `run agreement for ${JSON.stringify(item).slice(0, 80)}`)
  }
  assert.equal(validateSchema(schemas.run, { ...run }), true)
  assert.equal(validateRun({ ...run }).ok, true)
  const eventCases = [
    event,
    { ...event, type: 'task.deleted' },
    { ...event, seq: 0 },
    { ...event, seq: 1.5 },
    { ...event, at: -1 },
    { ...event, actor: { kind: 'agent' } },
    { ...event, data: 'text' },
    { ...event, data: { leaseToken: 'secret' } },
    { ...event, data: { leaseMs: 5 } },
    { ...event, data: { nested: { leaseToken: 'secret' } } },
    { ...event, data: { nested: [{ leaseMs: 5 }] } },
    { ...event, data: { body: 7 } },
    { ...event, unknown: 1 },
    (() => { const { actor, ...rest } = event; return rest })(),
  ]
  for (const item of eventCases) {
    const schemaOk = validateSchema(schemas.event, item)
    const validatorOk = validateEvent(item).ok
    assert.equal(schemaOk, validatorOk, `event agreement for ${JSON.stringify(item).slice(0, 80)}`)
  }
  const runEvent = completed.events.find((item) => item.type === 'run.completed')
  const { runId, ...runEventWithoutId } = runEvent
  assert.equal(runId.length > 0, true)
  assert.equal(validateSchema(schemas.event, runEventWithoutId), false)
  assert.equal(validateEvent(runEventWithoutId).ok, false)
  assert.equal(validateSchema(schemas.event, runEvent), true)
  assert.equal(validateEvent(runEvent).ok, true)
  const actorCases = [
    HUMAN, AGENT_A, SYSTEM_ACTOR,
    { kind: 'agent' }, { kind: 'human', extra: 1 }, { kind: 'nope' }, { kind: 'agent', id: '' },
  ]
  for (const actor of actorCases) {
    assert.equal(validateSchema(schemas.actor, actor), validateActor(actor).ok)
  }
  const inputCases = [
    { id: 'bad id', title: 'x' },
    { title: 'x', description: 5 },
    { title: 'x', priority: 'extreme' },
    { title: 'x', blockedBy: ['a', 'a'] },
    { title: 'x', assignee: { kind: 'agent' } },
    { title: 'x', workspace: { unknown: 1 } },
    { title: 'x', unknown: 1 },
    { title: 'x', actor: HUMAN },
  ]
  for (const input of inputCases) {
    assert.equal(validateSchema(schemas.createInput, input), validateCreateInput(input).ok)
  }
})

function schemaCheckTaskSecrets(task) {
  return !('leaseToken' in task) && !('leaseMs' in task)
}

test('schema rejects leaked secrets and enforces trimmed strings and required fields', () => {
  const { board } = makeBoard()
  const id = board.createTask({ id: 'task_schema_trim', title: 'Trim' }, { actor: HUMAN }).task.id
  const claim = board.claimTask(id, { actor: AGENT_A })
  const completed = board.completeTask(id, { runId: claim.task.activeRunId, leaseToken: claim.leaseToken, summary: 'ok' })
  const run = completed.runs[0]
  assert.equal(validateSchema(schemas.run, run), true)
  assert.equal(validateSchema(schemas.run, { ...run, leaseToken: claim.leaseToken }), false)
  assert.equal(validateSchema(schemas.run, { ...run, leaseMs: 300000 }), false)
  const leaked = JSON.parse(JSON.stringify(completed))
  leaked.runs[0].leaseToken = claim.leaseToken
  assert.equal(validateSchema(schemas.run, leaked.runs[0]), false)
  assert.equal(validateRun(leaked.runs[0]).ok, false)
  assert.equal(validateSchema(schemas.event, { ...completed.events[0], data: { leaseToken: claim.leaseToken } }), false)
  assert.equal(validateEvent({ ...completed.events[0], data: { leaseToken: claim.leaseToken } }).ok, false)
  assert.equal(validateSchema(schemas.task, { ...completed.task, title: ' padded ' }), false)
  assert.equal(validateTask({ ...completed.task, title: ' padded ' }).ok, false)
})
