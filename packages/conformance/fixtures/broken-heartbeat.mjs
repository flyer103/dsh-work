import { createReferenceBoard } from '@flyer103/work-board-protocol'

export function createAdapter() {
  const board = createReferenceBoard()
  return {
    ...board,
    heartbeatTask(taskId, options) {
      const next = { ...(options || {}) }
      delete next.leaseMs
      return board.heartbeatTask(taskId, next)
    },
  }
}
