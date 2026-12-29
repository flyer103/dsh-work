export class WorkBoardError extends Error {
  constructor(code, message, details) {
    super(message ?? code)
    this.name = 'WorkBoardError'
    this.code = code
    if (details !== undefined) this.details = details
  }
}

export function isWorkBoardError(value) {
  return value instanceof WorkBoardError ||
    (value !== null && typeof value === 'object' && typeof value.code === 'string')
}

export function errorMessageFromValidation(errors) {
  if (!Array.isArray(errors) || errors.length === 0) return 'invalid input'
  return errors
    .map((item) => (item && item.path ? `${item.path}: ${item.message}` : item && item.message ? item.message : String(item)))
    .join('; ')
}
