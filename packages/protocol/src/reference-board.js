import { randomBytes, timingSafeEqual } from 'node:crypto'
import {
  BOUNDS,
  DEFAULT_CANCEL_REASON,
  DEFAULT_LEASE_MS,
  DEFAULT_REJECT_REASON,
  LEASE_EXPIRED_ERROR,
  LEASE_SWEEP_ACTOR,
  TASK_STATUSES,
} from './constants.js'
import { WorkBoardError, errorMessageFromValidation } from './errors.js'
import {
  validateActor,
  validateAssignee,
  validateCreateInput,
  validateQuestion,
  validateUpdateInput,
} from './validators.js'

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function clone(value) {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => clone(item))
  const out = {}
  for (const key of Object.keys(value)) out[key] = clone(value[key])
  return out
}

function invalidInput(message, details) {
  return new WorkBoardError('invalid_input', message, details)
}

function validationFailure(errors) {
  return invalidInput(errorMessageFromValidation(errors), errors)
}

function normalizedActor(actor) {
  const out = { kind: actor.kind }
  if (actor.id !== undefined) out.id = actor.id
  if (actor.name !== undefined) out.name = actor.name
  return out
}

function normalizedAssignee(assignee) {
  if (assignee.kind === 'unassigned') return { kind: 'unassigned' }
  const out = { kind: assignee.kind }
  if (assignee.id !== undefined) out.id = assignee.id
  if (assignee.name !== undefined) out.name = assignee.name
  return out
}

