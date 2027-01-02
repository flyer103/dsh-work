import { FileStore } from './store.js'
import { WorkBoardService } from './service.js'
import { createDispatcher } from './dispatcher.js'
import { createWorkTools } from './tools.js'
import { createReviewService, normalizeAgents, validateAgent } from './review.js'
import { createExecutionService } from './execute.js'
import { createFeedbackLoop } from './feedback.js'
import { discoverAgents, validateHost } from './discover.js'
import { normalizeEnvironments, resolveAgentEnvironments, validateEnvironment, withLocalEnvironment, LOCAL_ENVIRONMENT_ID } from './environments.js'
import { WorkBoardError, errorMessage, isWorkBoardError } from './errors.js'

export { FileStore, defaultDataDir } from './store.js'
export { WorkBoardService } from './service.js'
export { createDispatcher, buildWorkerPrompt } from './dispatcher.js'
export { createWorkTools, TOOL_NAMES } from './tools.js'
export { createReviewService, normalizeReviewAgents, normalizeAgents, validateReviewAgent, validateAgent, buildReviewPrompt, parseReviewOutput } from './review.js'
export { createExecutionService, buildExecutionPrompt, parseExecutionOutput } from './execute.js'
export { createFeedbackLoop, MAX_ATTEMPTS, ATTEMPT_CAP_REASON, FEEDBACK_SYSTEM_ACTOR, reviewRejectActor } from './feedback.js'
export { discoverAgents, discoverEnvironmentAgents, discoverLocalAgents, discoverRemoteAgents, KNOWN_AGENT_PRESETS } from './discover.js'
export { normalizeEnvironments, validateEnvironment, resolveAgentEnvironments, withLocalEnvironment, LOCAL_ENVIRONMENT_ID } from './environments.js'
export { WorkBoardError, BoardError } from './errors.js'

export const PACKAGE_NAME = '@flyer103/dsh-work'
export const ROUTE_PREFIX = '/dsh-work/api/'
export const BODY_LIMIT = 1024 * 1024
export const DEFAULT_BOARD_NAME = 'Work Board'
export const DEFAULT_LEASE_SECONDS = 300
export const DEFAULT_SWEEP_MS = 5000
export const DEFAULT_PROMPT_TIMEOUT_MS = 60000

export const STATUS_BY_CODE = Object.freeze({
  invalid_input: 400,
  task_not_found: 404,
  revision_conflict: 409,
  forbidden: 403,
  session_unavailable: 503,
  session_create_failed: 502,
  prompt_failed: 502,
  not_claimable: 409,
  task_not_ready: 409,
  invalid_lease: 409,
  task_not_in_review: 409,
  task_not_blocked: 409,
  invalid_state: 409,
  payload_too_large: 413,
  unsupported_media_type: 415,
  method_not_allowed: 405,
  review_unavailable: 409,
  review_running: 409,
})

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function positiveNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback
}

function warn(ctx, message) {
  try {
    ctx?.logger?.warn?.(message)
  } catch {
  }
}

function getService(ctx, name) {
  if (!ctx || typeof ctx.get !== 'function') return undefined
  try {
    return ctx.get(name)
  } catch {
    return undefined
  }
}

function runEffect(ctx, fn, label) {
  if (ctx && typeof ctx.effect === 'function') return ctx.effect(fn, label)
  return fn()
}

export function getHeader(req, name) {
  const headers = req && typeof req === 'object' ? req.headers : undefined
  if (!headers || typeof headers !== 'object') return undefined
  const lower = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== lower) continue
    if (Array.isArray(value)) return value.join(', ')
    if (value === undefined || value === null) return undefined
    return typeof value === 'string' ? value : String(value)
  }
  return undefined
}

