import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { normalizeReviewAgent } from './review.js'
import { normalizeEnvironments, resolveAgentEnvironments } from './environments.js'
import { normalizeDelivery } from './delivery.js'

export const STATE_VERSION = 1
export const DEFAULT_FILE_NAME = 'board.json'

const TASK_STATUSES = ['open', 'in_progress', 'review', 'blocked', 'done', 'cancelled']
const PRIORITIES = ['low', 'normal', 'high', 'urgent']
const ASSIGNEE_KINDS = ['unassigned', 'agent', 'session', 'human']
const ACTOR_KINDS = ['human', 'agent', 'system']
const RUN_STATUSES = ['running', 'completed', 'blocked', 'failed', 'expired', 'cancelled']
export const REVIEW_STATUSES = Object.freeze(['running', 'completed', 'failed', 'timeout', 'cancelled', 'unavailable'])
export const REVIEW_VERDICTS = Object.freeze(['pass', 'fail', 'unknown', 'unavailable'])
export const EXECUTION_STATUSES = Object.freeze(['running', 'completed', 'blocked', 'failed', 'timeout', 'cancelled'])

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function clone(value) {
  return value === undefined ? undefined : structuredClone(value)
}

function finiteNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function defaultDataDir(env = process.env) {
  const home = env && typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim().length > 0
    ? env.DSH_HOME.trim()
    : join(homedir(), '.dsh')
  return join(home, 'dsh-work')
}

export function defaultBoardFile(options = {}) {
  const env = options.env || process.env
  const dataDir = options.dataDir && String(options.dataDir).trim().length > 0 ? String(options.dataDir) : defaultDataDir(env)
  return join(dataDir, options.fileName || DEFAULT_FILE_NAME)
}

export function emptyState() {
  return { version: STATE_VERSION, nextSeq: 1, tasks: {}, runs: {}, events: [] }
}

function normalizeActor(raw, fallback) {
  if (!isPlainObject(raw) || !ACTOR_KINDS.includes(raw.kind)) return fallback
  const actor = { kind: raw.kind }
  if (typeof raw.id === 'string' && raw.id.length > 0) actor.id = raw.id
  if (typeof raw.name === 'string' && raw.name.length > 0) actor.name = raw.name
  return actor
}

function normalizeAssignee(raw) {
  if (!isPlainObject(raw) || !ASSIGNEE_KINDS.includes(raw.kind)) return { kind: 'unassigned' }
  if (raw.kind === 'unassigned') return { kind: 'unassigned' }
  const assignee = { kind: raw.kind }
  if (typeof raw.id === 'string') assignee.id = raw.id
  if (typeof raw.name === 'string') assignee.name = raw.name
  if (assignee.id === undefined && assignee.name === undefined) return { kind: 'unassigned' }
  return assignee
}

function normalizeWorkspace(raw) {
  if (!isPlainObject(raw)) return null
  const workspace = {}
  if (typeof raw.workspaceId === 'string') workspace.workspaceId = raw.workspaceId
  if (typeof raw.cwd === 'string') workspace.cwd = raw.cwd
  return workspace
}

function normalizeResult(raw) {
  if (!isPlainObject(raw)) return null
  const result = clone(raw)
  if (!Array.isArray(result.evidence)) result.evidence = []
  if (!Array.isArray(result.artifacts)) result.artifacts = []
  if (typeof result.summary !== 'string') result.summary = ''
  result.completedAt = finiteNumber(result.completedAt, 0)
  return result
}

