import { WorkBoardError } from './errors.js'
import { recordRunDeliveryBase } from './delivery.js'

export const TOOL_NAMES = Object.freeze([
  'work_create',
  'work_list',
  'work_get',
  'work_claim',
  'work_heartbeat',
  'work_complete',
  'work_block',
  'work_fail',
  'work_comment',
])

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

export function actorFromExec(exec) {
  const agent = exec && typeof exec === 'object' ? exec.agent : undefined
  if (!agent || typeof agent !== 'object' || typeof agent.id !== 'string' || agent.id.length === 0) {
    throw new WorkBoardError('forbidden', 'a calling agent is required to use work tools')
  }
  return { kind: 'agent', id: agent.id, name: agent.id }
}

function requireArgs(args) {
  if (args === undefined || args === null) return {}
  if (!isPlainObject(args)) throw new WorkBoardError('invalid_input', 'tool arguments must be an object')
  return args
}

function requireLeaseToken(args) {
  if (typeof args.leaseToken !== 'string' || args.leaseToken.length === 0) {
    throw new WorkBoardError('invalid_lease', 'leaseToken is required')
  }
  return args.leaseToken
}

function outputDefinition() {
  return {
    schema: { type: 'object', additionalProperties: true },
    render(_args, value) {
      return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
    },
  }
}

const TASK_ID_PROPERTY = {
  type: 'string',
  description: 'Task id, such as task_...; use work_list to discover open tasks.',
}

const LEASE_TOKEN_PROPERTY = {
  type: 'string',
  description: 'Lease token returned by work_claim for the task active run.',
}

const LEASE_MS_PROPERTY = {
  type: 'number',
  description: 'Optional positive integer lease duration in milliseconds.',
}

const ASSIGNEE_SCHEMA = {
  type: 'object',
  description: 'Optional assignee: { kind: "unassigned" } or { kind: "agent" | "session" | "human", id?, name? }. At least one of id or name is required unless unassigned.',
  additionalProperties: false,
  properties: {
    kind: { type: 'string', enum: ['unassigned', 'agent', 'session', 'human'] },
    id: { type: 'string' },
    name: { type: 'string' },
  },
  required: ['kind'],
}

const WORKSPACE_SCHEMA = {
  type: 'object',
  description: 'Optional scheduling metadata used when the Host creates a session: { workspaceId?, cwd? }.',
  additionalProperties: false,
  properties: {
    workspaceId: { type: 'string' },
    cwd: { type: 'string' },
  },
}

const QUESTION_SCHEMA = {
  type: 'object',
  description: 'Optional structured question for a human: { text, options: [{ label, tradeoff }], recommended? }.',
  additionalProperties: false,
  properties: {
    text: { type: 'string', description: 'Question text, 1..4000 characters after trimming.' },
    options: {
      type: 'array',
      description: '1..10 choices. Each option has a short label and a cost/tradeoff.',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          label: { type: 'string', description: 'Short option label, 1..80 characters after trimming.' },
          tradeoff: { type: 'string', description: 'Cost or tradeoff of this option, 1..400 characters after trimming.' },
        },
        required: ['label', 'tradeoff'],
      },
    },
    recommended: { type: 'string', description: 'Optional recommended option label; must match one option.' },
  },
  required: ['text', 'options'],
}

const ARTIFACT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    path: { type: 'string', description: 'Path to an artifact produced by the task.' },
    label: { type: 'string', description: 'Optional human-readable label.' },
  },
  required: ['path'],
}