export function checkGuard(req) {
  if (getHeader(req, 'x-dsh-work') !== '1') {
    return { status: 403, code: 'forbidden', message: 'missing or invalid x-dsh-work header' }
  }
  const origin = getHeader(req, 'origin')
  if (origin !== undefined) {
    let parsed
    try {
      parsed = new URL(origin)
    } catch {
      return { status: 403, code: 'forbidden', message: 'origin is not allowed' }
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { status: 403, code: 'forbidden', message: 'origin is not allowed' }
    }
    const host = getHeader(req, 'host')
    let requestHost
    try {
      if (typeof host !== 'string' || host.trim().length === 0) throw new Error('missing host')
      requestHost = new URL(parsed.protocol + '//' + host.trim()).host.toLowerCase()
    } catch {
      return { status: 403, code: 'forbidden', message: 'origin does not match host' }
    }
    if (parsed.host.toLowerCase() !== requestHost) {
      return { status: 403, code: 'forbidden', message: 'origin does not match host' }
    }
  }
  return null
}

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

export async function readJsonBody(req, limit = BODY_LIMIT) {
  const chunks = []
  let size = 0
  if (req && typeof req[Symbol.asyncIterator] === 'function') {
    for await (const chunk of req) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      size += bytes.length
      if (size > limit) throw new WorkBoardError('payload_too_large', 'request body is too large')
      chunks.push(bytes)
    }
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (raw.length === 0) throw new WorkBoardError('invalid_input', 'request body must be a JSON object')
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new WorkBoardError('invalid_input', 'request body is not valid JSON')
  }
  if (!isPlainObject(parsed)) throw new WorkBoardError('invalid_input', 'request body must be a JSON object')
  return parsed
}

export function humanActor() {
  return { kind: 'human', id: 'local-owner', name: 'Owner' }
}

function actionOptions(body, extra = {}) {
  const options = { actor: humanActor(), ...extra }
  if (body.expectedRevision !== undefined) options.expectedRevision = body.expectedRevision
  return options
}

function createInputFromBody(body) {
  const source = isPlainObject(body.input) ? { ...body, ...body.input } : body
  const input = {}
  for (const key of ['title', 'description', 'priority', 'blockedBy', 'assignee', 'workspace']) {
    if (Object.hasOwn(source, key) && source[key] !== undefined) input[key] = source[key]
  }
  return input
}

function updateOptionsFromBody(body) {
  const source = isPlainObject(body.input) ? { ...body, ...body.input } : body
  const options = { actor: humanActor() }
  for (const key of ['title', 'description', 'priority', 'blockedBy', 'workspace']) {
    if (Object.hasOwn(source, key) && source[key] !== undefined) options[key] = source[key]
  }
  if (source.expectedRevision !== undefined) options.expectedRevision = source.expectedRevision
  return options
}

export async function listWorkspaces(ctx) {
  const registry = getService(ctx, 'workspaceRegistry')
  if (!registry || typeof registry.list !== 'function') return []
  try {
    const list = await registry.list()
    if (!Array.isArray(list)) return []
    const rows = []
    for (const workspace of list) {
      if (!workspace || typeof workspace !== 'object') continue
      const id = workspace.id === undefined || workspace.id === null ? '' : String(workspace.id)
      if (id.length === 0) continue
      let path = ''
      try {
        const environments = registry.environments
        if (environments && typeof environments.mainDirectory === 'function' && workspace.defaultEnvironmentId !== undefined) {
          const directory = environments.mainDirectory(workspace.defaultEnvironmentId)
          if (typeof directory === 'string') path = directory
        }
      } catch {
      }
      rows.push({
        id,
        title: typeof workspace.title === 'string' && workspace.title.length > 0 ? workspace.title : id,
        path,
      })
    }
    return rows
  } catch {
    return []
  }
}

function hostRemoteEnvironments(host) {
  const stored = host.service.getEnvironments()
  return stored !== null ? stored : (Array.isArray(host.seedEnvironments) ? host.seedEnvironments : [])
}

function hostEnvironments(host) {
  return withLocalEnvironment(hostRemoteEnvironments(host))
}

function setHostEnvironments(host, environments) {
  const saved = host.service.setEnvironments(environments)
  host.seedEnvironments = saved
  return saved
}

function setHostAgents(host, agents) {
  host.service.setAgents(agents)
  host.review.setAgents(agents)
  host.execute.setAgents(agents)
  return agents
}

