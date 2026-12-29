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
  'session_unavailable',
  'session_create_failed',
  'prompt_failed',
])

export class WorkBoardError extends Error {
  constructor(code, message, details) {
    super(typeof message === 'string' && message.length > 0 ? message : code)
    this.name = 'WorkBoardError'
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export const BoardError = WorkBoardError

export function isWorkBoardError(error) {
  return error instanceof WorkBoardError || (error !== null && typeof error === 'object' && typeof error.code === 'string')
}

export function errorMessage(error) {
  const text = error instanceof Error ? error.message : String(error ?? '')
  if (text.length === 0) return 'unknown error'
  return text.length > 500 ? text.slice(0, 499) + '…' : text
}
