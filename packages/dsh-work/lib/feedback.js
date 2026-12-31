import { WorkBoardError, errorMessage } from './errors.js'

export const MAX_ATTEMPTS = 3
export const ATTEMPT_CAP_REASON = 'Automatic rework stopped after 3 attempts. A human must decide whether to retry, reassign, or cancel.'

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function fail(code, message) {
  throw new WorkBoardError(code, message)
}

function latestBlockedRun(view) {
  const runs = Array.isArray(view && view.runs) ? view.runs : []
  for (let index = runs.length - 1; index >= 0; index -= 1) {
    if (runs[index] && runs[index].status === 'blocked') return runs[index]
  }
  return null
}

function formatAnswerComment({ option, text, question }) {
  const parts = ['Human answer']
  if (question && isNonEmptyString(question.text)) parts.push('Question: ' + question.text.trim())
  if (isNonEmptyString(option)) parts.push('Selected option: ' + option.trim())
  if (isNonEmptyString(text)) parts.push('Answer: ' + text.trim())
  return parts.join('\n').slice(0, 4000)
}

function formatAnswerFeedback({ option, text, question, reason }) {
  const lines = ['The human answered the blocked task and asked you to continue.']
  if (question && isNonEmptyString(question.text)) {
    lines.push('Question: ' + question.text.trim())
    if (Array.isArray(question.options)) {
      for (const optionEntry of question.options) {
        if (!optionEntry || !isNonEmptyString(optionEntry.label)) continue
        lines.push('- ' + optionEntry.label.trim() + (isNonEmptyString(optionEntry.tradeoff) ? ': ' + optionEntry.tradeoff.trim() : ''))
      }
    }
    if (isNonEmptyString(question.recommended)) lines.push('Recommended: ' + question.recommended.trim())
  } else if (isNonEmptyString(reason)) {
    lines.push('Block reason: ' + reason.trim())
  }
  if (isNonEmptyString(option)) lines.push('Selected option: ' + option.trim())
  if (isNonEmptyString(text)) lines.push('Answer: ' + text.trim())
  return lines.join('\n')
}

function formatRejectFeedback(reason, result) {
  const lines = [
    'A human rejected the previous result. Rework the task using this feedback.',
    'Rejection reason: ' + (isNonEmptyString(reason) ? reason.trim() : 'changes requested'),
  ]
  if (result && isNonEmptyString(result.summary)) lines.push('Previous result summary: ' + result.summary.trim())
  return lines.join('\n')
}

function formatReviewFeedback(review) {
  const lines = [
    'An agent review failed. Rework the task using the reviewer output. Reviews remain advisory for human acceptance.',
    'Reviewer: ' + String((review && (review.reviewerName || review.reviewerId)) || 'reviewer'),
    'Review summary: ' + (review && isNonEmptyString(review.summary) ? review.summary.trim() : '(no summary)'),
    'Review output:',
    review && isNonEmptyString(review.output) ? review.output.trim() : '(no output)',
  ]
  return lines.join('\n')
}

