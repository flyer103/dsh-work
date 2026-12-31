export const PROTOCOL_VERSION = '0.1'

export const TASK_STATUSES = Object.freeze(['open', 'in_progress', 'review', 'blocked', 'done', 'cancelled'])

export const RUN_STATUSES = Object.freeze(['running', 'completed', 'blocked', 'failed', 'expired', 'cancelled'])

export const ACTOR_KINDS = Object.freeze(['human', 'agent', 'system'])

export const ASSIGNEE_KINDS = Object.freeze(['unassigned', 'agent', 'session', 'human'])

export const PRIORITIES = Object.freeze(['low', 'normal', 'high', 'urgent'])

export const EVENT_TYPES = Object.freeze([
  'task.created',
  'task.assigned',
  'task.updated',
  'task.commented',
  'task.claimed',
  'run.heartbeat',
  'run.completed',
  'run.blocked',
  'run.failed',
  'run.expired',
  'task.accepted',
  'task.rejected',
  'task.unblocked',
  'task.cancelled',
])

export const RUN_EVENT_TYPES = Object.freeze([
  'task.claimed',
  'run.heartbeat',
  'run.completed',
  'run.blocked',
  'run.failed',
  'run.expired',
])

export const ERROR_CODES = Object.freeze([
  'invalid_input',
  'task_not_found',
  'not_claimable',
  'task_not_ready',
  'invalid_lease',
  'task_not_in_review',
  'task_not_blocked',
  'revision_conflict',
  'forbidden',
  'invalid_state',
])

export const DEFAULT_LEASE_MS = 300000

export const MIN_LEASE_TOKEN_LENGTH = 32

export const LEASE_EXPIRED_ERROR = 'lease expired'

export const DEFAULT_REJECT_REASON = 'changes requested'

export const DEFAULT_CANCEL_REASON = 'cancelled'

export const LEASE_SWEEP_ACTOR = Object.freeze({ kind: 'system', id: 'lease-sweep' })

export const EXPLICIT_TASK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/

export const EXPLICIT_TASK_ID_SOURCE = '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'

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
})
