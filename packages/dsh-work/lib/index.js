import { FileStore } from './store.js'
import { WorkBoardService } from './service.js'
import { createDispatcher } from './dispatcher.js'
import { createWorkTools } from './tools.js'
import { createReviewService, normalizeReviewAgents, validateReviewAgent } from './review.js'
import { WorkBoardError, errorMessage, isWorkBoardError } from './errors.js'

export { FileStore, defaultDataDir } from './store.js'
export { WorkBoardService } from './service.js'
export { createDispatcher, buildWorkerPrompt } from './dispatcher.js'
export { createWorkTools, TOOL_NAMES } from './tools.js'
export { createReviewService, normalizeReviewAgents, validateReviewAgent, buildReviewPrompt, parseReviewOutput } from './review.js'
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
      return { view }
    }
    case 'unblock-task': {
      const view = service.unblockTask(body.taskId, actionOptions(body))
      return { view }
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
      const reviews = host.review.startReview(body.taskId, { trigger: 'manual' })
      return { view: service.getTask(body.taskId), reviews }
    }
    case 'save-reviewer': {
      const source = isPlainObject(body.reviewer) ? body.reviewer : body
      const validated = validateReviewAgent(source, 'reviewer')
      if (!validated.ok) throw new WorkBoardError('invalid_input', validated.error)
      const agent = validated.agent
      const current = host.review.listAgents()
      let next
      if (body.originalId !== undefined) {
        if (typeof body.originalId !== 'string' || body.originalId.length === 0) throw new WorkBoardError('invalid_input', 'originalId must be a non-empty string')
        if (body.originalId !== agent.id) throw new WorkBoardError('invalid_input', 'reviewer id cannot be changed')
        const index = current.findIndex((entry) => entry.id === body.originalId)
        if (index === -1) throw new WorkBoardError('invalid_input', 'reviewer not found: ' + body.originalId)
        next = current.slice()
        next[index] = agent
      } else {
        if (current.some((entry) => entry.id === agent.id)) throw new WorkBoardError('invalid_input', 'reviewer id already exists: ' + agent.id)
        next = current.concat([agent])
      }
      service.setReviewers(next)
      host.review.setAgents(next)
      return { reviewers: host.review.listAgents() }
    }
    case 'delete-reviewer': {
      if (typeof body.reviewerId !== 'string' || body.reviewerId.trim().length === 0) throw new WorkBoardError('invalid_input', 'reviewerId must be a non-empty string')
      const reviewerId = body.reviewerId.trim()
      const current = host.review.listAgents()
      if (!current.some((entry) => entry.id === reviewerId)) throw new WorkBoardError('invalid_input', 'reviewer not found: ' + reviewerId)
      const next = current.filter((entry) => entry.id !== reviewerId)
      service.setReviewers(next)
      host.review.setAgents(next)
      return { reviewers: host.review.listAgents() }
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
    state.reviewAgents = host.review.listAgents()
    state.reviews = reviews
    sendJson(res, 200, { ok: true, state })
  })
  registerRoute(ctx, webServer, ROUTE_PREFIX + 'state', stateHandler)

  const taskHandler = makeRouteHandler(ctx, 'GET', 'task', async (req, res) => {
    const url = new URL(req.url || '/dsh-work/api/task', 'http://dsh-work.local')
    const taskId = url.searchParams.get('taskId')
    if (taskId === null || taskId.length === 0) throw new WorkBoardError('invalid_input', 'taskId query parameter is required')
    const view = service.getTask(taskId)
    const payload = { ok: true, view, reviews: service.getReviews(taskId) }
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
  const configReviewAgents = normalizeReviewAgents(cfg.reviewAgents, (message) => warn(ctx, '[dsh-work] review config: ' + message))
  const store = new FileStore(dataDir === undefined ? {} : { dataDir })
  const service = new WorkBoardService({ store, now, defaultLeaseMs: leaseMs })
  const dispatcher = createDispatcher({
    service,
    getSessionController: () => getService(ctx, 'sessionController'),
    promptTimeoutMs,
  })
  const storedReviewers = service.getReviewers()
  const review = createReviewService({ service, agents: storedReviewers !== null ? storedReviewers : configReviewAgents, now })
  service.setReviewHooks({
    onReviewEntered: (payload) => {
      if (!review.hasAgents()) return
      try {
        review.startReview(payload.taskId, { trigger: 'auto' })
      } catch (error) {
        warn(ctx, '[dsh-work] auto review failed: ' + errorMessage(error))
      }
    },
    onReviewLeft: (payload) => {
      review.cancelTask(payload.taskId)
    },
  })
  const tools = createWorkTools({ service })
  const host = { store, service, dispatcher, review, tools, boardName, sweepMs, leaseMs, now, get reviewAgents() { return review.listAgents() } }
  try {
    runEffect(ctx, () => () => review.dispose(), 'dsh-work: review processes')
  } catch (error) {
    warn(ctx, '[dsh-work] review cleanup not registered: ' + errorMessage(error))
  }
  registerRoutes(ctx, host)
  registerTools(ctx, host)
  startLeaseSweeper(ctx, host)
  return host
}

export function apply(ctx, config = {}) {
  return createHost(ctx, config)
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