export function createFeedbackLoop(options = {}) {
  const opts = isPlainObject(options) ? options : {}
  const service = opts.service
  const dispatcher = opts.dispatcher
  if (!service || typeof service.getTask !== 'function') throw new TypeError('createFeedbackLoop requires a WorkBoardService')
  if (!dispatcher || typeof dispatcher.startTask !== 'function') throw new TypeError('createFeedbackLoop requires a dispatcher')
  const execute = opts.execute
  const humanActor = typeof opts.humanActor === 'function' ? opts.humanActor : () => ({ kind: 'human', id: 'local-owner', name: 'Owner' })
  const maxAttempts = typeof opts.maxAttempts === 'number' && Number.isInteger(opts.maxAttempts) && opts.maxAttempts > 0
    ? opts.maxAttempts
    : MAX_ATTEMPTS

  function actor() {
    return humanActor()
  }

  async function redispatch(taskId, feedback) {
    const view = service.getTask(taskId)
    const task = view.task
    if (task.status !== 'open') return { view, redispatched: false }
    if (task.attempts >= maxAttempts) {
      const held = service.holdTask(taskId, { actor: actor(), reason: ATTEMPT_CAP_REASON })
      return { view: held, redispatched: false, capped: true }
    }
    const sessionId = typeof task.sessionId === 'string' ? task.sessionId : ''
    if (sessionId.startsWith('agent:') && execute && typeof execute.runTask === 'function') {
      const agentId = sessionId.slice('agent:'.length)
      try {
        const result = execute.runTask({ taskId, agentId, feedback })
        return { view: result.view, execution: result.execution, redispatched: true }
      } catch {
      }
    }
    if (sessionId && !sessionId.startsWith('agent:')) {
      try {
        const result = await dispatcher.startTask({
          taskId,
          target: 'session',
          sessionId,
          feedback,
        })
        return { view: result.view, sessionId: result.sessionId, redispatched: true }
      } catch (error) {
        const code = error && error.code
        if (code !== 'prompt_failed' && code !== 'session_unavailable' && code !== 'not_claimable' && code !== 'session_create_failed') {
          throw error
        }
      }
    }
    try {
      const result = await dispatcher.startTask({
        taskId,
        target: 'new-session',
        feedback,
      })
      return { view: result.view, sessionId: result.sessionId, redispatched: true, fallback: true }
    } catch (error) {
      return { view: service.getTask(taskId), redispatched: false, error: errorMessage(error) }
    }
  }

  async function answerAndResume(input = {}) {
    if (!isPlainObject(input)) fail('invalid_input', 'answer input must be a plain object')
    if (!isNonEmptyString(input.taskId)) fail('invalid_input', 'taskId must be a non-empty string')
    const option = typeof input.option === 'string' ? input.option.trim() : ''
    const text = typeof input.text === 'string' ? input.text.trim() : (typeof input.answer === 'string' ? input.answer.trim() : '')
    if (!option && !text) fail('invalid_input', 'an option or answer text is required')
    const view = service.getTask(input.taskId)
    if (view.task.status !== 'blocked') fail('task_not_blocked', 'task is ' + view.task.status + ', not blocked')
    const blockedRun = latestBlockedRun(view)
    const question = blockedRun && blockedRun.question ? blockedRun.question : null
    if (option && question && Array.isArray(question.options) && !question.options.some((entry) => entry && entry.label === option)) {
      fail('invalid_input', 'option must match one of the blocked question labels')
    }
    const comment = formatAnswerComment({ option, text, question })
    service.commentTask(input.taskId, { actor: actor(), body: comment })
    if (view.task.attempts >= maxAttempts) {
      const held = service.getTask(input.taskId)
      if (held.task.status === 'blocked') {
        service.commentTask(input.taskId, { actor: actor(), body: ATTEMPT_CAP_REASON })
      }
      return { view: service.getTask(input.taskId), redispatched: false, capped: true }
    }
    service.unblockTask(input.taskId, { actor: actor(), expectedRevision: input.expectedRevision })
    const feedback = formatAnswerFeedback({
      option,
      text,
      question,
      reason: blockedRun && blockedRun.reason,
    })
    return redispatch(input.taskId, feedback)
  }

  async function afterReject(taskId, reason) {
    const view = service.getTask(taskId)
    const result = view.task.result
    const rejectReason = isNonEmptyString(reason) ? reason.trim() : (result && result.rejectionReason) || 'changes requested'
    return redispatch(taskId, formatRejectFeedback(rejectReason, result))
  }

  async function onReviewFinished(record) {
    if (!record || record.status !== 'completed' || record.verdict !== 'fail') {
      return { changed: false }
    }
    let view
    try {
      view = service.getTask(record.taskId)
    } catch {
      return { changed: false }
    }
    if (view.task.status !== 'review') return { changed: false }
    if (!view.task.result || view.task.result.completedAt !== record.resultCompletedAt) return { changed: false }
    const reason = ('agent review failed: ' + (isNonEmptyString(record.summary) ? record.summary.trim() : 'review verdict fail')).slice(0, 4000)
    service.rejectTask(record.taskId, { actor: actor(), reason })
    const resumed = await redispatch(record.taskId, formatReviewFeedback(record))
    return { changed: true, ...resumed }
  }

  return { answerAndResume, afterReject, onReviewFinished, redispatch, maxAttempts }
}