function normalizeTask(id, raw) {
  const createdAt = finiteNumber(raw.createdAt, finiteNumber(raw.updatedAt, 0))
  const updatedAt = finiteNumber(raw.updatedAt, createdAt)
  const blockedBy = Array.isArray(raw.blockedBy) ? raw.blockedBy.filter((entry) => typeof entry === 'string') : []
  const workspace = normalizeWorkspace(raw.workspace)
  return {
    id,
    title: typeof raw.title === 'string' ? raw.title : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    status: TASK_STATUSES.includes(raw.status) ? raw.status : 'open',
    priority: PRIORITIES.includes(raw.priority) ? raw.priority : 'normal',
    blockedBy,
    assignee: normalizeAssignee(raw.assignee),
    workspace: raw.workspace === null || raw.workspace === undefined ? null : workspace,
    createdBy: normalizeActor(raw.createdBy, { kind: 'system', id: 'unknown' }),
    createdAt,
    updatedAt,
    revision: typeof raw.revision === 'number' && Number.isInteger(raw.revision) && raw.revision >= 1 ? raw.revision : 1,
    activeRunId: typeof raw.activeRunId === 'string' && raw.activeRunId.length > 0 ? raw.activeRunId : null,
    sessionId: typeof raw.sessionId === 'string' && raw.sessionId.length > 0 ? raw.sessionId : null,
    attempts: typeof raw.attempts === 'number' && Number.isInteger(raw.attempts) && raw.attempts >= 0 ? raw.attempts : 0,
    result: normalizeResult(raw.result),
    lastError: typeof raw.lastError === 'string' && raw.lastError.length > 0 ? raw.lastError : null,
  }
}

function normalizeRun(id, raw) {
  const startedAt = finiteNumber(raw.startedAt, 0)
  const heartbeatAt = finiteNumber(raw.heartbeatAt, startedAt)
  const run = {
    id,
    taskId: typeof raw.taskId === 'string' ? raw.taskId : '',
    status: RUN_STATUSES.includes(raw.status) ? raw.status : 'failed',
    actor: normalizeActor(raw.actor, { kind: 'agent', id: 'unknown' }),
    sessionId: typeof raw.sessionId === 'string' && raw.sessionId.length > 0 ? raw.sessionId : 'unknown',
    leaseExpiresAt: finiteNumber(raw.leaseExpiresAt, 0),
    heartbeatAt,
    startedAt,
  }
  if (raw.endedAt !== undefined) run.endedAt = finiteNumber(raw.endedAt, 0)
  if (typeof raw.summary === 'string') run.summary = raw.summary
  if (Array.isArray(raw.evidence)) run.evidence = clone(raw.evidence)
  if (Array.isArray(raw.artifacts)) run.artifacts = clone(raw.artifacts)
  if (typeof raw.error === 'string') run.error = raw.error
  if (typeof raw.reason === 'string') run.reason = raw.reason
  if (isPlainObject(raw.question)) run.question = clone(raw.question)
  if (typeof raw.deliveryBase === 'string' && /^[0-9a-f]{7,64}$/i.test(raw.deliveryBase)) run.deliveryBase = raw.deliveryBase
  run.leaseToken = typeof raw.leaseToken === 'string' ? raw.leaseToken : ''
  run.leaseMs = typeof raw.leaseMs === 'number' && Number.isInteger(raw.leaseMs) && raw.leaseMs > 0 ? raw.leaseMs : 300000
  return run
}

function normalizeEvent(raw) {
  const seq = finiteNumber(raw.seq, 0)
  const event = {
    id: typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : 'evt_' + seq,
    seq,
    type: String(raw.type),
    taskId: typeof raw.taskId === 'string' ? raw.taskId : '',
  }
  if (typeof raw.runId === 'string' && raw.runId.length > 0) event.runId = raw.runId
  event.actor = normalizeActor(raw.actor, { kind: 'system', id: 'unknown' })
  event.at = finiteNumber(raw.at, 0)
  if (isPlainObject(raw.data)) event.data = clone(raw.data)
  return event
}

function normalizeReview(id, raw) {
  const startedAt = finiteNumber(raw.startedAt, 0)
  const record = {
    id,
    taskId: typeof raw.taskId === 'string' ? raw.taskId : '',
    resultCompletedAt: finiteNumber(raw.resultCompletedAt, 0),
    reviewerId: typeof raw.reviewerId === 'string' ? raw.reviewerId : '',
    reviewerName: typeof raw.reviewerName === 'string' ? raw.reviewerName : '',
    kind: raw.kind === 'remote' ? 'remote' : 'local',
    trigger: raw.trigger === 'manual' ? 'manual' : 'auto',
    status: REVIEW_STATUSES.includes(raw.status) ? raw.status : 'failed',
    verdict: REVIEW_VERDICTS.includes(raw.verdict) ? raw.verdict : null,
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    output: typeof raw.output === 'string' ? raw.output : '',
    exitCode: typeof raw.exitCode === 'number' && Number.isInteger(raw.exitCode) ? raw.exitCode : null,
    error: typeof raw.error === 'string' ? raw.error : null,
    startedAt,
    endedAt: typeof raw.endedAt === 'number' && Number.isFinite(raw.endedAt) ? raw.endedAt : null,
  }
  const delivery = normalizeDelivery(raw.delivery)
  if (delivery) record.delivery = delivery
  return record
}