export async function performAction(host, body) {
  if (!isPlainObject(body)) throw new WorkBoardError('invalid_input', 'action body must be a JSON object')
  const { service, dispatcher } = host
  if (typeof body.action !== 'string' || body.action.length === 0) throw new WorkBoardError('invalid_input', 'action is required')
  switch (body.action) {
    case 'create-task': {
      const view = service.createTask(createInputFromBody(body), { actor: humanActor() })
      return { view }
    }
    case 'assign-task': {
      const view = service.assignTask(body.taskId, actionOptions(body, { assignee: body.assignee }))
      return { view }
    }
    case 'update-task': {
      const view = service.updateTask(body.taskId, updateOptionsFromBody(body))
      return { view }
    }
    case 'start-task': {
      const result = await dispatcher.startTask({
        taskId: body.taskId,
        target: body.target,
        sessionId: body.sessionId,
        workspaceId: body.workspaceId,
        cwd: body.cwd,
        agentPreset: body.agentPreset,
      })
      return { view: result.view, sessionId: result.sessionId }
    }
    case 'accept-task': {
      const view = service.acceptTask(body.taskId, actionOptions(body))
      return { view }
    }
    case 'reject-task': {
      const extra = {}
      if (body.reason !== undefined) extra.reason = body.reason
      const view = service.rejectTask(body.taskId, actionOptions(body, extra))
      if (!host.feedback) return { view }
      const resumed = await host.feedback.afterReject(body.taskId, view.task.result && view.task.result.rejectionReason)
      return { view: resumed.view, sessionId: resumed.sessionId }
    }
    case 'unblock-task': {
      const view = service.unblockTask(body.taskId, actionOptions(body))
      return { view }
    }
    case 'answer-block': {
      if (!host.feedback) throw new WorkBoardError('invalid_state', 'feedback loop is unavailable')
      const resumed = await host.feedback.answerAndResume({
        taskId: body.taskId,
        option: body.option,
        text: body.text,
        answer: body.answer,
        expectedRevision: body.expectedRevision,
      })
      return { view: resumed.view, sessionId: resumed.sessionId }
    }
    case 'cancel-task': {
      const extra = {}
      if (body.reason !== undefined) extra.reason = body.reason
      const view = service.cancelTask(body.taskId, actionOptions(body, extra))
      return { view }
    }
    case 'comment-task': {
      const view = service.commentTask(body.taskId, { actor: humanActor(), body: body.body })
      return { view }
    }
    case 'run-review': {
      let agentIds
      let requestedIds
      if (body.agentIds !== undefined) {
        if (!Array.isArray(body.agentIds)) throw new WorkBoardError('invalid_input', 'agentIds must be an array of agent ids')
        const known = new Set(host.review.listAgents().map((entry) => entry.id))
        const seen = new Set()
        const ids = []
        for (let index = 0; index < body.agentIds.length; index += 1) {
          const entry = body.agentIds[index]
          if (typeof entry !== 'string' || entry.trim().length === 0) throw new WorkBoardError('invalid_input', 'agentIds[' + index + '] must be a non-empty string')
          const id = entry.trim()
          if (seen.has(id)) throw new WorkBoardError('invalid_input', 'agentIds contains duplicate id: ' + id)
          if (!known.has(id)) throw new WorkBoardError('invalid_input', 'unknown agent: ' + id)
          seen.add(id)
          ids.push(id)
        }
        if (ids.length === 0) throw new WorkBoardError('review_unavailable', 'no review agents are selected')
        requestedIds = ids
        agentIds = ids
      } else {
        const selection = service.getTaskAgents(body.taskId)
        if (selection && Array.isArray(selection.reviewAgentIds)) {
          const known = new Set(host.review.listAgents().map((entry) => entry.id))
          agentIds = selection.reviewAgentIds.filter((id) => known.has(id))
        }
      }
      const options = { trigger: 'manual' }
      if (agentIds !== undefined) options.agentIds = agentIds
      const reviews = host.review.startReview(body.taskId, options)
      if (requestedIds !== undefined) service.setTaskAgents(body.taskId, { reviewAgentIds: requestedIds })
      return { view: service.getTask(body.taskId), reviews }
    }
    case 'run-agent': {
      if (typeof body.taskId !== 'string' || body.taskId.trim().length === 0) throw new WorkBoardError('invalid_input', 'taskId must be a non-empty string')
      if (typeof body.agentId !== 'string' || body.agentId.trim().length === 0) throw new WorkBoardError('invalid_input', 'agentId must be a non-empty string')
      const agentId = body.agentId.trim()
      const result = host.execute.runTask({ taskId: body.taskId, agentId })
      service.setTaskAgents(body.taskId, { executeAgentId: agentId })
      return { view: result.view, execution: result.execution }
    }
    case 'set-task-agents': {
      if (typeof body.taskId !== 'string' || body.taskId.trim().length === 0) throw new WorkBoardError('invalid_input', 'taskId must be a non-empty string')
      const taskId = body.taskId
      const task = service.getTask(taskId).task
      if (task.status === 'done' || task.status === 'cancelled') throw new WorkBoardError('invalid_state', 'cannot change agent selection for a task in status ' + task.status)
      const patch = {}
      if (Object.hasOwn(body, 'executeAgentId')) {
        if (body.executeAgentId === null) {
          patch.executeAgentId = null
        } else {
          if (typeof body.executeAgentId !== 'string' || body.executeAgentId.trim().length === 0) throw new WorkBoardError('invalid_input', 'executeAgentId must be a non-empty string or null')
          const id = body.executeAgentId.trim()
          if (!host.review.listAgents().some((entry) => entry.id === id)) throw new WorkBoardError('invalid_input', 'unknown agent: ' + id)
          patch.executeAgentId = id
        }
      }
      if (Object.hasOwn(body, 'reviewAgentIds')) {
        if (body.reviewAgentIds === null) {
          patch.reviewAgentIds = null
        } else {
          if (!Array.isArray(body.reviewAgentIds)) throw new WorkBoardError('invalid_input', 'reviewAgentIds must be an array of agent ids or null')
          const known = new Set(host.review.listAgents().map((entry) => entry.id))
          const seen = new Set()
          const ids = []
          for (let index = 0; index < body.reviewAgentIds.length; index += 1) {
            const entry = body.reviewAgentIds[index]
            if (typeof entry !== 'string' || entry.trim().length === 0) throw new WorkBoardError('invalid_input', 'reviewAgentIds[' + index + '] must be a non-empty string')
            const id = entry.trim()
            if (seen.has(id)) throw new WorkBoardError('invalid_input', 'reviewAgentIds contains duplicate id: ' + id)
            if (!known.has(id)) throw new WorkBoardError('invalid_input', 'unknown agent: ' + id)
            seen.add(id)
            ids.push(id)
          }
          patch.reviewAgentIds = ids
        }
      }
      if (Object.keys(patch).length === 0) throw new WorkBoardError('invalid_input', 'selection requires executeAgentId or reviewAgentIds')
      const selection = service.setTaskAgents(taskId, patch)
      return { selection }
    }
    case 'discover-agents': {
      const configured = hostEnvironments(host)
      const selected = []
      const selectedIds = new Set()
      function addEnvironment(environment) {
        if (!environment || selectedIds.has(environment.id)) return
        selectedIds.add(environment.id)
        selected.push(environment)
        if (selected.length > 10) throw new WorkBoardError('invalid_input', 'at most 10 environments can be scanned')
      }
      if (body.environmentIds !== undefined) {
        if (!Array.isArray(body.environmentIds)) throw new WorkBoardError('invalid_input', 'environmentIds must be an array of environment ids')
        if (body.environmentIds.length === 0) throw new WorkBoardError('invalid_input', 'environmentIds must contain at least one environment id')
        for (let index = 0; index < body.environmentIds.length; index += 1) {
          const rawId = body.environmentIds[index]
          if (typeof rawId !== 'string' || rawId.trim().length === 0) throw new WorkBoardError('invalid_input', 'environmentIds[' + index + '] must be a non-empty string')
          const environment = configured.find((entry) => entry.id === rawId.trim())
          if (!environment) throw new WorkBoardError('invalid_input', 'unknown environment: ' + rawId)
          addEnvironment(environment)
        }
      }
      if (body.hosts !== undefined) {
        if (!Array.isArray(body.hosts)) throw new WorkBoardError('invalid_input', 'hosts must be an array of SSH hosts')
        const seen = new Set()
        for (let index = 0; index < body.hosts.length; index += 1) {
          const host = validateHost(body.hosts[index])
          if (!host) throw new WorkBoardError('invalid_input', 'invalid ssh host: ' + String(body.hosts[index]))
          if (seen.has(host)) continue
          seen.add(host)
          const ephemeralId = 'host-' + host.toLowerCase().replace(/[^a-z0-9._-]+/g, '-')
          addEnvironment({ id: ephemeralId, name: host, kind: 'remote', host: host })
        }
      }
      if (body.environmentIds === undefined && body.hosts === undefined) {
        for (const environment of configured) addEnvironment(environment)
      } else if (body.environmentIds === undefined && body.hosts !== undefined) {
        const local = configured.find((entry) => entry.kind === 'local')
        if (local) addEnvironment(local)
      }
      const discovery = await discoverAgents({ environments: selected })
      return { discovery }
    }
    case 'save-environment': {
      const source = isPlainObject(body.environment) ? body.environment : body
      const validated = validateEnvironment(source, 'environment')
      if (!validated.ok) throw new WorkBoardError('invalid_input', validated.error)
      const environment = validated.environment
      const current = hostRemoteEnvironments(host).slice()
      let next
      if (body.originalId !== undefined) {
        if (typeof body.originalId !== 'string' || body.originalId.length === 0) throw new WorkBoardError('invalid_input', 'originalId must be a non-empty string')
        if (body.originalId === LOCAL_ENVIRONMENT_ID) throw new WorkBoardError('invalid_input', 'local environment cannot be edited')
        if (body.originalId !== environment.id) throw new WorkBoardError('invalid_input', 'environment id cannot be changed')
        const index = current.findIndex((entry) => entry.id === body.originalId)
        if (index === -1) throw new WorkBoardError('invalid_input', 'environment not found: ' + body.originalId)
        next = current.slice()
        next[index] = environment
      } else {
        if (current.some((entry) => entry.id === environment.id)) throw new WorkBoardError('invalid_input', 'environment id already exists: ' + environment.id)
        next = current.concat([environment])
      }
      const resolved = resolveAgentEnvironments(host.review.listAgents(), next)
      setHostEnvironments(host, resolved.environments)
      setHostAgents(host, resolved.agents)
      return { environments: hostEnvironments(host), agents: host.review.listAgents() }
    }
    case 'delete-environment': {
      const rawId = typeof body.environmentId === 'string' ? body.environmentId : ''
      if (rawId.trim().length === 0) throw new WorkBoardError('invalid_input', 'environmentId must be a non-empty string')
      const environmentId = rawId.trim()
      if (environmentId === LOCAL_ENVIRONMENT_ID) throw new WorkBoardError('invalid_input', 'local environment cannot be deleted')
      const current = hostRemoteEnvironments(host).slice()
      if (!current.some((entry) => entry.id === environmentId)) throw new WorkBoardError('invalid_input', 'environment not found: ' + environmentId)
      const usedBy = host.review.listAgents().filter((entry) => entry.environmentId === environmentId).map((entry) => entry.id)
      if (usedBy.length > 0) throw new WorkBoardError('invalid_state', 'environment is in use by agents: ' + usedBy.join(', '))
      const next = current.filter((entry) => entry.id !== environmentId)
      setHostEnvironments(host, next)
      return { environments: hostEnvironments(host) }
    }
    case 'save-agent':
    case 'save-reviewer': {
      const source = isPlainObject(body.agent) ? body.agent : (isPlainObject(body.reviewer) ? body.reviewer : body)
      const remoteEnvironments = hostRemoteEnvironments(host).slice()
      const knownEnvironments = withLocalEnvironment(remoteEnvironments)
      let agentSource = isPlainObject(source) ? Object.assign({}, source) : source
      if (isPlainObject(agentSource) && typeof agentSource.environmentId === 'string' && agentSource.environmentId.trim() !== '') {
        const environment = knownEnvironments.find((entry) => entry.id === agentSource.environmentId.trim())
        if (!environment) throw new WorkBoardError('invalid_input', 'unknown environment: ' + agentSource.environmentId)
        agentSource.environmentId = environment.id
        agentSource.kind = environment.kind
        if (environment.kind === 'remote') {
          agentSource.host = environment.host
          if (environment.user !== undefined) agentSource.user = environment.user
          else delete agentSource.user
          if (environment.port !== undefined) agentSource.port = environment.port
          else delete agentSource.port
        } else {
          delete agentSource.host
          delete agentSource.user
          delete agentSource.port
        }
      }
      const validated = validateAgent(agentSource, 'agent')
      if (!validated.ok) throw new WorkBoardError('invalid_input', validated.error)
      const resolved = resolveAgentEnvironments([validated.agent], remoteEnvironments)
      const agent = resolved.agents[0]
      setHostEnvironments(host, resolved.environments)
      const current = host.review.listAgents()
      let next
      if (body.originalId !== undefined) {
        if (typeof body.originalId !== 'string' || body.originalId.length === 0) throw new WorkBoardError('invalid_input', 'originalId must be a non-empty string')
        if (body.originalId !== agent.id) throw new WorkBoardError('invalid_input', 'agent id cannot be changed')
        const index = current.findIndex((entry) => entry.id === body.originalId)
        if (index === -1) throw new WorkBoardError('invalid_input', 'agent not found: ' + body.originalId)
        next = current.slice()
        next[index] = agent
      } else {
        if (current.some((entry) => entry.id === agent.id)) throw new WorkBoardError('invalid_input', 'agent id already exists: ' + agent.id)
        next = current.concat([agent])
      }
      setHostAgents(host, next)
      return { agents: host.review.listAgents(), environments: hostEnvironments(host) }
    }
    case 'delete-agent':
    case 'delete-reviewer': {
      const rawId = typeof body.agentId === 'string' ? body.agentId : body.reviewerId
      if (typeof rawId !== 'string' || rawId.trim().length === 0) throw new WorkBoardError('invalid_input', 'agentId must be a non-empty string')
      const agentId = rawId.trim()
      const current = host.review.listAgents()
      if (!current.some((entry) => entry.id === agentId)) throw new WorkBoardError('invalid_input', 'agent not found: ' + agentId)
      const next = current.filter((entry) => entry.id !== agentId)
      setHostAgents(host, next)
      return { agents: host.review.listAgents() }
    }
    default:
      throw new WorkBoardError('invalid_input', 'unknown action: ' + body.action)
  }
}

