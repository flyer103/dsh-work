import {
  ACTOR_KINDS,
  ASSIGNEE_KINDS,
  BOUNDS,
  EVENT_TYPES,
  EXPLICIT_TASK_ID_PATTERN,
  PRIORITIES,
  RUN_EVENT_TYPES,
  RUN_STATUSES,
  TASK_STATUSES,
} from './constants.js'

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function add(errors, path, message) {
  errors.push({ path, message })
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.length > 0
}

function isTrimmedNonEmptyString(value, maxLength) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed !== value) return false
  return maxLength === undefined || trimmed.length <= maxLength
}

function isTime(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function hasOnlyKeys(object, allowed, errors, path) {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) add(errors, path ? `${path}.${key}` : key, 'unknown property')
  }
}

function scanSensitiveKeys(value, path, errors, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') return
  if (seen.has(value)) return
  seen.add(value)
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanSensitiveKeys(item, `${path}[${index}]`, errors, seen))
    return
  }
  if (!isPlainObject(value)) return
  for (const [key, nested] of Object.entries(value)) {
    const childPath = path ? `${path}.${key}` : key
    if (key === 'leaseToken' || key === 'leaseMs') {
      add(errors, childPath, `${key} must never appear in public views or events`)
      continue
    }
    scanSensitiveKeys(nested, childPath, errors, seen)
  }
}