function normalizeExecution(id, raw) {
  const startedAt = finiteNumber(raw.startedAt, 0)
  const record = {
    id,
    taskId: typeof raw.taskId === 'string' ? raw.taskId : '',
    runId: typeof raw.runId === 'string' ? raw.runId : '',
    agentId: typeof raw.agentId === 'string' ? raw.agentId : '',
    agentName: typeof raw.agentName === 'string' ? raw.agentName : '',
    kind: raw.kind === 'remote' ? 'remote' : 'local',
    status: EXECUTION_STATUSES.includes(raw.status) ? raw.status : 'failed',
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    evidence: Array.isArray(raw.evidence) ? clone(raw.evidence.filter((entry) => typeof entry === 'string')) : [],
    artifacts: Array.isArray(raw.artifacts) ? clone(raw.artifacts.filter((entry) => isPlainObject(entry) && typeof entry.path === 'string')) : [],
    output: typeof raw.output === 'string' ? raw.output : '',
    exitCode: typeof raw.exitCode === 'number' && Number.isInteger(raw.exitCode) ? raw.exitCode : null,
    error: typeof raw.error === 'string' ? raw.error : null,
    reason: typeof raw.reason === 'string' ? raw.reason : null,
    startedAt,
    endedAt: typeof raw.endedAt === 'number' && Number.isFinite(raw.endedAt) ? raw.endedAt : null,
  }
  return record
}

function normalizeTaskAgentSelection(raw) {
  if (!isPlainObject(raw)) return null
  const selection = {}
  const executeAgentId = typeof raw.executeAgentId === 'string' ? raw.executeAgentId.trim() : ''
  if (executeAgentId.length > 0) selection.executeAgentId = executeAgentId
  if (Array.isArray(raw.reviewAgentIds)) {
    const ids = []
    const seen = new Set()
    for (const entry of raw.reviewAgentIds) {
      if (typeof entry !== 'string') continue
      const id = entry.trim()
      if (id.length === 0 || seen.has(id)) continue
      seen.add(id)
      ids.push(id)
    }
    selection.reviewAgentIds = ids
  }
  return Object.keys(selection).length > 0 ? selection : null
}

function normalizeAgentList(raw) {
  const agents = []
  const seen = new Set()
  for (let index = 0; index < raw.length; index += 1) {
    const agent = normalizeReviewAgent(raw[index], 'agents[' + index + ']', () => {})
    if (!agent || seen.has(agent.id)) continue
    seen.add(agent.id)
    agents.push(agent)
  }
  return agents
}