function normalizedWorkspace(workspace) {
  if (workspace === null || workspace === undefined) return null
  const out = {}
  if (workspace.workspaceId !== undefined) out.workspaceId = workspace.workspaceId
  if (workspace.cwd !== undefined) out.cwd = workspace.cwd
  return out
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

function publicRun(run) {
  const out = {
    id: run.id,
    taskId: run.taskId,
    status: run.status,
    actor: clone(run.actor),
    sessionId: run.sessionId,
    leaseExpiresAt: run.leaseExpiresAt,
    heartbeatAt: run.heartbeatAt,
    startedAt: run.startedAt,
  }
  for (const key of ['endedAt', 'summary', 'evidence', 'artifacts', 'error', 'reason', 'question']) {
    if (run[key] !== undefined) out[key] = clone(run[key])
  }
  return out
}

export function createReferenceBoard(options) {
  const opts = options === undefined || options === null ? {} : options
  if (!isPlainObject(opts)) throw invalidInput('options must be a plain object')
  for (const key of Object.keys(opts)) {
    if (key !== 'now' && key !== 'defaultLeaseMs') throw invalidInput(`unknown option: ${key}`)
  }
  if (opts.now !== undefined && typeof opts.now !== 'function') {
    throw invalidInput('now must be a function returning milliseconds')
  }
  const nowFn = opts.now === undefined ? () => Date.now() : opts.now
  const defaultLeaseMs = opts.defaultLeaseMs === undefined
    ? DEFAULT_LEASE_MS
    : parseLeaseMs(opts.defaultLeaseMs, DEFAULT_LEASE_MS, 'defaultLeaseMs')

  const tasks = new Map()
  const runs = new Map()
  const events = []
  let nextSeq = 1

  function parseLeaseMs(value, fallback, field = 'leaseMs') {
    if (value === undefined) return fallback
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
      throw invalidInput(`${field} must be a positive integer number of milliseconds`)
    }
    return value
  }

  function parseExpectedRevision(value) {
    if (value === undefined) return null
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
      throw invalidInput('expectedRevision must be an integer >= 1')
    }
    return value
  }

  function parseTrimmed(value, field, min, max) {
    if (typeof value !== 'string') throw invalidInput(`${field} must be a string`)
    const trimmed = value.trim()
    if (trimmed.length < min || trimmed.length > max) {
      throw invalidInput(`${field} must be ${min}..${max} characters after trimming`)
    }
    return trimmed
  }

  function parseReasonOption(value, fallback, field) {
    if (value === undefined) return fallback
    return parseTrimmed(value, field, 1, BOUNDS.reasonMax)
  }

  function parseQuestion(value) {
    if (value === undefined) return undefined
    if (!isPlainObject(value)) throw invalidInput('question must be a plain object')
    const normalized = {
      text: parseTrimmed(value.text, 'question.text', 1, BOUNDS.questionTextMax),
      options: [],
    }
    if (!Array.isArray(value.options)) throw invalidInput('question.options must be an array')
    if (value.options.length < 1 || value.options.length > BOUNDS.questionOptionMax) {
      throw invalidInput(`question.options must contain 1..${BOUNDS.questionOptionMax} entries`)
    }
    const labels = new Set()
    normalized.options = value.options.map((option, index) => {
      if (!isPlainObject(option)) throw invalidInput(`question.options[${index}] must be a plain object`)
      for (const key of Object.keys(option)) {
        if (key !== 'label' && key !== 'tradeoff') throw invalidInput(`question.options[${index}].${key} is not allowed`)
      }
      const label = parseTrimmed(option.label, `question.options[${index}].label`, 1, BOUNDS.questionLabelMax)
      if (labels.has(label)) throw invalidInput('question.options labels must be unique')
      labels.add(label)
      return {
        label,
        tradeoff: parseTrimmed(option.tradeoff, `question.options[${index}].tradeoff`, 1, BOUNDS.questionTradeoffMax),
      }
    })
    for (const key of Object.keys(value)) {
      if (key !== 'text' && key !== 'options' && key !== 'recommended') throw invalidInput(`question.${key} is not allowed`)
    }
    if (value.recommended !== undefined) {
      const recommended = parseTrimmed(value.recommended, 'question.recommended', 1, BOUNDS.questionLabelMax)
      if (!labels.has(recommended)) throw invalidInput('question.recommended must match one option label')
      normalized.recommended = recommended
    }
    const checked = validateQuestion(normalized)
    if (!checked.ok) throw validationFailure(checked.errors)
    return normalized
  }

  function normalizeEvidence(evidence) {
    if (evidence === undefined) return []
    if (!Array.isArray(evidence)) throw invalidInput('evidence must be an array of strings')
    return evidence.map((entry, index) =>
      parseTrimmed(entry, `evidence[${index}]`, 1, BOUNDS.evidenceEntryMax))
  }

  function normalizeArtifacts(artifacts) {
    if (artifacts === undefined) return []
    if (!Array.isArray(artifacts)) throw invalidInput('artifacts must be an array')
    if (artifacts.length > BOUNDS.maxArtifacts) {
      throw invalidInput(`artifacts must contain at most ${BOUNDS.maxArtifacts} entries`)
    }
    return artifacts.map((artifact, index) => {
      if (!isPlainObject(artifact)) throw invalidInput(`artifacts[${index}] must be a plain object`)
      for (const key of Object.keys(artifact)) {
        if (key !== 'path' && key !== 'label') {
          throw invalidInput(`artifacts[${index}].${key} is not allowed`)
        }
      }
      const path = parseTrimmed(artifact.path, `artifacts[${index}].path`, 1, Number.MAX_SAFE_INTEGER)
      if (artifact.label !== undefined && typeof artifact.label !== 'string') {
        throw invalidInput(`artifacts[${index}].label must be a string`)
      }
      const out = { path }
      if (artifact.label !== undefined) out.label = artifact.label
      return out
    })
  }

  function normalizeOptions(options) {
    if (options === undefined || options === null) return {}
    if (!isPlainObject(options)) throw invalidInput('options must be a plain object')
    return options
  }

  function readNow() {
    const value = nowFn()
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
      throw invalidInput('now() must return a non-negative integer timestamp')
    }
    return value
  }

  function newTaskId() {
    let id
    do {
      id = 'task_' + randomBytes(8).toString('hex')
    } while (tasks.has(id))
    return id
  }

  function newRunId() {
    let id
    do {
      id = 'run_' + randomBytes(8).toString('hex')
    } while (runs.has(id))
    return id
  }

  function createLeaseToken() {
    return randomBytes(32).toString('hex')
  }

  function appendEvent(type, taskId, runId, actor, at, data) {
    const seq = nextSeq
    nextSeq += 1
    const event = { id: `evt_${seq}`, seq, type, taskId, actor: clone(actor), at }
    if (runId !== undefined) event.runId = runId
    if (data !== undefined) event.data = clone(data)
    events.push(event)
    return event
  }

  function validateActorOrThrow(actor) {
    const result = validateActor(actor)
    if (!result.ok) throw validationFailure(result.errors)
    return normalizedActor(actor)
  }

  function requireHuman(actor) {
    const normalized = validateActorOrThrow(actor)
    if (normalized.kind !== 'human') {
      throw new WorkBoardError('forbidden', 'operation requires a human actor')
    }
    return normalized
  }

  function requireHumanOrSystem(actor) {
    const normalized = validateActorOrThrow(actor)
    if (normalized.kind !== 'human' && normalized.kind !== 'system') {
      throw new WorkBoardError('forbidden', 'operation requires a human or system actor')
    }
    return normalized
  }

  function requireAgent(actor) {
    const normalized = validateActorOrThrow(actor)
    if (normalized.kind !== 'agent') {
      throw new WorkBoardError('forbidden', 'operation requires an agent actor')
    }
    return normalized
  }

  function lookupTask(taskId) {
    if (typeof taskId !== 'string' || taskId.length === 0) {
      throw invalidInput('taskId must be a non-empty string')
    }
    const task = tasks.get(taskId)
    if (!task) throw new WorkBoardError('task_not_found', `task not found: ${taskId}`)
    return task
  }

  function buildView(task) {
    const taskRuns = []
    for (const run of runs.values()) {
      if (run.taskId === task.id) taskRuns.push(run)
    }
    taskRuns.sort((a, b) => {
      if (a.startedAt !== b.startedAt) return a.startedAt - b.startedAt
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
    const taskEvents = events.filter((event) => event.taskId === task.id)
    return {
      task: clone(task),
      runs: taskRuns.map(publicRun),
      events: taskEvents.map((event) => clone(event)),
    }
  }

  function expireDue(at) {
    const due = []
    for (const task of tasks.values()) {
      if (task.status !== 'in_progress' || task.activeRunId === null) continue
      const run = runs.get(task.activeRunId)
      if (!run || run.status !== 'running') continue
      if (run.leaseExpiresAt <= at) due.push({ task, run })
    }
    due.sort((a, b) => {
      if (a.run.leaseExpiresAt !== b.run.leaseExpiresAt) return a.run.leaseExpiresAt - b.run.leaseExpiresAt
      return a.task.id < b.task.id ? -1 : a.task.id > b.task.id ? 1 : 0
    })
    const expiredTaskIds = []
    for (const { task, run } of due) {
      run.status = 'expired'
      run.endedAt = at
      task.status = 'open'
      task.activeRunId = null
      task.lastError = LEASE_EXPIRED_ERROR
      task.revision += 1
      task.updatedAt = at
      appendEvent('run.expired', task.id, run.id, LEASE_SWEEP_ACTOR, at, { runId: run.id })
      expiredTaskIds.push(task.id)
    }
    return expiredTaskIds
  }

  function checkRevision(task, expected) {
    if (expected !== null && task.revision !== expected) {
      throw new WorkBoardError(
        'revision_conflict',
        `expected revision ${expected} but task is at revision ${task.revision}`,
      )
    }
  }

  function requireLease(task, opts) {
    const runId = opts.runId
    const leaseToken = opts.leaseToken
    if (typeof runId !== 'string' || runId.length === 0) {
      throw new WorkBoardError('invalid_lease', 'missing or invalid runId')
    }
    if (typeof leaseToken !== 'string' || leaseToken.length === 0) {
      throw new WorkBoardError('invalid_lease', 'missing or invalid leaseToken')
    }
    if (task.activeRunId === null || task.status !== 'in_progress') {
      throw new WorkBoardError('invalid_lease', 'task has no active run')
    }
    const run = runs.get(task.activeRunId)
    if (
      !run ||
      run.taskId !== task.id ||
      run.status !== 'running' ||
      run.id !== runId ||
      !safeEqual(run.leaseToken, leaseToken)
    ) {
      throw new WorkBoardError('invalid_lease', 'stale or mismatched lease')
    }
    return run
  }

  function createsCycle(newId, blockedBy) {
    const visiting = new Set()
    const visited = new Set()
    function reachesTarget(currentId) {
      if (currentId === newId) return true
      if (visited.has(currentId)) return false
      if (visiting.has(currentId)) return true
      visiting.add(currentId)
      const current = tasks.get(currentId)
      if (current) {
        for (const dependencyId of current.blockedBy) {
          if (reachesTarget(dependencyId)) return true
        }
      }
      visiting.delete(currentId)
      visited.add(currentId)
      return false
    }
    return blockedBy.some((blockerId) => reachesTarget(blockerId))
  }

  function createTask(input, options) {
    const at = readNow()
    expireDue(at)
    const opts = normalizeOptions(options)
    const actor = validateActorOrThrow(opts.actor)
    const inputResult = validateCreateInput(input)
    if (!inputResult.ok) throw validationFailure(inputResult.errors)
    const blockedBy = input.blockedBy === undefined ? [] : [...input.blockedBy]
    let id
    if (input.id !== undefined) {
      if (tasks.has(input.id)) throw invalidInput(`task id already exists: ${input.id}`)
      id = input.id
    } else {
      id = newTaskId()
    }
    for (const blockerId of blockedBy) {
      if (blockerId === id) throw invalidInput('a task cannot block itself')
      if (!tasks.has(blockerId)) throw invalidInput(`unknown blocker id: ${blockerId}`)
    }
    if (createsCycle(id, blockedBy)) throw invalidInput('blockedBy would create a dependency cycle')
    const assignee = input.assignee === undefined
      ? { kind: 'unassigned' }
      : normalizedAssignee(input.assignee)
    const workspace = normalizedWorkspace(input.workspace)
    const task = {
      id,
      title: input.title.trim(),
      description: input.description === undefined ? '' : input.description,
      status: 'open',
      priority: input.priority === undefined ? 'normal' : input.priority,
      blockedBy,
      assignee,
      workspace,
      createdBy: actor,
      createdAt: at,
      updatedAt: at,
      revision: 1,
      activeRunId: null,
      sessionId: null,
      attempts: 0,
      result: null,
      lastError: null,
    }
    tasks.set(id, task)
    const event = appendEvent('task.created', id, undefined, actor, at, undefined)
    return { task: clone(task), runs: [], events: [clone(event)] }
  }

  function getTask(taskId) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    return buildView(task)
  }

  function listTasks(filter) {
    const at = readNow()
    expireDue(at)
    const f = filter === undefined || filter === null ? {} : filter
    if (!isPlainObject(f)) throw invalidInput('filter must be a plain object')
    for (const key of Object.keys(f)) {
      if (key !== 'status' && key !== 'assigneeId') throw invalidInput(`unknown filter property: ${key}`)
    }
    if (f.status !== undefined && !TASK_STATUSES.includes(f.status)) {
      throw invalidInput(`status must be one of ${TASK_STATUSES.join(', ')}`)
    }
    if (f.assigneeId !== undefined && (typeof f.assigneeId !== 'string' || f.assigneeId.length === 0)) {
      throw invalidInput('assigneeId must be a non-empty string')
    }
    let result = [...tasks.values()]
    if (f.status !== undefined) result = result.filter((task) => task.status === f.status)
    if (f.assigneeId !== undefined) {
      result = result.filter((task) =>
        task.assignee.kind !== 'unassigned' && task.assignee.id === f.assigneeId)
    }
    result.sort((a, b) => {
      if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
    return result.map((task) => clone(task))
  }

  function assignTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const actor = requireHumanOrSystem(opts.actor)
    if (task.status !== 'open' && task.status !== 'blocked') {
      throw new WorkBoardError('invalid_state', `cannot assign a task in status ${task.status}`)
    }
    const assigneeResult = validateAssignee(opts.assignee)
    if (!assigneeResult.ok) throw validationFailure(assigneeResult.errors)
    const expected = parseExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    const assignee = normalizedAssignee(opts.assignee)
    task.assignee = assignee
    task.revision += 1
    task.updatedAt = at
    appendEvent('task.assigned', task.id, undefined, actor, at, { assignee: clone(assignee) })
    return buildView(task)
  }

  function updateTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const actor = requireHuman(opts.actor)
    const allowedOptions = ['actor', 'title', 'description', 'priority', 'blockedBy', 'workspace', 'expectedRevision']
    for (const key of Object.keys(opts)) {
      if (!allowedOptions.includes(key)) throw invalidInput(`unknown option: ${key}`)
    }
    const input = {}
    for (const key of ['title', 'description', 'priority', 'blockedBy', 'workspace']) {
      if (opts[key] !== undefined) input[key] = opts[key]
    }
    const inputResult = validateUpdateInput(input)
    if (!inputResult.ok) throw validationFailure(inputResult.errors)
    if (task.status === 'done' || task.status === 'cancelled') {
      throw new WorkBoardError('invalid_state', `cannot update a task in status ${task.status}`)
    }
    const changes = {}
    if (Object.hasOwn(input, 'title')) changes.title = input.title.trim()
    if (Object.hasOwn(input, 'description')) changes.description = input.description
    if (Object.hasOwn(input, 'priority')) changes.priority = input.priority
    if (Object.hasOwn(input, 'workspace')) changes.workspace = normalizedWorkspace(input.workspace)
    if (Object.hasOwn(input, 'blockedBy')) {
      const blockedBy = [...input.blockedBy]
      for (const blockerId of blockedBy) {
        if (blockerId === task.id) throw invalidInput('a task cannot block itself')
        if (!tasks.has(blockerId)) throw invalidInput(`unknown blocker id: ${blockerId}`)
      }
      if (createsCycle(task.id, blockedBy)) throw invalidInput('blockedBy would create a dependency cycle')
      changes.blockedBy = blockedBy
    }
    const expected = parseExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    for (const [key, value] of Object.entries(changes)) task[key] = clone(value)
    task.revision += 1
    task.updatedAt = at
    appendEvent('task.updated', task.id, undefined, actor, at, { changes: clone(changes) })
    return buildView(task)
  }

  function claimTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const actor = requireAgent(opts.actor)
    const leaseMs = parseLeaseMs(opts.leaseMs, defaultLeaseMs)
    const expected = parseExpectedRevision(opts.expectedRevision)
    if (task.status !== 'open') {
      throw new WorkBoardError('not_claimable', `task is ${task.status}, not open`)
    }
    for (const blockerId of task.blockedBy) {
      const blocker = tasks.get(blockerId)
      if (!blocker || (blocker.status !== 'done' && blocker.status !== 'cancelled')) {
        throw new WorkBoardError('task_not_ready', `blocker ${blockerId} is not done or cancelled`)
      }
    }
    if (task.activeRunId !== null) {
      throw new WorkBoardError('not_claimable', 'task already has an active run')
    }
    const assignee = task.assignee
    if (assignee.kind === 'human') {
      throw new WorkBoardError('not_claimable', 'task is assigned to a human')
    }
    if (assignee.kind !== 'unassigned') {
      const idMatch = assignee.id !== undefined && actor.id === assignee.id
      const nameMatch = assignee.name !== undefined && actor.name !== undefined && actor.name === assignee.name
      if (!idMatch && !nameMatch) {
        throw new WorkBoardError('not_claimable', 'task is assigned to a different agent')
      }
    }
    checkRevision(task, expected)
    const run = {
      id: newRunId(),
      taskId: task.id,
      status: 'running',
      actor: clone(actor),
      sessionId: actor.id,
      leaseExpiresAt: at + leaseMs,
      heartbeatAt: at,
      startedAt: at,
      leaseToken: createLeaseToken(),
      leaseMs,
    }
    runs.set(run.id, run)
    task.status = 'in_progress'
    task.activeRunId = run.id
    task.sessionId = actor.id
    task.attempts += 1
    task.result = null
    task.lastError = null
    task.revision += 1
    task.updatedAt = at
    appendEvent('task.claimed', task.id, run.id, actor, at, { runId: run.id })
    return { ...buildView(task), leaseToken: run.leaseToken }
  }

  function heartbeatTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const run = requireLease(task, opts)
    const leaseMs = opts.leaseMs === undefined ? run.leaseMs : parseLeaseMs(opts.leaseMs, run.leaseMs)
    run.leaseExpiresAt = at + leaseMs
    run.heartbeatAt = at
    run.leaseMs = leaseMs
    task.revision += 1
    task.updatedAt = at
    appendEvent('run.heartbeat', task.id, run.id, run.actor, at, {
      runId: run.id,
      leaseExpiresAt: run.leaseExpiresAt,
    })
    return buildView(task)
  }

  function completeTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const run = requireLease(task, opts)
    const summary = parseTrimmed(opts.summary, 'summary', 1, BOUNDS.summaryMax)
    const evidence = normalizeEvidence(opts.evidence)
    const artifacts = normalizeArtifacts(opts.artifacts)
    run.status = 'completed'
    run.endedAt = at
    run.summary = summary
    run.evidence = clone(evidence)
    run.artifacts = clone(artifacts)
    task.status = 'review'
    task.activeRunId = null
    task.result = {
      summary,
      evidence: clone(evidence),
      artifacts: clone(artifacts),
      completedAt: at,
    }
    task.revision += 1
    task.updatedAt = at
    appendEvent('run.completed', task.id, run.id, run.actor, at, {
      runId: run.id,
      summary,
    })
    return buildView(task)
  }

  function blockTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const run = requireLease(task, opts)
    const reason = parseTrimmed(opts.reason, 'reason', 1, BOUNDS.reasonMax)
    const question = parseQuestion(opts.question)
    run.status = 'blocked'
    run.endedAt = at
    run.reason = reason
    if (question !== undefined) run.question = clone(question)
    task.status = 'blocked'
    task.activeRunId = null
    task.lastError = reason
    task.revision += 1
    task.updatedAt = at
    const data = {
      runId: run.id,
      reason,
    }
    if (question !== undefined) data.question = clone(question)
    appendEvent('run.blocked', task.id, run.id, run.actor, at, data)
    return buildView(task)
  }

  function failTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const run = requireLease(task, opts)
    const error = parseTrimmed(opts.error, 'error', 1, BOUNDS.errorMax)
    run.status = 'failed'
    run.endedAt = at
    run.error = error
    task.status = 'open'
    task.activeRunId = null
    task.lastError = error
    task.revision += 1
    task.updatedAt = at
    appendEvent('run.failed', task.id, run.id, run.actor, at, {
      runId: run.id,
      error,
    })
    return buildView(task)
  }

  function acceptTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const actor = requireHuman(opts.actor)
    if (task.status !== 'review') {
      throw new WorkBoardError('task_not_in_review', `task is ${task.status}, not review`)
    }
    const expected = parseExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    if (!task.result) throw new WorkBoardError('invalid_state', 'task is in review without a result')
    task.status = 'done'
    task.result = {
      ...clone(task.result),
      acceptedAt: at,
      acceptedBy: clone(actor),
    }
    task.revision += 1
    task.updatedAt = at
    appendEvent('task.accepted', task.id, undefined, actor, at, undefined)
    return buildView(task)
  }

  function rejectTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const actor = requireHumanOrSystem(opts.actor)
    if (task.status !== 'review') {
      throw new WorkBoardError('task_not_in_review', `task is ${task.status}, not review`)
    }
    const reason = parseReasonOption(opts.reason, DEFAULT_REJECT_REASON, 'reason')
    const expected = parseExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    if (!task.result) throw new WorkBoardError('invalid_state', 'task is in review without a result')
    task.status = 'open'
    task.result = {
      ...clone(task.result),
      rejectionReason: reason,
    }
    task.revision += 1
    task.updatedAt = at
    appendEvent('task.rejected', task.id, undefined, actor, at, { reason })
    return buildView(task)
  }

  function unblockTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const actor = requireHuman(opts.actor)
    if (task.status !== 'blocked') {
      throw new WorkBoardError('task_not_blocked', `task is ${task.status}, not blocked`)
    }
    const expected = parseExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    task.status = 'open'
    task.lastError = null
    task.revision += 1
    task.updatedAt = at
    appendEvent('task.unblocked', task.id, undefined, actor, at, undefined)
    return buildView(task)
  }

  function cancelTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const actor = requireHuman(opts.actor)
    if (task.status === 'done' || task.status === 'cancelled') {
      throw new WorkBoardError('invalid_state', `cannot cancel a task in status ${task.status}`)
    }
    const reason = parseReasonOption(opts.reason, DEFAULT_CANCEL_REASON, 'reason')
    const expected = parseExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    let cancelledRunId
    if (task.activeRunId !== null) {
      const run = runs.get(task.activeRunId)
      if (run) {
        run.status = 'cancelled'
        run.endedAt = at
        run.reason = reason
        cancelledRunId = run.id
      }
      task.activeRunId = null
    }
    task.status = 'cancelled'
    task.revision += 1
    task.updatedAt = at
    const data = { reason }
    if (cancelledRunId !== undefined) data.runId = cancelledRunId
    appendEvent('task.cancelled', task.id, cancelledRunId, actor, at, data)
    return buildView(task)
  }

  function commentTask(taskId, options) {
    const at = readNow()
    expireDue(at)
    const task = lookupTask(taskId)
    const opts = normalizeOptions(options)
    const actor = validateActorOrThrow(opts.actor)
    const body = parseTrimmed(opts.body, 'body', 1, BOUNDS.bodyMax)
    task.revision += 1
    task.updatedAt = at
    appendEvent('task.commented', task.id, undefined, actor, at, { body })
    return buildView(task)
  }

  function sweep(atArg) {
    let at
    if (atArg === undefined) {
      at = readNow()
    } else {
      if (typeof atArg !== 'number' || !Number.isInteger(atArg) || atArg < 0) {
        throw invalidInput('at must be a non-negative integer timestamp')
      }
      at = atArg
    }
    return { expiredTaskIds: expireDue(at) }
  }

  return {
    createTask,
    getTask,
    listTasks,
    assignTask,
    updateTask,
    claimTask,
    heartbeatTask,
    completeTask,
    blockTask,
    failTask,
    acceptTask,
    rejectTask,
    unblockTask,
    cancelTask,
    commentTask,
    sweep,
  }
}
