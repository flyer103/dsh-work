import { randomBytes, timingSafeEqual } from 'node:crypto'
import { WorkBoardError } from './errors.js'
import { normalizeState, REVIEW_STATUSES, REVIEW_VERDICTS, EXECUTION_STATUSES } from './store.js'

export { WorkBoardError, BoardError } from './errors.js'

export const TASK_STATUSES = Object.freeze(['open', 'in_progress', 'review', 'blocked', 'done', 'cancelled'])
export const RUN_STATUSES = Object.freeze(['running', 'completed', 'blocked', 'failed', 'expired', 'cancelled'])
export const ACTOR_KINDS = Object.freeze(['human', 'agent', 'system'])
export const ASSIGNEE_KINDS = Object.freeze(['unassigned', 'agent', 'session', 'human'])
export const PRIORITIES = Object.freeze(['low', 'normal', 'high', 'urgent'])
export const DEFAULT_LEASE_MS = 300000
export const LEASE_EXPIRED_ERROR = 'lease expired'
export const DEFAULT_REJECT_REASON = 'changes requested'
export const DEFAULT_CANCEL_REASON = 'cancelled'
export const LEASE_SWEEP_ACTOR = Object.freeze({ kind: 'system', id: 'lease-sweep' })
export const TASK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/

export const BOUNDS = Object.freeze({
  titleMax: 200,
  descriptionMax: 20000,
  summaryMax: 20000,
  reasonMax: 4000,
  errorMax: 4000,
  bodyMax: 4000,
  evidenceEntryMax: 4000,
  maxArtifacts: 100,
  questionTextMax: 4000,
  questionOptionMax: 10,
  questionLabelMax: 80,
  questionTradeoffMax: 400,
  reviewOutputMax: 20000,
  reviewSummaryMax: 4000,
  reviewErrorMax: 4000,
  executionOutputMax: 20000,
  executionSummaryMax: 20000,
  executionErrorMax: 4000,
})

function fail(code, message) {
  throw new WorkBoardError(code, message)
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function clone(value) {
  return value === undefined ? undefined : structuredClone(value)
}

function rejectUnknownKeys(object, allowed, path) {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) fail('invalid_input', path + '.' + key + ' is not allowed')
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.length > 0
}

function requireTrimmedString(value, path, maxLength) {
  if (typeof value !== 'string') fail('invalid_input', path + ' must be a string')
  const trimmed = value.trim()
  if (trimmed.length === 0) fail('invalid_input', path + ' must not be empty')
  if (trimmed.length > maxLength) fail('invalid_input', path + ' must be at most ' + maxLength + ' characters')
  return trimmed
}

function normalizeActor(value, path = 'actor') {
  if (!isPlainObject(value)) fail('invalid_input', path + ' must be a plain object')
  rejectUnknownKeys(value, ['kind', 'id', 'name'], path)
  if (!ACTOR_KINDS.includes(value.kind)) fail('invalid_input', path + '.kind is invalid')
  if (value.id !== undefined && !isNonEmptyString(value.id)) fail('invalid_input', path + '.id must be a non-empty string')
  if (value.name !== undefined && !isNonEmptyString(value.name)) fail('invalid_input', path + '.name must be a non-empty string')
  if (value.kind === 'agent' && !isNonEmptyString(value.id)) fail('invalid_input', 'agent actors must carry a non-empty id')
  const actor = { kind: value.kind }
  if (value.id !== undefined) actor.id = value.id
  if (value.name !== undefined) actor.name = value.name
  return actor
}

function requireKind(options, kind) {
  const actor = normalizeActor(options.actor)
  if (actor.kind !== kind) fail('forbidden', 'operation requires a ' + kind + ' actor')
  return actor
}

function requireHumanOrSystem(options) {
  const actor = normalizeActor(options.actor)
  if (actor.kind !== 'human' && actor.kind !== 'system') fail('forbidden', 'operation requires a human or system actor')
  return actor
}

function normalizeAssignee(value, { required = false } = {}) {
  if (value === undefined) {
    if (required) fail('invalid_input', 'assignee is required')
    return { kind: 'unassigned' }
  }
  if (!isPlainObject(value)) fail('invalid_input', 'assignee must be a plain object')
  rejectUnknownKeys(value, ['kind', 'id', 'name'], 'assignee')
  if (!ASSIGNEE_KINDS.includes(value.kind)) fail('invalid_input', 'assignee.kind is invalid')
  if (value.kind === 'unassigned') {
    if (value.id !== undefined) fail('invalid_input', 'assignee.id is not allowed on an unassigned assignee')
    if (value.name !== undefined) fail('invalid_input', 'assignee.name is not allowed on an unassigned assignee')
    return { kind: 'unassigned' }
  }
  if (value.id !== undefined && !isNonEmptyString(value.id)) fail('invalid_input', 'assignee.id must be a non-empty string')
  if (value.name !== undefined && !isNonEmptyString(value.name)) fail('invalid_input', 'assignee.name must be a non-empty string')
  if (value.id === undefined && value.name === undefined) fail('invalid_input', 'a non-unassigned assignee requires at least one of id or name')
  const assignee = { kind: value.kind }
  if (value.id !== undefined) assignee.id = value.id
  if (value.name !== undefined) assignee.name = value.name
  return assignee
}

function assigneeAllowsClaim(assignee, actor) {
  if (assignee.kind === 'unassigned') return true
  if (assignee.kind === 'human') return false
  const idMatch = assignee.id !== undefined && actor.id !== undefined && actor.id === assignee.id
  const nameMatch = assignee.name !== undefined && actor.name !== undefined && actor.name === assignee.name
  return idMatch || nameMatch
}

function normalizeWorkspace(value) {
  if (value === undefined || value === null) return null
  if (!isPlainObject(value)) fail('invalid_input', 'workspace must be null or a plain object')
  rejectUnknownKeys(value, ['workspaceId', 'cwd'], 'workspace')
  if (value.workspaceId !== undefined && typeof value.workspaceId !== 'string') fail('invalid_input', 'workspace.workspaceId must be a string')
  if (value.cwd !== undefined && typeof value.cwd !== 'string') fail('invalid_input', 'workspace.cwd must be a string')
  const workspace = {}
  if (value.workspaceId !== undefined) workspace.workspaceId = value.workspaceId
  if (value.cwd !== undefined) workspace.cwd = value.cwd
  return workspace
}