export function normalizeState(raw) {
  const state = emptyState()
  if (!isPlainObject(raw)) return state
  if (isPlainObject(raw.tasks)) {
    for (const [id, task] of Object.entries(raw.tasks)) {
      if (id.length > 0 && isPlainObject(task)) state.tasks[id] = normalizeTask(id, task)
    }
  }
  if (isPlainObject(raw.runs)) {
    for (const [id, run] of Object.entries(raw.runs)) {
      if (id.length > 0 && isPlainObject(run)) state.runs[id] = normalizeRun(id, run)
    }
  }
  if (Array.isArray(raw.events)) {
    const events = raw.events
      .filter((event) => isPlainObject(event) && typeof event.type === 'string' && typeof event.seq === 'number' && Number.isFinite(event.seq) && event.seq >= 1)
      .map((event) => normalizeEvent(event))
      .sort((a, b) => a.seq - b.seq)
    state.events = events
  }
  if (isPlainObject(raw.reviews)) {
    const reviews = {}
    for (const [id, review] of Object.entries(raw.reviews)) {
      if (id.length > 0 && isPlainObject(review)) reviews[id] = normalizeReview(id, review)
    }
    if (Object.keys(reviews).length > 0) state.reviews = reviews
  }
  const hasEnvironments = Array.isArray(raw.environments)
  if (Array.isArray(raw.agents) || Array.isArray(raw.reviewers)) {
    const agents = Array.isArray(raw.agents) ? normalizeAgentList(raw.agents) : normalizeAgentList(raw.reviewers)
    const environments = hasEnvironments ? normalizeEnvironments(raw.environments) : []
    const resolved = resolveAgentEnvironments(agents, environments)
    state.agents = resolved.agents
    if (hasEnvironments || resolved.environments.length > 0) state.environments = resolved.environments
  } else if (hasEnvironments) {
    state.environments = normalizeEnvironments(raw.environments)
  }
  if (isPlainObject(raw.taskAgents)) {
    const taskAgents = {}
    for (const [taskId, value] of Object.entries(raw.taskAgents)) {
      if (taskId.length === 0 || !Object.hasOwn(state.tasks, taskId)) continue
      const selection = normalizeTaskAgentSelection(value)
      if (selection) taskAgents[taskId] = selection
    }
    if (Object.keys(taskAgents).length > 0) state.taskAgents = taskAgents
  }
  if (isPlainObject(raw.executions)) {
    const executions = {}
    for (const [id, execution] of Object.entries(raw.executions)) {
      if (id.length > 0 && isPlainObject(execution)) executions[id] = normalizeExecution(id, execution)
    }
    if (Object.keys(executions).length > 0) state.executions = executions
  }
  let maxSeq = 0
  for (const event of state.events) if (event.seq > maxSeq) maxSeq = event.seq
  const declared = typeof raw.nextSeq === 'number' && Number.isInteger(raw.nextSeq) ? raw.nextSeq : 0
  state.nextSeq = Math.max(1, maxSeq + 1, declared > maxSeq ? declared : 0)
  return state
}

export class FileStore {
  constructor(options = {}) {
    const opts = typeof options === 'string' ? { filePath: options } : (options || {})
    if (typeof opts.filePath === 'string' && opts.filePath.trim().length > 0) {
      this.filePath = resolve(opts.filePath)
    } else {
      const dataDir = typeof opts.dataDir === 'string' && opts.dataDir.trim().length > 0
        ? opts.dataDir
        : defaultDataDir(opts.env || process.env)
      const fileName = typeof opts.fileName === 'string' && opts.fileName.trim().length > 0 ? opts.fileName : DEFAULT_FILE_NAME
      this.filePath = resolve(join(dataDir, fileName))
    }
    this.dataDir = dirname(this.filePath)
    this.recovery = null
    this.writes = 0
  }

  exists() {
    try {
      readFileSync(this.filePath)
      return true
    } catch (error) {
      if (error && error.code === 'ENOENT') return false
      throw error
    }
  }

  load() {
    let raw
    try {
      raw = readFileSync(this.filePath, 'utf8')
    } catch (error) {
      if (error && error.code === 'ENOENT') return emptyState()
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch (error) {
      this._recover(raw, 'board state is not valid JSON: ' + (error instanceof Error ? error.message : String(error)))
      return emptyState()
    }
    if (!isPlainObject(parsed)) {
      this._recover(raw, 'board state is not a JSON object')
      return emptyState()
    }
    return normalizeState(parsed)
  }

  save(state) {
    const normalized = normalizeState(state)
    const serialized = JSON.stringify(normalized)
    mkdirSync(this.dataDir, { recursive: true })
    const tempPath = join(this.dataDir, basename(this.filePath) + '.tmp-' + process.pid + '-' + randomBytes(6).toString('hex'))
    let fd
    try {
      fd = openSync(tempPath, 'wx', 0o600)
      writeFileSync(fd, serialized, 'utf8')
      try {
        fsyncSync(fd)
      } catch {
      }
      closeSync(fd)
      fd = undefined
      renameSync(tempPath, this.filePath)
      this.writes += 1
    } catch (error) {
      if (fd !== undefined) {
        try {
          closeSync(fd)
        } catch {
        }
      }
      try {
        rmSync(tempPath, { force: true })
      } catch {
      }
      throw error
    }
    return normalized
  }

  _recover(_raw, reason) {
    const backupPath = this.filePath + '.corrupt-' + Date.now() + '-' + randomBytes(3).toString('hex')
    try {
      renameSync(this.filePath, backupPath)
      this.recovery = { backupPath, reason }
    } catch {
      this.recovery = { backupPath: null, reason }
    }
  }
}