export function validateActor(actor, path = 'actor') {
  const errors = []
  if (!isPlainObject(actor)) {
    add(errors, path, 'must be a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(actor, ['kind', 'id', 'name'], errors, path)
  if (!ACTOR_KINDS.includes(actor.kind)) {
    add(errors, `${path}.kind`, `must be one of ${ACTOR_KINDS.join(', ')}`)
  }
  if (actor.id !== undefined && !isNonEmptyString(actor.id)) {
    add(errors, `${path}.id`, 'must be a non-empty string')
  }
  if (actor.name !== undefined && !isNonEmptyString(actor.name)) {
    add(errors, `${path}.name`, 'must be a non-empty string')
  }
  if (actor.kind === 'agent' && !isNonEmptyString(actor.id)) {
    add(errors, `${path}.id`, 'agent actors must carry a non-empty id')
  }
  return { ok: errors.length === 0, errors }
}

export function validateAssignee(assignee, path = 'assignee') {
  const errors = []
  if (!isPlainObject(assignee)) {
    add(errors, path, 'must be a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(assignee, ['kind', 'id', 'name'], errors, path)
  if (!ASSIGNEE_KINDS.includes(assignee.kind)) {
    add(errors, `${path}.kind`, `must be one of ${ASSIGNEE_KINDS.join(', ')}`)
    return { ok: false, errors }
  }
  if (assignee.kind === 'unassigned') {
    if (assignee.id !== undefined) add(errors, `${path}.id`, 'unassigned assignee must not carry an id')
    if (assignee.name !== undefined) add(errors, `${path}.name`, 'unassigned assignee must not carry a name')
    return { ok: errors.length === 0, errors }
  }
  if (assignee.id !== undefined && !isNonEmptyString(assignee.id)) {
    add(errors, `${path}.id`, 'must be a non-empty string')
  }
  if (assignee.name !== undefined && !isNonEmptyString(assignee.name)) {
    add(errors, `${path}.name`, 'must be a non-empty string')
  }
  if (assignee.id === undefined && assignee.name === undefined) {
    add(errors, path, 'a non-unassigned assignee requires at least one of id or name')
  }
  return { ok: errors.length === 0, errors }
}

export function validateWorkspace(workspace, path = 'workspace') {
  const errors = []
  if (workspace === null) return { ok: true, errors }
  if (!isPlainObject(workspace)) {
    add(errors, path, 'must be null or a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(workspace, ['workspaceId', 'cwd'], errors, path)
  if (workspace.workspaceId !== undefined && typeof workspace.workspaceId !== 'string') {
    add(errors, `${path}.workspaceId`, 'must be a string')
  }
  if (workspace.cwd !== undefined && typeof workspace.cwd !== 'string') {
    add(errors, `${path}.cwd`, 'must be a string')
  }
  return { ok: errors.length === 0, errors }
}

function validateArtifact(artifact, path, errors) {
  if (!isPlainObject(artifact)) {
    add(errors, path, 'must be a plain object')
    return
  }
  hasOnlyKeys(artifact, ['path', 'label'], errors, path)
  if (!isTrimmedNonEmptyString(artifact.path)) {
    add(errors, `${path}.path`, 'must be a non-empty trimmed string')
  }
  if (artifact.label !== undefined && typeof artifact.label !== 'string') {
    add(errors, `${path}.label`, 'must be a string')
  }
}

function validateArtifacts(artifacts, path, errors) {
  if (!Array.isArray(artifacts)) {
    add(errors, path, 'must be an array')
    return
  }
  if (artifacts.length > BOUNDS.maxArtifacts) {
    add(errors, path, `must contain at most ${BOUNDS.maxArtifacts} entries`)
  }
  artifacts.forEach((artifact, index) => validateArtifact(artifact, `${path}[${index}]`, errors))
}

function validateEvidence(evidence, path, errors) {
  if (!Array.isArray(evidence)) {
    add(errors, path, 'must be an array of strings')
    return
  }
  evidence.forEach((entry, index) => {
    if (!isTrimmedNonEmptyString(entry, BOUNDS.evidenceEntryMax)) {
      add(errors, `${path}[${index}]`, `must be a non-empty trimmed string of at most ${BOUNDS.evidenceEntryMax} characters`)
    }
  })
}

export function validateResult(result, path = 'result') {
  const errors = []
  if (result === null) return { ok: true, errors }
  if (!isPlainObject(result)) {
    add(errors, path, 'must be null or a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(result, ['summary', 'evidence', 'artifacts', 'completedAt', 'acceptedAt', 'acceptedBy', 'rejectionReason'], errors, path)
  for (const key of ['summary', 'evidence', 'artifacts', 'completedAt']) {
    if (!(key in result)) add(errors, `${path}.${key}`, 'is required')
  }
  if ('summary' in result && !isTrimmedNonEmptyString(result.summary, BOUNDS.summaryMax)) {
    add(errors, `${path}.summary`, `must be a non-empty trimmed string of at most ${BOUNDS.summaryMax} characters`)
  }
  if ('evidence' in result) validateEvidence(result.evidence, `${path}.evidence`, errors)
  if ('artifacts' in result) validateArtifacts(result.artifacts, `${path}.artifacts`, errors)
  if ('completedAt' in result && !isTime(result.completedAt)) {
    add(errors, `${path}.completedAt`, 'must be a non-negative integer timestamp')
  }
  if (result.acceptedAt !== undefined && !isTime(result.acceptedAt)) {
    add(errors, `${path}.acceptedAt`, 'must be a non-negative integer timestamp')
  }
  if (result.acceptedBy !== undefined) {
    const actorResult = validateActor(result.acceptedBy, `${path}.acceptedBy`)
    errors.push(...actorResult.errors)
  }
  if (result.rejectionReason !== undefined && !isTrimmedNonEmptyString(result.rejectionReason, BOUNDS.reasonMax)) {
    add(errors, `${path}.rejectionReason`, `must be a non-empty trimmed string of at most ${BOUNDS.reasonMax} characters`)
  }
  return { ok: errors.length === 0, errors }
}

const TASK_KEYS = [
  'id', 'title', 'description', 'status', 'priority', 'blockedBy', 'assignee', 'workspace',
  'createdBy', 'createdAt', 'updatedAt', 'revision', 'activeRunId', 'sessionId', 'attempts',
  'result', 'lastError',
]

export function validateTask(task, path = 'task') {
  const errors = []
  if (!isPlainObject(task)) {
    add(errors, path, 'must be a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(task, TASK_KEYS, errors, path)
  for (const key of TASK_KEYS) {
    if (!(key in task)) add(errors, `${path}.${key}`, 'is required')
  }
  if ('id' in task && !isNonEmptyString(task.id)) add(errors, `${path}.id`, 'must be a non-empty string')
  if ('title' in task && !isTrimmedNonEmptyString(task.title, BOUNDS.titleMax)) {
    add(errors, `${path}.title`, `must be a trimmed non-empty string of at most ${BOUNDS.titleMax} characters`)
  }
  if ('description' in task && (typeof task.description !== 'string' || task.description.length > BOUNDS.descriptionMax)) {
    add(errors, `${path}.description`, `must be a string of at most ${BOUNDS.descriptionMax} characters`)
  }
  if ('status' in task && !TASK_STATUSES.includes(task.status)) {
    add(errors, `${path}.status`, `must be one of ${TASK_STATUSES.join(', ')}`)
  }
  if ('priority' in task && !PRIORITIES.includes(task.priority)) {
    add(errors, `${path}.priority`, `must be one of ${PRIORITIES.join(', ')}`)
  }
  if ('blockedBy' in task) {
    if (!Array.isArray(task.blockedBy)) {
      add(errors, `${path}.blockedBy`, 'must be an array of task ids')
    } else {
      const seen = new Set()
      task.blockedBy.forEach((id, index) => {
        if (!isNonEmptyString(id)) {
          add(errors, `${path}.blockedBy[${index}]`, 'must be a non-empty string')
        } else if (seen.has(id)) {
          add(errors, `${path}.blockedBy[${index}]`, 'duplicate blocker id')
        }
        if (isNonEmptyString(id)) seen.add(id)
      })
    }
  }
  if ('assignee' in task) {
    const assigneeResult = validateAssignee(task.assignee, `${path}.assignee`)
    errors.push(...assigneeResult.errors)
  }
  if ('workspace' in task) {
    const workspaceResult = validateWorkspace(task.workspace, `${path}.workspace`)
    errors.push(...workspaceResult.errors)
  }
  if ('createdBy' in task) {
    const actorResult = validateActor(task.createdBy, `${path}.createdBy`)
    errors.push(...actorResult.errors)
  }
  if ('createdAt' in task && !isTime(task.createdAt)) add(errors, `${path}.createdAt`, 'must be a non-negative integer timestamp')
  if ('updatedAt' in task && !isTime(task.updatedAt)) add(errors, `${path}.updatedAt`, 'must be a non-negative integer timestamp')
  if ('revision' in task && !(typeof task.revision === 'number' && Number.isInteger(task.revision) && task.revision >= 1)) {
    add(errors, `${path}.revision`, 'must be an integer >= 1')
  }
  if ('activeRunId' in task && task.activeRunId !== null && !isNonEmptyString(task.activeRunId)) {
    add(errors, `${path}.activeRunId`, 'must be null or a non-empty string')
  }
  if ('sessionId' in task && task.sessionId !== null && !isNonEmptyString(task.sessionId)) {
    add(errors, `${path}.sessionId`, 'must be null or a non-empty string')
  }
  if ('attempts' in task && !(typeof task.attempts === 'number' && Number.isInteger(task.attempts) && task.attempts >= 0)) {
    add(errors, `${path}.attempts`, 'must be an integer >= 0')
  }
  if ('result' in task) {
    const resultResult = validateResult(task.result, `${path}.result`)
    errors.push(...resultResult.errors)
  }
  if ('lastError' in task && task.lastError !== null && !isTrimmedNonEmptyString(task.lastError, BOUNDS.errorMax)) {
    add(errors, `${path}.lastError`, `must be null or a non-empty trimmed string of at most ${BOUNDS.errorMax} characters`)
  }
  return { ok: errors.length === 0, errors }
}

export function validateQuestion(question, path = 'question') {
  const errors = []
  if (!isPlainObject(question)) {
    add(errors, path, 'must be a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(question, ['text', 'options', 'recommended'], errors, path)
  if (!('text' in question)) {
    add(errors, `${path}.text`, 'is required')
  } else if (!isTrimmedNonEmptyString(question.text, BOUNDS.questionTextMax)) {
    add(errors, `${path}.text`, `must be a non-empty trimmed string of at most ${BOUNDS.questionTextMax} characters`)
  }
  if (!('options' in question)) {
    add(errors, `${path}.options`, 'is required')
  } else if (!Array.isArray(question.options)) {
    add(errors, `${path}.options`, 'must be an array')
  } else if (question.options.length < 1 || question.options.length > BOUNDS.questionOptionMax) {
    add(errors, `${path}.options`, `must contain 1..${BOUNDS.questionOptionMax} entries`)
  } else {
    const labels = new Set()
    question.options.forEach((option, index) => {
      const optionPath = `${path}.options[${index}]`
      if (!isPlainObject(option)) {
        add(errors, optionPath, 'must be a plain object')
        return
      }
      hasOnlyKeys(option, ['label', 'tradeoff'], errors, optionPath)
      if (!isTrimmedNonEmptyString(option.label, BOUNDS.questionLabelMax)) {
        add(errors, `${optionPath}.label`, `must be a non-empty trimmed string of at most ${BOUNDS.questionLabelMax} characters`)
      } else if (labels.has(option.label)) {
        add(errors, `${optionPath}.label`, 'must be unique')
      } else {
        labels.add(option.label)
      }
      if (!isTrimmedNonEmptyString(option.tradeoff, BOUNDS.questionTradeoffMax)) {
        add(errors, `${optionPath}.tradeoff`, `must be a non-empty trimmed string of at most ${BOUNDS.questionTradeoffMax} characters`)
      }
    })
    if (question.recommended !== undefined) {
      if (!isTrimmedNonEmptyString(question.recommended, BOUNDS.questionLabelMax)) {
        add(errors, `${path}.recommended`, `must be a non-empty trimmed string of at most ${BOUNDS.questionLabelMax} characters`)
      } else if (!labels.has(question.recommended)) {
        add(errors, `${path}.recommended`, 'must match one option label')
      }
    }
  }
  return { ok: errors.length === 0, errors }
}

const RUN_KEYS = [
  'id', 'taskId', 'status', 'actor', 'sessionId', 'leaseExpiresAt', 'heartbeatAt', 'startedAt',
  'endedAt', 'summary', 'evidence', 'artifacts', 'error', 'reason', 'question',
]

const RUN_REQUIRED = ['id', 'taskId', 'status', 'actor', 'sessionId', 'leaseExpiresAt', 'heartbeatAt', 'startedAt']

export function validateRun(run, path = 'run') {
  const errors = []
  if (!isPlainObject(run)) {
    add(errors, path, 'must be a plain object')
    return { ok: false, errors }
  }
  for (const secret of ['leaseToken', 'leaseMs']) {
    if (secret in run) add(errors, `${path}.${secret}`, `${secret} must never appear in a public run view`)
  }
  for (const key of Object.keys(run)) {
    if (!RUN_KEYS.includes(key) && key !== 'leaseToken' && key !== 'leaseMs') {
      add(errors, `${path}.${key}`, 'unknown property')
    }
  }
  for (const key of RUN_REQUIRED) {
    if (!(key in run)) add(errors, `${path}.${key}`, 'is required')
  }
  if ('id' in run && !isNonEmptyString(run.id)) add(errors, `${path}.id`, 'must be a non-empty string')
  if ('taskId' in run && !isNonEmptyString(run.taskId)) add(errors, `${path}.taskId`, 'must be a non-empty string')
  if ('status' in run && !RUN_STATUSES.includes(run.status)) {
    add(errors, `${path}.status`, `must be one of ${RUN_STATUSES.join(', ')}`)
  }
  if ('actor' in run) {
    const actorResult = validateActor(run.actor, `${path}.actor`)
    errors.push(...actorResult.errors)
    if (actorResult.ok && run.actor.kind !== 'agent') {
      add(errors, `${path}.actor.kind`, 'a run actor must be an agent')
    }
  }
  if ('sessionId' in run && !isNonEmptyString(run.sessionId)) add(errors, `${path}.sessionId`, 'must be a non-empty string')
  for (const key of ['leaseExpiresAt', 'heartbeatAt', 'startedAt']) {
    if (key in run && !isTime(run[key])) add(errors, `${path}.${key}`, 'must be a non-negative integer timestamp')
  }
  if (run.endedAt !== undefined && !isTime(run.endedAt)) {
    add(errors, `${path}.endedAt`, 'must be a non-negative integer timestamp')
  }
  if (run.summary !== undefined && !isTrimmedNonEmptyString(run.summary, BOUNDS.summaryMax)) {
    add(errors, `${path}.summary`, `must be a non-empty trimmed string of at most ${BOUNDS.summaryMax} characters`)
  }
  if (run.evidence !== undefined) validateEvidence(run.evidence, `${path}.evidence`, errors)
  if (run.artifacts !== undefined) validateArtifacts(run.artifacts, `${path}.artifacts`, errors)
  if (run.error !== undefined && !isTrimmedNonEmptyString(run.error, BOUNDS.errorMax)) {
    add(errors, `${path}.error`, `must be a non-empty trimmed string of at most ${BOUNDS.errorMax} characters`)
  }
  if (run.reason !== undefined && !isTrimmedNonEmptyString(run.reason, BOUNDS.reasonMax)) {
    add(errors, `${path}.reason`, `must be a non-empty trimmed string of at most ${BOUNDS.reasonMax} characters`)
  }
  if (run.question !== undefined) {
    const questionResult = validateQuestion(run.question, `${path}.question`)
    errors.push(...questionResult.errors)
  }
  return { ok: errors.length === 0, errors }
}

const EVENT_KEYS = ['id', 'seq', 'type', 'taskId', 'runId', 'actor', 'at', 'data']

export function validateEvent(event, path = 'event') {
  const errors = []
  if (!isPlainObject(event)) {
    add(errors, path, 'must be a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(event, EVENT_KEYS, errors, path)
  for (const key of ['id', 'seq', 'type', 'taskId', 'actor', 'at']) {
    if (!(key in event)) add(errors, `${path}.${key}`, 'is required')
  }
  if ('id' in event && !isNonEmptyString(event.id)) add(errors, `${path}.id`, 'must be a non-empty string')
  if ('seq' in event && !(typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq >= 1)) {
    add(errors, `${path}.seq`, 'must be an integer >= 1')
  }
  if ('type' in event) {
    if (!EVENT_TYPES.includes(event.type)) {
      add(errors, `${path}.type`, `must be one of ${EVENT_TYPES.join(', ')}`)
    } else if (RUN_EVENT_TYPES.includes(event.type) && !isNonEmptyString(event.runId)) {
      add(errors, `${path}.runId`, `${event.type} events require a runId`)
    }
  }
  if ('taskId' in event && !isNonEmptyString(event.taskId)) add(errors, `${path}.taskId`, 'must be a non-empty string')
  if (event.runId !== undefined && !isNonEmptyString(event.runId)) add(errors, `${path}.runId`, 'must be a non-empty string')
  if ('actor' in event) {
    const actorResult = validateActor(event.actor, `${path}.actor`)
    errors.push(...actorResult.errors)
  }
  if ('at' in event && !isTime(event.at)) add(errors, `${path}.at`, 'must be a non-negative integer timestamp')
  if (event.data !== undefined) {
    if (!isPlainObject(event.data)) {
      add(errors, `${path}.data`, 'must be a plain object')
    } else {
      scanSensitiveKeys(event.data, `${path}.data`, errors)
      for (const key of ['runId', 'reason', 'body', 'error', 'summary']) {
        if (event.data[key] !== undefined && typeof event.data[key] !== 'string') {
          add(errors, `${path}.data.${key}`, 'must be a string')
        }
      }
    }
  }
  return { ok: errors.length === 0, errors }
}

const CREATE_INPUT_KEYS = ['id', 'title', 'description', 'priority', 'blockedBy', 'assignee', 'workspace']

const UPDATE_INPUT_KEYS = ['title', 'description', 'priority', 'blockedBy', 'workspace']

export function validateCreateInput(input, path = 'input') {
  const errors = []
  if (!isPlainObject(input)) {
    add(errors, path, 'must be a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(input, CREATE_INPUT_KEYS, errors, path)
  if (input.id !== undefined) {
    if (typeof input.id !== 'string') {
      add(errors, `${path}.id`, 'must be a string')
    } else if (!EXPLICIT_TASK_ID_PATTERN.test(input.id)) {
      add(errors, `${path}.id`, 'must match ^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$')
    }
  }
  if (!('title' in input)) {
    add(errors, `${path}.title`, 'is required')
  } else if (typeof input.title !== 'string') {
    add(errors, `${path}.title`, 'must be a string')
  } else {
    const trimmed = input.title.trim()
    if (trimmed.length === 0 || trimmed.length > BOUNDS.titleMax) {
      add(errors, `${path}.title`, `must be 1..${BOUNDS.titleMax} characters after trimming`)
    }
  }
  if (input.description !== undefined) {
    if (typeof input.description !== 'string') {
      add(errors, `${path}.description`, 'must be a string')
    } else if (input.description.length > BOUNDS.descriptionMax) {
      add(errors, `${path}.description`, `must be at most ${BOUNDS.descriptionMax} characters`)
    }
  }
  if (input.priority !== undefined && !PRIORITIES.includes(input.priority)) {
    add(errors, `${path}.priority`, `must be one of ${PRIORITIES.join(', ')}`)
  }
  if (input.blockedBy !== undefined) {
    if (!Array.isArray(input.blockedBy)) {
      add(errors, `${path}.blockedBy`, 'must be an array of task ids')
    } else {
      const seen = new Set()
      input.blockedBy.forEach((id, index) => {
        if (!isNonEmptyString(id)) {
          add(errors, `${path}.blockedBy[${index}]`, 'must be a non-empty string')
        } else if (seen.has(id)) {
          add(errors, `${path}.blockedBy[${index}]`, 'duplicate blocker id')
        }
        if (isNonEmptyString(id)) seen.add(id)
      })
    }
  }
  if (input.assignee !== undefined) {
    const assigneeResult = validateAssignee(input.assignee, `${path}.assignee`)
    errors.push(...assigneeResult.errors)
  }
  if (input.workspace !== undefined) {
    const workspaceResult = validateWorkspace(input.workspace, `${path}.workspace`)
    errors.push(...workspaceResult.errors)
  }
  return { ok: errors.length === 0, errors }
}

export function validateUpdateInput(input, path = 'input') {
  const errors = []
  if (!isPlainObject(input)) {
    add(errors, path, 'must be a plain object')
    return { ok: false, errors }
  }
  hasOnlyKeys(input, UPDATE_INPUT_KEYS, errors, path)
  const provided = UPDATE_INPUT_KEYS.filter((key) => input[key] !== undefined)
  if (provided.length === 0) {
    add(errors, path, 'at least one of title, description, priority, blockedBy, or workspace is required')
  }
  if (input.title !== undefined) {
    if (typeof input.title !== 'string') {
      add(errors, `${path}.title`, 'must be a string')
    } else {
      const trimmed = input.title.trim()
      if (trimmed.length === 0 || trimmed.length > BOUNDS.titleMax) {
        add(errors, `${path}.title`, `must be 1..${BOUNDS.titleMax} characters after trimming`)
      }
    }
  }
  if (input.description !== undefined) {
    if (typeof input.description !== 'string') {
      add(errors, `${path}.description`, 'must be a string')
    } else if (input.description.length > BOUNDS.descriptionMax) {
      add(errors, `${path}.description`, `must be at most ${BOUNDS.descriptionMax} characters`)
    }
  }
  if (input.priority !== undefined && !PRIORITIES.includes(input.priority)) {
    add(errors, `${path}.priority`, `must be one of ${PRIORITIES.join(', ')}`)
  }
  if (input.blockedBy !== undefined) {
    if (!Array.isArray(input.blockedBy)) {
      add(errors, `${path}.blockedBy`, 'must be an array of task ids')
    } else {
      const seen = new Set()
      input.blockedBy.forEach((id, index) => {
        if (!isNonEmptyString(id)) {
          add(errors, `${path}.blockedBy[${index}]`, 'must be a non-empty string')
        } else if (seen.has(id)) {
          add(errors, `${path}.blockedBy[${index}]`, 'duplicate blocker id')
        }
        if (isNonEmptyString(id)) seen.add(id)
      })
    }
  }
  if (input.workspace !== undefined) {
    const workspaceResult = validateWorkspace(input.workspace, `${path}.workspace`)
    errors.push(...workspaceResult.errors)
  }
  return { ok: errors.length === 0, errors }
}