function normalizePriority(value) {
  if (value === undefined) return 'normal'
  if (!PRIORITIES.includes(value)) fail('invalid_input', 'priority must be one of ' + PRIORITIES.join(', '))
  return value
}

function normalizeDescription(value) {
  if (value === undefined) return ''
  if (typeof value !== 'string') fail('invalid_input', 'description must be a string')
  if (value.length > BOUNDS.descriptionMax) fail('invalid_input', 'description must be at most ' + BOUNDS.descriptionMax + ' characters')
  return value
}

function normalizeEvidence(value) {
  if (value === undefined) return []
  if (!Array.isArray(value)) fail('invalid_input', 'evidence must be an array of strings')
  return value.map((entry, index) => {
    if (typeof entry !== 'string') fail('invalid_input', 'evidence[' + index + '] must be a string')
    const trimmed = entry.trim()
    if (trimmed.length === 0 || trimmed.length > BOUNDS.evidenceEntryMax) fail('invalid_input', 'evidence[' + index + '] must be 1..' + BOUNDS.evidenceEntryMax + ' characters after trimming')
    return trimmed
  })
}

function normalizeArtifacts(value) {
  if (value === undefined) return []
  if (!Array.isArray(value)) fail('invalid_input', 'artifacts must be an array')
  if (value.length > BOUNDS.maxArtifacts) fail('invalid_input', 'artifacts must contain at most ' + BOUNDS.maxArtifacts + ' entries')
  return value.map((entry, index) => {
    if (!isPlainObject(entry)) fail('invalid_input', 'artifacts[' + index + '] must be a plain object')
    rejectUnknownKeys(entry, ['path', 'label'], 'artifacts[' + index + ']')
    if (typeof entry.path !== 'string') fail('invalid_input', 'artifacts[' + index + '].path must be a string')
    const path = entry.path.trim()
    if (path.length === 0) fail('invalid_input', 'artifacts[' + index + '].path must not be empty')
    if (entry.label !== undefined && typeof entry.label !== 'string') fail('invalid_input', 'artifacts[' + index + '].label must be a string')
    const artifact = { path }
    if (entry.label !== undefined) artifact.label = entry.label
    return artifact
  })
}

function normalizeExpectedRevision(value) {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) fail('invalid_input', 'expectedRevision must be an integer >= 1')
  return value
}

function checkRevision(task, expected) {
  if (expected !== undefined && task.revision !== expected) fail('revision_conflict', 'expected revision ' + expected + ' but task is at revision ' + task.revision)
}

function normalizeLeaseMs(value, fallback) {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) fail('invalid_input', 'leaseMs must be a positive integer number of milliseconds')
  return value
}

function normalizeReasonOption(value, fallback, field) {
  if (value === undefined) return fallback
  return requireTrimmedString(value, field, BOUNDS.reasonMax)
}

function normalizeBlockedBy(value, state, newId) {
  if (value === undefined) return []
  if (!Array.isArray(value)) fail('invalid_input', 'blockedBy must be an array of task ids')
  const seen = new Set()
  const blockedBy = []
  for (const entry of value) {
    if (!isNonEmptyString(entry)) fail('invalid_input', 'blockedBy entries must be non-empty strings')
    if (seen.has(entry)) fail('invalid_input', 'blockedBy contains a duplicate id')
    seen.add(entry)
    if (entry === newId) fail('invalid_input', 'a task cannot block itself')
    if (!Object.hasOwn(state.tasks, entry)) fail('invalid_input', 'unknown blocker id: ' + entry)
    blockedBy.push(entry)
  }
  for (const blockerId of blockedBy) {
    if (reachesTask(state, blockerId, newId)) fail('invalid_input', 'blockedBy would create a dependency cycle')
  }
  return blockedBy
}