function routeError(ctx, error) {
  if (isWorkBoardError(error)) {
    return {
      status: Object.hasOwn(STATUS_BY_CODE, error.code) ? STATUS_BY_CODE[error.code] : 409,
      code: error.code,
      message: errorMessage(error),
    }
  }
  return { status: 500, code: 'internal_error', message: errorMessage(error) }
}

function makeRouteHandler(ctx, method, routeName, run) {
  return async function handler(req, res) {
    try {
      const requestMethod = String((req && req.method) || 'GET').toUpperCase()
      if (requestMethod !== method) {
        sendJson(res, 405, { ok: false, code: 'method_not_allowed', message: 'use ' + method })
        return
      }
      const guard = checkGuard(req)
      if (guard) {
        sendJson(res, guard.status, { ok: false, code: guard.code, message: guard.message })
        return
      }
      if (method === 'POST') {
        const contentType = getHeader(req, 'content-type')
        const mediaType = typeof contentType === 'string' ? contentType.split(';')[0].trim().toLowerCase() : ''
        if (mediaType !== 'application/json') {
          sendJson(res, 415, { ok: false, code: 'unsupported_media_type', message: 'content-type must be application/json' })
          return
        }
      }
      await run(req, res)
    } catch (error) {
      const info = routeError(ctx, error)
      if (info.status >= 500) warn(ctx, '[dsh-work] ' + routeName + ': ' + info.message)
      sendJson(res, info.status, { ok: false, code: info.code, message: info.message })
    }
  }
}