export function createWorkTools(options = {}) {
  const service = options && typeof options === 'object' ? options.service : undefined
  if (!service || typeof service.getTask !== 'function' || typeof service.claimTask !== 'function') {
    throw new TypeError('createWorkTools requires a WorkBoardService')
  }
  const getAgents = options && typeof options.getAgents === 'function' ? options.getAgents : () => []

  function activeRunId(taskId) {
    const view = service.getTask(taskId)
    const runId = view.task.activeRunId
    if (typeof runId !== 'string' || runId.length === 0) {
      throw new WorkBoardError('invalid_lease', 'task has no active run')
    }
    return runId
  }

  const createTool = {
    name: 'work_create',
    description: 'Create a task on the shared Work Board. The calling session is recorded as createdBy; actor is never an argument.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string', description: 'Task title, 1..200 characters after trimming.' },
        description: { type: 'string', description: 'Task details and acceptance criteria, up to 20000 characters.' },
        priority: { type: 'string', enum: ['low', 'normal', 'high', 'urgent'], description: 'Task priority; defaults to normal.' },
        blockedBy: { type: 'array', items: { type: 'string' }, description: 'Existing task ids that must be done or cancelled before this task can be claimed.' },
        assignee: ASSIGNEE_SCHEMA,
        workspace: WORKSPACE_SCHEMA,
      },
      required: ['title'],
    },
    output: outputDefinition(),
    async execute(args, exec) {
      const actor = actorFromExec(exec)
      const input = requireArgs(args)
      const payload = {}
      for (const key of ['title', 'description', 'priority', 'blockedBy', 'assignee', 'workspace']) {
        if (Object.hasOwn(input, key)) payload[key] = input[key]
      }
      return service.createTask(payload, { actor })
    },
  }

  const listTool = {
    name: 'work_list',
    description: 'List tasks on the shared Work Board, sorted newest first. Returns public task views without lease secrets.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        status: { type: 'string', enum: ['open', 'in_progress', 'review', 'blocked', 'done', 'cancelled'], description: 'Only return tasks in this status.' },
        assigneeId: { type: 'string', description: 'Only return tasks assigned to this assignee id.' },
      },
    },
    output: outputDefinition(),
    async execute(args, exec) {
      actorFromExec(exec)
      const input = requireArgs(args)
      const filter = {}
      if (input.status !== undefined) filter.status = input.status
      if (input.assigneeId !== undefined) filter.assigneeId = input.assigneeId
      return { tasks: service.listTasks(filter) }
    },
  }

  const getTool = {
    name: 'work_get',
    description: 'Read one task with its runs and events. Public run views omit lease secrets.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: { taskId: TASK_ID_PROPERTY },
      required: ['taskId'],
    },
    output: outputDefinition(),
    async execute(args, exec) {
      actorFromExec(exec)
      const input = requireArgs(args)
      return service.getTask(input.taskId)
    },
  }

  const claimTool = {
    name: 'work_claim',
    description: 'Claim an unclaimed open task for the calling session. Requires all dependencies done or cancelled. Returns the task view plus the leaseToken needed by work_heartbeat, work_complete, work_block and work_fail.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        taskId: TASK_ID_PROPERTY,
        leaseMs: LEASE_MS_PROPERTY,
      },
      required: ['taskId'],
    },
    output: outputDefinition(),
    async execute(args, exec) {
      const actor = actorFromExec(exec)
      const input = requireArgs(args)
      const claimOptions = { actor }
      if (input.leaseMs !== undefined) claimOptions.leaseMs = input.leaseMs
      const claimed = service.claimTask(input.taskId, claimOptions)
      await recordRunDeliveryBase({
        service,
        task: claimed.task,
        agents: getAgents(),
        runId: claimed.task.activeRunId,
      })
      return claimed
    },
  }

  const heartbeatTool = {
    name: 'work_heartbeat',
    description: 'Extend the lease of the task active run while working. Requires taskId and the leaseToken from work_claim.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        taskId: TASK_ID_PROPERTY,
        leaseToken: LEASE_TOKEN_PROPERTY,
        leaseMs: LEASE_MS_PROPERTY,
      },
      required: ['taskId', 'leaseToken'],
    },
    output: outputDefinition(),
    async execute(args, exec) {
      actorFromExec(exec)
      const input = requireArgs(args)
      const leaseToken = requireLeaseToken(input)
      const options = { runId: activeRunId(input.taskId), leaseToken }
      if (input.leaseMs !== undefined) options.leaseMs = input.leaseMs
      return service.heartbeatTask(input.taskId, options)
    },
  }

  const completeTool = {
    name: 'work_complete',
    description: 'Complete the task active run with a summary and optional evidence and artifacts. The task moves to review; only a human can accept it.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        taskId: TASK_ID_PROPERTY,
        leaseToken: LEASE_TOKEN_PROPERTY,
        summary: { type: 'string', description: 'Concrete summary of what was done, 1..20000 characters after trimming.' },
        evidence: { type: 'array', items: { type: 'string' }, description: 'Optional evidence entries: non-empty trimmed strings up to 4000 characters each.' },
        artifacts: { type: 'array', items: ARTIFACT_SCHEMA, description: 'Optional artifact paths with labels, at most 100 entries.' },
      },
      required: ['taskId', 'leaseToken', 'summary'],
    },
    output: outputDefinition(),
    async execute(args, exec) {
      actorFromExec(exec)
      const input = requireArgs(args)
      const leaseToken = requireLeaseToken(input)
      const options = { runId: activeRunId(input.taskId), leaseToken, summary: input.summary }
      if (input.evidence !== undefined) options.evidence = input.evidence
      if (input.artifacts !== undefined) options.artifacts = input.artifacts
      return service.completeTask(input.taskId, options)
    },
  }

  const blockTool = {
    name: 'work_block',
    description: 'Stop and ask a human for input. The task moves to blocked and the active lease ends; requires taskId, leaseToken and a reason. Optionally pass a structured question with options and a recommended choice.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        taskId: TASK_ID_PROPERTY,
        leaseToken: LEASE_TOKEN_PROPERTY,
        reason: { type: 'string', description: 'Why the task is blocked, 1..4000 characters after trimming.' },
        question: QUESTION_SCHEMA,
      },
      required: ['taskId', 'leaseToken', 'reason'],
    },
    output: outputDefinition(),
    async execute(args, exec) {
      actorFromExec(exec)
      const input = requireArgs(args)
      const leaseToken = requireLeaseToken(input)
      const options = { runId: activeRunId(input.taskId), leaseToken, reason: input.reason }
      if (input.question !== undefined) options.question = input.question
      return service.blockTask(input.taskId, options)
    },
  }

  const failTool = {
    name: 'work_fail',
    description: 'Report that the current attempt failed. The task returns to open with lastError set; requires taskId, leaseToken and an error message.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        taskId: TASK_ID_PROPERTY,
        leaseToken: LEASE_TOKEN_PROPERTY,
        error: { type: 'string', description: 'What failed, 1..4000 characters after trimming.' },
      },
      required: ['taskId', 'leaseToken', 'error'],
    },
    output: outputDefinition(),
    async execute(args, exec) {
      actorFromExec(exec)
      const input = requireArgs(args)
      const leaseToken = requireLeaseToken(input)
      return service.failTask(input.taskId, { runId: activeRunId(input.taskId), leaseToken, error: input.error })
    },
  }

  const commentTool = {
    name: 'work_comment',
    description: 'Append a comment to a task without changing its status. The calling session is recorded as the comment actor.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        taskId: TASK_ID_PROPERTY,
        body: { type: 'string', description: 'Comment body, 1..4000 characters after trimming.' },
      },
      required: ['taskId', 'body'],
    },
    output: outputDefinition(),
    async execute(args, exec) {
      const actor = actorFromExec(exec)
      const input = requireArgs(args)
      return service.commentTask(input.taskId, { actor, body: input.body })
    },
  }

  return [createTool, listTool, getTool, claimTool, heartbeatTool, completeTool, blockTool, failTool, commentTool]
}

export const __internals = {
  actorFromExec,
  requireArgs,
  requireLeaseToken,
  outputDefinition,
}