function reachesTask(state, fromId, targetId) {
  const stack = [fromId]
  const seen = new Set()
  while (stack.length > 0) {
    const id = stack.pop()
    if (id === targetId) return true
    if (seen.has(id)) continue
    seen.add(id)
    const task = state.tasks[id]
    if (!task || !Array.isArray(task.blockedBy)) continue
    for (const blockerId of task.blockedBy) stack.push(blockerId)
  }
  return false
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

function publicRun(run) {
  const view = {
    id: run.id,
    taskId: run.taskId,
    status: run.status,
    actor: clone(run.actor),
    sessionId: run.sessionId,
    leaseExpiresAt: run.leaseExpiresAt,
    heartbeatAt: run.heartbeatAt,
    startedAt: run.startedAt,
  }
  if (run.endedAt !== undefined) view.endedAt = run.endedAt
  if (run.summary !== undefined) view.summary = run.summary
  if (run.evidence !== undefined) view.evidence = clone(run.evidence)
  if (run.artifacts !== undefined) view.artifacts = clone(run.artifacts)
  if (run.error !== undefined) view.error = run.error
  if (run.reason !== undefined) view.reason = run.reason
  if (run.question !== undefined) view.question = clone(run.question)
  return view
}

function normalizeQuestion(value) {
  if (value === undefined) return undefined
  if (!isPlainObject(value)) fail('invalid_input', 'question must be a plain object')
  rejectUnknownKeys(value, ['text', 'options', 'recommended'], 'question')
  const text = requireTrimmedString(value.text, 'question.text', BOUNDS.questionTextMax)
  if (!Array.isArray(value.options)) fail('invalid_input', 'question.options must be an array')
  if (value.options.length < 1 || value.options.length > BOUNDS.questionOptionMax) {
    fail('invalid_input', 'question.options must contain 1..' + BOUNDS.questionOptionMax + ' entries')
  }
  const labels = new Set()
  const options = value.options.map((option, index) => {
    if (!isPlainObject(option)) fail('invalid_input', 'question.options[' + index + '] must be a plain object')
    rejectUnknownKeys(option, ['label', 'tradeoff'], 'question.options[' + index + ']')
    const label = requireTrimmedString(option.label, 'question.options[' + index + '].label', BOUNDS.questionLabelMax)
    if (labels.has(label)) fail('invalid_input', 'question.options labels must be unique')
    labels.add(label)
    return {
      label,
      tradeoff: requireTrimmedString(option.tradeoff, 'question.options[' + index + '].tradeoff', BOUNDS.questionTradeoffMax),
    }
  })
  const question = { text, options }
  if (value.recommended !== undefined) {
    const recommended = requireTrimmedString(value.recommended, 'question.recommended', BOUNDS.questionLabelMax)
    if (!labels.has(recommended)) fail('invalid_input', 'question.recommended must match one option label')
    question.recommended = recommended
  }
  return question
}

export class WorkBoardService {
  constructor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {}
    if (!opts.store || typeof opts.store.load !== 'function' || typeof opts.store.save !== 'function') {
      throw new TypeError('WorkBoardService requires a store with load() and save()')
    }
    this.store = opts.store
    this._nowFn = typeof opts.now === 'function' ? opts.now : () => Date.now()
    this.defaultLeaseMs = typeof opts.defaultLeaseMs === 'number' && Number.isInteger(opts.defaultLeaseMs) && opts.defaultLeaseMs > 0
      ? opts.defaultLeaseMs
      : DEFAULT_LEASE_MS
    this._state = normalizeState(this.store.load())
    this._reviewHooks = {}
    this._runHooks = {}
  }

  _now() {
    const value = this._nowFn()
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) fail('invalid_input', 'now() must return a non-negative integer timestamp')
    return value
  }

  _persist() {
    this.store.save(this._state)
  }

  _options(options) {
    if (options === undefined || options === null) return {}
    if (!isPlainObject(options)) fail('invalid_input', 'options must be a plain object')
    return options
  }

  _requireTask(taskId) {
    if (!isNonEmptyString(taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    const task = this._state.tasks[taskId]
    if (!task) fail('task_not_found', 'task not found: ' + taskId)
    return task
  }

  _newTaskId() {
    while (true) {
      const id = 'task_' + randomBytes(12).toString('hex')
      if (!Object.hasOwn(this._state.tasks, id)) return id
    }
  }

  _newRunId() {
    while (true) {
      const id = 'run_' + randomBytes(12).toString('hex')
      if (!Object.hasOwn(this._state.runs, id)) return id
    }
  }

  _appendEvent(type, taskId, actor, at, { runId, data } = {}) {
    const seq = this._state.nextSeq
    this._state.nextSeq = seq + 1
    const event = { id: 'evt_' + seq, seq, type, taskId }
    if (runId !== undefined) event.runId = runId
    event.actor = clone(actor)
    event.at = at
    if (data !== undefined) event.data = clone(data)
    this._state.events.push(event)
    return event
  }

  _taskView(task, extra) {
    const runs = Object.values(this._state.runs)
      .filter((run) => run.taskId === task.id)
      .sort((a, b) => (a.startedAt - b.startedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map(publicRun)
    const events = this._state.events
      .filter((event) => event.taskId === task.id)
      .sort((a, b) => a.seq - b.seq)
      .map((event) => clone(event))
    const view = { task: clone(task), runs, events }
    if (extra !== undefined) Object.assign(view, extra)
    return view
  }

  _expireDue(at) {
    const due = []
    for (const task of Object.values(this._state.tasks)) {
      if (task.status !== 'in_progress' || task.activeRunId === null) continue
      const run = this._state.runs[task.activeRunId]
      if (!run || run.status !== 'running') continue
      if (run.leaseExpiresAt <= at) due.push({ task, run })
    }
    if (due.length === 0) return []
    due.sort((a, b) => (a.run.leaseExpiresAt !== b.run.leaseExpiresAt ? a.run.leaseExpiresAt - b.run.leaseExpiresAt : (a.task.id < b.task.id ? -1 : a.task.id > b.task.id ? 1 : 0)))
    const snapshot = clone(this._state)
    const expiredTaskIds = []
    try {
      for (const { task, run } of due) {
        run.status = 'expired'
        run.endedAt = at
        task.status = 'open'
        task.activeRunId = null
        task.lastError = LEASE_EXPIRED_ERROR
        task.revision += 1
        task.updatedAt = at
        this._appendEvent('run.expired', task.id, LEASE_SWEEP_ACTOR, at, { runId: run.id, data: { runId: run.id } })
        expiredTaskIds.push(task.id)
      }
      this._persist()
    } catch (error) {
      this._state = snapshot
      throw error
    }
    for (const { task, run } of due) {
      this._notifyRunStopped({ taskId: task.id, runId: run.id, reason: LEASE_EXPIRED_ERROR, cause: 'lease-expired' })
    }
    return expiredTaskIds
  }

  _mutate(fn) {
    const snapshot = clone(this._state)
    try {
      const result = fn()
      this._persist()
      return result
    } catch (error) {
      this._state = snapshot
      throw error
    }
  }

  setReviewHooks(hooks) {
    this._reviewHooks = isPlainObject(hooks) ? { ...hooks } : {}
  }

  setRunHooks(hooks) {
    this._runHooks = isPlainObject(hooks) ? { ...hooks } : {}
  }

  _notifyReview(name, payload) {
    const hook = this._reviewHooks && this._reviewHooks[name]
    if (typeof hook !== 'function') return
    try {
      const result = hook(payload)
      if (result && typeof result.then === 'function') result.then(undefined, () => {})
    } catch {
    }
  }

  _notifyRunStopped(payload) {
    const hook = this._runHooks && this._runHooks.onRunStopped
    if (typeof hook !== 'function') return
    try {
      const result = hook(payload)
      if (result && typeof result.then === 'function') result.then(undefined, () => {})
    } catch {
    }
  }

  _reviewRecords() {
    return isPlainObject(this._state.reviews) ? this._state.reviews : {}
  }

  addReview(input) {
    const at = this._now()
    if (!isPlainObject(input)) fail('invalid_input', 'review input must be a plain object')
    if (!isNonEmptyString(input.taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    const task = this._state.tasks[input.taskId]
    if (!task) fail('task_not_found', 'task not found: ' + input.taskId)
    return this._mutate(() => {
      if (!isPlainObject(this._state.reviews)) this._state.reviews = {}
      let id
      while (true) {
        id = 'rev_' + randomBytes(12).toString('hex')
        if (!Object.hasOwn(this._state.reviews, id)) break
      }
      const record = {
        id,
        taskId: input.taskId,
        resultCompletedAt: typeof input.resultCompletedAt === 'number' && Number.isFinite(input.resultCompletedAt) ? input.resultCompletedAt : 0,
        reviewerId: typeof input.reviewerId === 'string' ? input.reviewerId : '',
        reviewerName: typeof input.reviewerName === 'string' ? input.reviewerName : '',
        kind: input.kind === 'remote' ? 'remote' : 'local',
        trigger: input.trigger === 'manual' ? 'manual' : 'auto',
        status: 'running',
        verdict: null,
        summary: '',
        output: '',
        exitCode: null,
        error: null,
        startedAt: at,
        endedAt: null,
      }
      if (isPlainObject(input.delivery) && (input.delivery.kind === 'git' || input.delivery.kind === 'none')) {
        record.delivery = {
          kind: input.delivery.kind,
          branch: typeof input.delivery.branch === 'string' && input.delivery.branch.length > 0 ? input.delivery.branch : null,
          commit: typeof input.delivery.commit === 'string' && input.delivery.commit.length > 0 ? input.delivery.commit : null,
        }
        if (typeof input.delivery.base === 'string' && input.delivery.base.length > 0) record.delivery.base = input.delivery.base
      }
      this._state.reviews[id] = record
      return clone(record)
    })
  }

  setRunDeliveryBase(runId, sha) {
    if (!isNonEmptyString(runId)) fail('invalid_input', 'runId must be a non-empty string')
    if (typeof sha !== 'string' || !/^[0-9a-f]{7,64}$/i.test(sha)) fail('invalid_input', 'delivery base must be a commit SHA')
    const run = this._state.runs[runId]
    if (!run) fail('invalid_input', 'run not found: ' + runId)
    return this._mutate(() => {
      run.deliveryBase = sha
      return sha
    })
  }

  getRunDeliveryBase(taskId) {
    if (!isNonEmptyString(taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    const runs = Object.values(this._state.runs)
      .filter((run) => run.taskId === taskId && typeof run.deliveryBase === 'string' && run.deliveryBase.length > 0)
      .sort((a, b) => (a.startedAt - b.startedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    return runs.length > 0 ? runs[0].deliveryBase : null
  }

  rememberTaskWorkspace(taskId, workspace) {
    if (!isNonEmptyString(taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    const task = this._requireTask(taskId)
    const next = normalizeWorkspace(workspace)
    if (!next) return task.workspace ? clone(task.workspace) : null
    return this._mutate(() => {
      task.workspace = { ...(isPlainObject(task.workspace) ? task.workspace : {}), ...next }
      return clone(task.workspace)
    })
  }

  attachReviewDelivery(reviewId, delivery) {
    if (!isNonEmptyString(reviewId)) fail('invalid_input', 'reviewId must be a non-empty string')
    const reviews = this._reviewRecords()
    const record = reviews[reviewId]
    if (!record) fail('invalid_input', 'review not found: ' + reviewId)
    if (!isPlainObject(delivery) || (delivery.kind !== 'git' && delivery.kind !== 'none')) return clone(record)
    return this._mutate(() => {
      record.delivery = {
        kind: delivery.kind,
        branch: typeof delivery.branch === 'string' && delivery.branch.length > 0 ? delivery.branch : null,
        commit: typeof delivery.commit === 'string' && delivery.commit.length > 0 ? delivery.commit : null,
      }
      if (typeof delivery.base === 'string' && delivery.base.length > 0) record.delivery.base = delivery.base
      return clone(record)
    })
  }

  updateReview(reviewId, patch) {
    const at = this._now()
    if (!isNonEmptyString(reviewId)) fail('invalid_input', 'reviewId must be a non-empty string')
    if (!isPlainObject(patch)) fail('invalid_input', 'patch must be a plain object')
    const reviews = this._reviewRecords()
    const record = reviews[reviewId]
    if (!record) fail('invalid_input', 'review not found: ' + reviewId)
    return this._mutate(() => {
      if (typeof patch.status === 'string' && REVIEW_STATUSES.includes(patch.status)) record.status = patch.status
      if (patch.verdict === null || (typeof patch.verdict === 'string' && REVIEW_VERDICTS.includes(patch.verdict))) record.verdict = patch.verdict
      if (typeof patch.summary === 'string') record.summary = patch.summary.slice(0, BOUNDS.reviewSummaryMax)
      if (typeof patch.output === 'string') record.output = patch.output.slice(0, BOUNDS.reviewOutputMax)
      if (patch.exitCode === null || (typeof patch.exitCode === 'number' && Number.isInteger(patch.exitCode))) record.exitCode = patch.exitCode
      if (patch.error === null || typeof patch.error === 'string') record.error = patch.error === null ? null : patch.error.slice(0, BOUNDS.reviewErrorMax)
      record.endedAt = typeof patch.endedAt === 'number' && Number.isFinite(patch.endedAt) ? patch.endedAt : at
      return clone(record)
    })
  }

  getReview(reviewId) {
    if (!isNonEmptyString(reviewId)) fail('invalid_input', 'reviewId must be a non-empty string')
    const record = this._reviewRecords()[reviewId]
    return record ? clone(record) : null
  }

  listReviews() {
    return Object.values(this._reviewRecords())
      .map((record) => clone(record))
      .sort((a, b) => (a.startedAt - b.startedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  }

  getReviews(taskId) {
    if (!isNonEmptyString(taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    return this.listReviews().filter((review) => review.taskId === taskId)
  }

  interruptRunningReviews(atArg) {
    const at = atArg === undefined ? this._now() : atArg
    const records = Object.values(this._reviewRecords())
    if (!records.some((record) => record.status === 'running')) return 0
    return this._mutate(() => {
      let count = 0
      for (const record of Object.values(this._reviewRecords())) {
        if (record.status !== 'running') continue
        record.status = 'failed'
        record.verdict = null
        record.error = 'interrupted by host restart'
        record.endedAt = at
        count += 1
      }
      return count
    })
  }

  cancelRunningReviews(taskId, reason, atArg) {
    const at = atArg === undefined ? this._now() : atArg
    const records = Object.values(this._reviewRecords()).filter((record) => record.taskId === taskId && record.status === 'running')
    if (records.length === 0) return 0
    const message = typeof reason === 'string' && reason.length > 0 ? reason.slice(0, BOUNDS.reviewErrorMax) : 'review cancelled'
    return this._mutate(() => {
      let count = 0
      for (const record of Object.values(this._reviewRecords())) {
        if (record.taskId !== taskId || record.status !== 'running') continue
        record.status = 'cancelled'
        record.verdict = null
        record.error = message
        record.endedAt = at
        count += 1
      }
      return count
    })
  }

  cancelAllRunningReviews(reason, atArg) {
    const at = atArg === undefined ? this._now() : atArg
    const records = Object.values(this._reviewRecords()).filter((record) => record.status === 'running')
    if (records.length === 0) return 0
    const message = typeof reason === 'string' && reason.length > 0 ? reason.slice(0, BOUNDS.reviewErrorMax) : 'review cancelled'
    return this._mutate(() => {
      let count = 0
      for (const record of Object.values(this._reviewRecords())) {
        if (record.status !== 'running') continue
        record.status = 'cancelled'
        record.verdict = null
        record.error = message
        record.endedAt = at
        count += 1
      }
      return count
    })
  }

  getAgents() {
    return Array.isArray(this._state.agents) ? clone(this._state.agents) : null
  }

  setAgents(agents) {
    if (!Array.isArray(agents)) fail('invalid_input', 'agents must be an array')
    return this._mutate(() => {
      this._state.agents = clone(agents)
      return clone(this._state.agents)
    })
  }

  getEnvironments() {
    return Array.isArray(this._state.environments) ? clone(this._state.environments) : null
  }

  setEnvironments(environments) {
    if (!Array.isArray(environments)) fail('invalid_input', 'environments must be an array')
    return this._mutate(() => {
      this._state.environments = clone(environments)
      return clone(this._state.environments)
    })
  }

  getTaskAgents(taskId) {
    if (!isNonEmptyString(taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    const map = isPlainObject(this._state.taskAgents) ? this._state.taskAgents : {}
    return Object.hasOwn(map, taskId) ? clone(map[taskId]) : null
  }

  listTaskAgents() {
    return isPlainObject(this._state.taskAgents) ? clone(this._state.taskAgents) : {}
  }

  setTaskAgents(taskId, patch) {
    if (!isNonEmptyString(taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    if (!isPlainObject(patch)) fail('invalid_input', 'agent selection must be a plain object')
    rejectUnknownKeys(patch, ['executeAgentId', 'reviewAgentIds'], 'selection')
    if (!Object.hasOwn(patch, 'executeAgentId') && !Object.hasOwn(patch, 'reviewAgentIds')) fail('invalid_input', 'selection requires executeAgentId or reviewAgentIds')
    const task = this._requireTask(taskId)
    if (task.status === 'done' || task.status === 'cancelled') fail('invalid_state', 'cannot change agent selection for a task in status ' + task.status)
    let execute
    if (Object.hasOwn(patch, 'executeAgentId')) {
      if (patch.executeAgentId === null) execute = null
      else if (typeof patch.executeAgentId === 'string' && patch.executeAgentId.trim().length > 0) execute = patch.executeAgentId.trim()
      else fail('invalid_input', 'executeAgentId must be a non-empty string or null')
    }
    let review
    if (Object.hasOwn(patch, 'reviewAgentIds')) {
      if (patch.reviewAgentIds === null) review = null
      else {
        if (!Array.isArray(patch.reviewAgentIds)) fail('invalid_input', 'reviewAgentIds must be an array of agent ids or null')
        const ids = []
        const seen = new Set()
        for (let index = 0; index < patch.reviewAgentIds.length; index += 1) {
          const entry = patch.reviewAgentIds[index]
          if (!isNonEmptyString(entry)) fail('invalid_input', 'reviewAgentIds[' + index + '] must be a non-empty string')
          const id = entry.trim()
          if (seen.has(id)) fail('invalid_input', 'reviewAgentIds contains duplicate id: ' + id)
          seen.add(id)
          ids.push(id)
        }
        review = ids
      }
    }
    return this._mutate(() => {
      if (!isPlainObject(this._state.taskAgents)) this._state.taskAgents = {}
      const current = isPlainObject(this._state.taskAgents[taskId]) ? { ...this._state.taskAgents[taskId] } : {}
      if (execute === null) delete current.executeAgentId
      else if (execute !== undefined) current.executeAgentId = execute
      if (review === null) delete current.reviewAgentIds
      else if (review !== undefined) current.reviewAgentIds = review
      if (Object.keys(current).length === 0) delete this._state.taskAgents[taskId]
      else this._state.taskAgents[taskId] = current
      return clone(current)
    })
  }

  _executionRecords() {
    return isPlainObject(this._state.executions) ? this._state.executions : {}
  }

  addExecution(input) {
    const at = this._now()
    if (!isPlainObject(input)) fail('invalid_input', 'execution input must be a plain object')
    if (!isNonEmptyString(input.taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    if (!isNonEmptyString(input.runId)) fail('invalid_input', 'runId must be a non-empty string')
    if (!isNonEmptyString(input.agentId)) fail('invalid_input', 'agentId must be a non-empty string')
    if (!this._state.tasks[input.taskId]) fail('task_not_found', 'task not found: ' + input.taskId)
    if (!this._state.runs[input.runId]) fail('invalid_input', 'run not found: ' + input.runId)
    return this._mutate(() => {
      if (!isPlainObject(this._state.executions)) this._state.executions = {}
      let id
      while (true) {
        id = 'exec_' + randomBytes(12).toString('hex')
        if (!Object.hasOwn(this._state.executions, id)) break
      }
      const agentId = input.agentId.trim()
      const record = {
        id,
        taskId: input.taskId,
        runId: input.runId,
        agentId,
        agentName: typeof input.agentName === 'string' && input.agentName.trim().length > 0 ? input.agentName.trim() : agentId,
        kind: input.kind === 'remote' ? 'remote' : 'local',
        status: 'running',
        summary: '',
        evidence: [],
        artifacts: [],
        output: '',
        exitCode: null,
        error: null,
        reason: null,
        startedAt: at,
        endedAt: null,
      }
      this._state.executions[id] = record
      return clone(record)
    })
  }

  updateExecution(executionId, patch) {
    const at = this._now()
    if (!isNonEmptyString(executionId)) fail('invalid_input', 'executionId must be a non-empty string')
    if (!isPlainObject(patch)) fail('invalid_input', 'patch must be a plain object')
    const existing = this._executionRecords()[executionId]
    if (!existing) fail('invalid_input', 'execution not found: ' + executionId)
    if (existing.status !== 'running') fail('invalid_state', 'execution is already ' + existing.status)
    return this._mutate(() => {
      const record = this._state.executions[executionId]
      const status = typeof patch.status === 'string' && EXECUTION_STATUSES.includes(patch.status) ? patch.status : null
      if (status) record.status = status
      if (typeof patch.summary === 'string') record.summary = patch.summary.slice(0, BOUNDS.executionSummaryMax)
      if (Array.isArray(patch.evidence)) record.evidence = clone(patch.evidence.filter((entry) => typeof entry === 'string'))
      if (Array.isArray(patch.artifacts)) record.artifacts = clone(patch.artifacts.filter((entry) => isPlainObject(entry) && typeof entry.path === 'string'))
      if (typeof patch.output === 'string') record.output = patch.output.slice(0, BOUNDS.executionOutputMax)
      if (patch.exitCode === null || (typeof patch.exitCode === 'number' && Number.isInteger(patch.exitCode))) record.exitCode = patch.exitCode
      if (patch.error === null || typeof patch.error === 'string') record.error = patch.error === null ? null : patch.error.slice(0, BOUNDS.executionErrorMax)
      if (patch.reason === null || typeof patch.reason === 'string') record.reason = patch.reason === null ? null : patch.reason.slice(0, BOUNDS.executionErrorMax)
      if (typeof patch.endedAt === 'number' && Number.isFinite(patch.endedAt)) record.endedAt = patch.endedAt
      else if (status && status !== 'running') record.endedAt = at
      return clone(record)
    })
  }

  getExecution(executionId) {
    if (!isNonEmptyString(executionId)) fail('invalid_input', 'executionId must be a non-empty string')
    const record = this._executionRecords()[executionId]
    return record ? clone(record) : null
  }

  listExecutions() {
    return Object.values(this._executionRecords())
      .map((record) => clone(record))
      .sort((a, b) => (a.startedAt - b.startedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  }

  getExecutions(taskId) {
    if (!isNonEmptyString(taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    return this.listExecutions().filter((record) => record.taskId === taskId)
  }

  _requireActiveRun(task, opts) {
    const runId = opts.runId
    const leaseToken = opts.leaseToken
    if (!isNonEmptyString(runId)) fail('invalid_lease', 'missing or invalid runId')
    if (!isNonEmptyString(leaseToken)) fail('invalid_lease', 'missing or invalid leaseToken')
    if (task.activeRunId === null || task.status !== 'in_progress') fail('invalid_lease', 'task has no active run')
    const run = this._state.runs[task.activeRunId]
    if (!run || run.taskId !== task.id || run.status !== 'running' || run.id !== runId || !safeEqual(run.leaseToken, leaseToken)) {
      fail('invalid_lease', 'stale or mismatched lease')
    }
    return run
  }

  createTask(input, options) {
    const at = this._now()
    this._expireDue(at)
    const opts = this._options(options)
    const actor = normalizeActor(opts.actor)
    if (!isPlainObject(input)) fail('invalid_input', 'task input must be a plain object')
    rejectUnknownKeys(input, ['id', 'title', 'description', 'priority', 'blockedBy', 'assignee', 'workspace'], 'input')
    return this._mutate(() => {
      let id
      if (input.id !== undefined) {
        if (typeof input.id !== 'string' || !TASK_ID_PATTERN.test(input.id)) fail('invalid_input', 'id must match ' + TASK_ID_PATTERN.source)
        if (Object.hasOwn(this._state.tasks, input.id)) fail('invalid_input', 'task id already exists: ' + input.id)
        id = input.id
      } else {
        id = this._newTaskId()
      }
      const title = requireTrimmedString(input.title, 'title', BOUNDS.titleMax)
      const description = normalizeDescription(input.description)
      const priority = normalizePriority(input.priority)
      const assignee = normalizeAssignee(input.assignee)
      const workspace = normalizeWorkspace(input.workspace)
      const blockedBy = normalizeBlockedBy(input.blockedBy, this._state, id)
      const task = {
        id,
        title,
        description,
        status: 'open',
        priority,
        blockedBy,
        assignee,
        workspace,
        createdBy: clone(actor),
        createdAt: at,
        updatedAt: at,
        revision: 1,
        activeRunId: null,
        sessionId: null,
        attempts: 0,
        result: null,
        lastError: null,
      }
      this._state.tasks[id] = task
      this._appendEvent('task.created', id, actor, at)
      return this._taskView(task)
    })
  }

  getTask(taskId) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    return this._taskView(task)
  }

  listTasks(filter) {
    const at = this._now()
    this._expireDue(at)
    const opts = filter === undefined || filter === null ? {} : filter
    if (!isPlainObject(opts)) fail('invalid_input', 'filter must be a plain object')
    rejectUnknownKeys(opts, ['status', 'assigneeId'], 'filter')
    if (opts.status !== undefined && !TASK_STATUSES.includes(opts.status)) fail('invalid_input', 'status must be one of ' + TASK_STATUSES.join(', '))
    if (opts.assigneeId !== undefined && !isNonEmptyString(opts.assigneeId)) fail('invalid_input', 'assigneeId must be a non-empty string')
    let tasks = Object.values(this._state.tasks)
    if (opts.status !== undefined) tasks = tasks.filter((task) => task.status === opts.status)
    if (opts.assigneeId !== undefined) tasks = tasks.filter((task) => task.assignee.kind !== 'unassigned' && task.assignee.id === opts.assigneeId)
    tasks.sort((a, b) => (b.createdAt - a.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    return tasks.map((task) => clone(task))
  }

  assignTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const actor = requireHumanOrSystem(opts)
    if (task.status !== 'open' && task.status !== 'blocked') fail('invalid_state', 'cannot assign a task in status ' + task.status)
    const assignee = normalizeAssignee(opts.assignee, { required: true })
    const expected = normalizeExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    return this._mutate(() => {
      task.assignee = assignee
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('task.assigned', task.id, actor, at, { data: { assignee: clone(assignee) } })
      return this._taskView(task)
    })
  }

  updateTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const actor = requireKind(opts, 'human')
    rejectUnknownKeys(opts, ['actor', 'title', 'description', 'priority', 'blockedBy', 'workspace', 'expectedRevision'], 'options')
    const input = {}
    for (const key of ['title', 'description', 'priority', 'blockedBy', 'workspace']) {
      if (opts[key] !== undefined) input[key] = opts[key]
    }
    if (Object.keys(input).length === 0) fail('invalid_input', 'at least one of title, description, priority, blockedBy, or workspace is required')
    const changes = {}
    if (Object.hasOwn(input, 'title')) changes.title = requireTrimmedString(input.title, 'title', BOUNDS.titleMax)
    if (Object.hasOwn(input, 'description')) changes.description = normalizeDescription(input.description)
    if (Object.hasOwn(input, 'priority')) changes.priority = normalizePriority(input.priority)
    if (Object.hasOwn(input, 'workspace')) changes.workspace = normalizeWorkspace(input.workspace)
    if (Object.hasOwn(input, 'blockedBy')) changes.blockedBy = normalizeBlockedBy(input.blockedBy, this._state, task.id)
    if (task.status === 'done' || task.status === 'cancelled') fail('invalid_state', 'cannot update a task in status ' + task.status)
    const expected = normalizeExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    return this._mutate(() => {
      for (const [key, value] of Object.entries(changes)) task[key] = clone(value)
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('task.updated', task.id, actor, at, { data: { changes: clone(changes) } })
      return this._taskView(task)
    })
  }

  claimTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const actor = requireKind(opts, 'agent')
    const leaseMs = normalizeLeaseMs(opts.leaseMs, this.defaultLeaseMs)
    const expected = normalizeExpectedRevision(opts.expectedRevision)
    if (task.status !== 'open') fail('not_claimable', 'task is ' + task.status + ', not open')
    for (const blockerId of task.blockedBy) {
      const blocker = this._state.tasks[blockerId]
      if (!blocker || (blocker.status !== 'done' && blocker.status !== 'cancelled')) fail('task_not_ready', 'blocker ' + blockerId + ' is not done or cancelled')
    }
    if (task.activeRunId !== null) fail('not_claimable', 'task already has an active run')
    if (!assigneeAllowsClaim(task.assignee, actor)) fail('not_claimable', task.assignee.kind === 'human' ? 'task is assigned to a human' : 'task is assigned to a different agent')
    checkRevision(task, expected)
    return this._mutate(() => {
      const runId = this._newRunId()
      const leaseToken = randomBytes(32).toString('hex')
      const run = {
        id: runId,
        taskId: task.id,
        status: 'running',
        actor: clone(actor),
        sessionId: actor.id,
        leaseExpiresAt: at + leaseMs,
        heartbeatAt: at,
        startedAt: at,
        leaseToken,
        leaseMs,
      }
      this._state.runs[runId] = run
      task.status = 'in_progress'
      task.activeRunId = runId
      task.sessionId = actor.id
      task.attempts += 1
      task.result = null
      task.lastError = null
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('task.claimed', task.id, actor, at, { runId, data: { runId } })
      return this._taskView(task, { leaseToken })
    })
  }

  heartbeatTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    return this._mutate(() => {
      const run = this._requireActiveRun(task, opts)
      const leaseMs = opts.leaseMs === undefined ? run.leaseMs : normalizeLeaseMs(opts.leaseMs, run.leaseMs)
      run.leaseExpiresAt = at + leaseMs
      run.heartbeatAt = at
      run.leaseMs = leaseMs
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('run.heartbeat', task.id, run.actor, at, { runId: run.id, data: { runId: run.id, leaseExpiresAt: run.leaseExpiresAt } })
      return this._taskView(task)
    })
  }

  completeTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const view = this._mutate(() => {
      const run = this._requireActiveRun(task, opts)
      const summary = requireTrimmedString(opts.summary, 'summary', BOUNDS.summaryMax)
      const evidence = normalizeEvidence(opts.evidence)
      const artifacts = normalizeArtifacts(opts.artifacts)
      run.status = 'completed'
      run.endedAt = at
      run.summary = summary
      run.evidence = clone(evidence)
      run.artifacts = clone(artifacts)
      task.status = 'review'
      task.activeRunId = null
      task.result = { summary, evidence: clone(evidence), artifacts: clone(artifacts), completedAt: at }
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('run.completed', task.id, run.actor, at, { runId: run.id, data: { runId: run.id, summary } })
      return this._taskView(task)
    })
    this._notifyReview('onReviewEntered', { taskId, resultCompletedAt: view.task.result.completedAt })
    return view
  }

  blockTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    return this._mutate(() => {
      const run = this._requireActiveRun(task, opts)
      const reason = requireTrimmedString(opts.reason, 'reason', BOUNDS.reasonMax)
      const question = normalizeQuestion(opts.question)
      run.status = 'blocked'
      run.endedAt = at
      run.reason = reason
      if (question !== undefined) run.question = clone(question)
      task.status = 'blocked'
      task.activeRunId = null
      task.lastError = reason
      task.revision += 1
      task.updatedAt = at
      const data = { runId: run.id, reason }
      if (question !== undefined) data.question = clone(question)
      this._appendEvent('run.blocked', task.id, run.actor, at, { runId: run.id, data })
      return this._taskView(task)
    })
  }

  failTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    return this._mutate(() => {
      const run = this._requireActiveRun(task, opts)
      const error = requireTrimmedString(opts.error, 'error', BOUNDS.errorMax)
      run.status = 'failed'
      run.endedAt = at
      run.error = error
      task.status = 'open'
      task.activeRunId = null
      task.lastError = error
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('run.failed', task.id, run.actor, at, { runId: run.id, data: { runId: run.id, error } })
      return this._taskView(task)
    })
  }

  interruptRun(taskId, runId, error) {
    if (!isNonEmptyString(taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    if (!isNonEmptyString(runId)) fail('invalid_input', 'runId must be a non-empty string')
    const task = this._state.tasks[taskId]
    if (!task || task.activeRunId !== runId) return false
    const run = this._state.runs[runId]
    if (!run || run.status !== 'running') return false
    const message = typeof error === 'string' && error.trim().length > 0 ? error.trim().slice(0, BOUNDS.errorMax) : 'run interrupted'
    try {
      this.failTask(taskId, { runId, leaseToken: run.leaseToken, error: message })
      return true
    } catch (failure) {
      if (failure && failure.code === 'invalid_lease') return false
      throw failure
    }
  }

  acceptTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const actor = requireKind(opts, 'human')
    if (task.status !== 'review') fail('task_not_in_review', 'task is ' + task.status + ', not review')
    const expected = normalizeExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    if (!task.result) fail('invalid_state', 'task is in review without a result')
    const view = this._mutate(() => {
      task.status = 'done'
      task.result = { ...clone(task.result), acceptedAt: at, acceptedBy: clone(actor) }
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('task.accepted', task.id, actor, at)
      return this._taskView(task)
    })
    this._notifyReview('onReviewLeft', { taskId })
    return view
  }

  rejectTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const actor = requireHumanOrSystem(opts)
    if (task.status !== 'review') fail('task_not_in_review', 'task is ' + task.status + ', not review')
    const reason = normalizeReasonOption(opts.reason, DEFAULT_REJECT_REASON, 'reason')
    const expected = normalizeExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    if (!task.result) fail('invalid_state', 'task is in review without a result')
    const view = this._mutate(() => {
      task.status = 'open'
      task.result = { ...clone(task.result), rejectionReason: reason }
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('task.rejected', task.id, actor, at, { data: { reason } })
      return this._taskView(task)
    })
    this._notifyReview('onReviewLeft', { taskId })
    return view
  }

  unblockTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const actor = requireKind(opts, 'human')
    if (task.status !== 'blocked') fail('task_not_blocked', 'task is ' + task.status + ', not blocked')
    const expected = normalizeExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    return this._mutate(() => {
      task.status = 'open'
      task.lastError = null
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('task.unblocked', task.id, actor, at)
      return this._taskView(task)
    })
  }

  cancelTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const actor = requireKind(opts, 'human')
    if (task.status === 'done' || task.status === 'cancelled') fail('invalid_state', 'cannot cancel a task in status ' + task.status)
    const reason = normalizeReasonOption(opts.reason, DEFAULT_CANCEL_REASON, 'reason')
    const expected = normalizeExpectedRevision(opts.expectedRevision)
    checkRevision(task, expected)
    const wasInReview = task.status === 'review'
    let cancelledRunId
    const view = this._mutate(() => {
      if (task.activeRunId !== null) {
        const run = this._state.runs[task.activeRunId]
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
      this._appendEvent('task.cancelled', task.id, actor, at, { runId: cancelledRunId, data })
      return this._taskView(task)
    })
    if (wasInReview) this._notifyReview('onReviewLeft', { taskId })
    if (cancelledRunId !== undefined) this._notifyRunStopped({ taskId, runId: cancelledRunId, reason, cause: 'cancelled' })
    return view
  }

  commentTask(taskId, options) {
    const at = this._now()
    this._expireDue(at)
    const task = this._requireTask(taskId)
    const opts = this._options(options)
    const actor = normalizeActor(opts.actor)
    const body = requireTrimmedString(opts.body, 'body', BOUNDS.bodyMax)
    return this._mutate(() => {
      task.revision += 1
      task.updatedAt = at
      this._appendEvent('task.commented', task.id, actor, at, { data: { body } })
      return this._taskView(task)
    })
  }

  sweep(atArg) {
    let at
    if (atArg === undefined) {
      at = this._now()
    } else {
      if (typeof atArg !== 'number' || !Number.isInteger(atArg) || atArg < 0) fail('invalid_input', 'at must be a non-negative integer timestamp')
      at = atArg
    }
    return { expiredTaskIds: this._expireDue(at) }
  }

  stats() {
    const at = this._now()
    this._expireDue(at)
    const counts = {}
    for (const status of TASK_STATUSES) counts[status] = 0
    for (const task of Object.values(this._state.tasks)) {
      if (Object.hasOwn(counts, task.status)) counts[task.status] += 1
    }
    return counts
  }
}

export const __internals = {
  publicRun,
  assigneeAllowsClaim,
  normalizeActor,
  normalizeAssignee,
  normalizeEvidence,
  normalizeArtifacts,
  normalizeQuestion,
  reachesTask,
  safeEqual,
}