function registerRoute(ctx, webServer, path, handler) {
  const register = () => webServer.register({ kind: 'exact', path, handler })
  try {
    return runEffect(ctx, register, 'dsh-work: ' + path)
  } catch (error) {
    warn(ctx, '[dsh-work] route ' + path + ' not registered: ' + errorMessage(error))
    return undefined
  }
}

function registerRoutes(ctx, host) {
  const webServer = getService(ctx, 'webServer')
  if (!webServer || typeof webServer.register !== 'function') {
    warn(ctx, '[dsh-work] webServer is unavailable; work board routes were not registered')
    return
  }
  const { service, dispatcher } = host

  const stateHandler = makeRouteHandler(ctx, 'GET', 'state', async (req, res) => {
    const tasks = service.listTasks()
    const stats = service.stats()
    const workspaces = await listWorkspaces(ctx)
    const state = {
      board: { name: host.boardName, stats },
      tasks,
      workspaces,
      serverTime: Math.trunc(host.now()),
    }
    const reviews = {}
    for (const review of service.listReviews()) {
      if (!Array.isArray(reviews[review.taskId])) reviews[review.taskId] = []
      reviews[review.taskId].push(review)
    }
    const executions = {}
    for (const execution of service.listExecutions()) {
      if (!Array.isArray(executions[execution.taskId])) executions[execution.taskId] = []
      executions[execution.taskId].push(execution)
    }
    state.agents = host.review.listAgents()
    state.environments = hostEnvironments(host)
    state.taskAgents = service.listTaskAgents()
    state.reviews = reviews
    state.executions = executions
    sendJson(res, 200, { ok: true, state })
  })
  registerRoute(ctx, webServer, ROUTE_PREFIX + 'state', stateHandler)

  const taskHandler = makeRouteHandler(ctx, 'GET', 'task', async (req, res) => {
    const url = new URL(req.url || '/dsh-work/api/task', 'http://dsh-work.local')
    const taskId = url.searchParams.get('taskId')
    if (taskId === null || taskId.length === 0) throw new WorkBoardError('invalid_input', 'taskId query parameter is required')
    const view = service.getTask(taskId)
    const payload = { ok: true, view, reviews: service.getReviews(taskId), executions: service.getExecutions(taskId), taskAgents: service.getTaskAgents(taskId) }
    sendJson(res, 200, payload)
  })
  registerRoute(ctx, webServer, ROUTE_PREFIX + 'task', taskHandler)

  const actionHandler = makeRouteHandler(ctx, 'POST', 'action', async (req, res) => {
    const body = await readJsonBody(req)
    const result = await performAction(host, body)
    sendJson(res, 200, { ok: true, ...result })
  })
  registerRoute(ctx, webServer, ROUTE_PREFIX + 'action', actionHandler)
}

function registerTools(ctx, host) {
  const toolsService = getService(ctx, 'tools')
  if (!toolsService || typeof toolsService.register !== 'function') {
    warn(ctx, '[dsh-work] tools service is unavailable; work tools were not registered')
    return
  }
  for (const tool of host.tools) {
    try {
      runEffect(ctx, () => toolsService.register(tool), 'dsh-work: tool ' + tool.name)
    } catch (error) {
      warn(ctx, '[dsh-work] tool ' + tool.name + ' not registered: ' + errorMessage(error))
    }
  }
}

function startLeaseSweeper(ctx, host) {
  if (!(host.sweepMs > 0)) return
  try {
    runEffect(ctx, () => {
      const timer = setInterval(() => {
        try {
          host.service.sweep()
        } catch (error) {
          warn(ctx, '[dsh-work] lease sweep failed: ' + errorMessage(error))
        }
      }, host.sweepMs)
      if (typeof timer.unref === 'function') timer.unref()
      return () => clearInterval(timer)
    }, 'dsh-work: lease sweeper')
  } catch (error) {
    warn(ctx, '[dsh-work] lease sweeper not started: ' + errorMessage(error))
  }
}

export function createHost(ctx, config = {}) {
  const cfg = config && typeof config === 'object' ? config : {}
  const now = typeof cfg.now === 'function' ? cfg.now : () => Date.now()
  const dataDir = typeof cfg.dataDir === 'string' && cfg.dataDir.trim().length > 0 ? cfg.dataDir.trim() : undefined
  const leaseSeconds = positiveNumber(cfg.leaseSeconds, DEFAULT_LEASE_SECONDS)
  const leaseMs = Math.max(1, Math.trunc(leaseSeconds * 1000))
  const sweepMs = positiveNumber(cfg.sweepMs, DEFAULT_SWEEP_MS)
  const promptTimeoutMs = cfg.promptTimeoutMs === 0 ? 0 : positiveNumber(cfg.promptTimeoutMs, DEFAULT_PROMPT_TIMEOUT_MS)
  const boardName = typeof cfg.boardName === 'string' && cfg.boardName.trim().length > 0 ? cfg.boardName.trim() : DEFAULT_BOARD_NAME
  const configAgents = normalizeAgents(cfg.agents !== undefined ? cfg.agents : cfg.reviewAgents, (message) => warn(ctx, '[dsh-work] agent config: ' + message))
  const configEnvironments = normalizeEnvironments(cfg.environments, (message) => warn(ctx, '[dsh-work] environment config: ' + message))
  const store = new FileStore(dataDir === undefined ? {} : { dataDir })
  const service = new WorkBoardService({ store, now, defaultLeaseMs: leaseMs })
  const dispatcher = createDispatcher({
    service,
    getSessionController: () => getService(ctx, 'sessionController'),
    promptTimeoutMs,
  })
  const storedAgents = service.getAgents()
  const storedEnvironments = service.getEnvironments()
  const resolved = resolveAgentEnvironments(storedAgents !== null ? storedAgents : configAgents, storedEnvironments !== null ? storedEnvironments : configEnvironments)
  const agents = resolved.agents
  const seedEnvironments = resolved.environments
  const execute = createExecutionService({ service, agents, now, leaseMs })
  const feedback = createFeedbackLoop({
    service,
    dispatcher,
    execute,
    humanActor,
  })
  const review = createReviewService({
    service,
    agents,
    now,
    onFinished: (record) => feedback.onReviewFinished(record),
  })
  service.setRunHooks({
    onRunStopped: (payload) => {
      execute.cancelRun(payload.taskId, payload.runId, payload.reason, payload.cause)
    },
  })
  service.setReviewHooks({
    onReviewEntered: (payload) => {
      if (!review.hasAgents()) return
      const selection = service.getTaskAgents(payload.taskId)
      let agentIds
      if (selection && Array.isArray(selection.reviewAgentIds)) {
        const known = new Set(review.listAgents().map((entry) => entry.id))
        agentIds = selection.reviewAgentIds.filter((id) => known.has(id))
        if (agentIds.length === 0) return
      }
      try {
        const options = { trigger: 'auto' }
        if (agentIds !== undefined) options.agentIds = agentIds
        review.startReview(payload.taskId, options)
      } catch (error) {
        warn(ctx, '[dsh-work] auto review failed: ' + errorMessage(error))
      }
    },
    onReviewLeft: (payload) => {
      review.cancelTask(payload.taskId)
    },
  })
  const tools = createWorkTools({ service, getAgents: () => review.listAgents() })
  const host = { store, service, dispatcher, review, execute, feedback, tools, boardName, sweepMs, leaseMs, now, seedEnvironments, get agents() { return review.listAgents() }, get environments() { return hostEnvironments(host) } }
  try {
    runEffect(ctx, () => () => {
      execute.dispose()
      review.dispose()
    }, 'dsh-work: agent processes')
  } catch (error) {
    warn(ctx, '[dsh-work] agent cleanup not registered: ' + errorMessage(error))
  }
  registerRoutes(ctx, host)
  registerTools(ctx, host)
  startLeaseSweeper(ctx, host)
  return host
}

export function apply(ctx, config = {}) {
  // Cordis 4.3.1-alpha treats a function plugin's return value as an effect.
  // Returning the host object fails activation with TypeError: Invalid effect.
  createHost(ctx, config)
}

export const inject = ['webServer']

export const __internals = {
  checkGuard,
  getHeader,
  readJsonBody,
  sendJson,
  performAction,
  createInputFromBody,
  actionOptions,
  routeError,
  listWorkspaces,
  registerRoutes,
  registerTools,
  startLeaseSweeper,
  STATUS_BY_CODE,
}
