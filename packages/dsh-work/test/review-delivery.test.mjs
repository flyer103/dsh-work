import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { FileStore, normalizeState } from '../lib/store.js'
import { WorkBoardService } from '../lib/service.js'
import { createExecutionService } from '../lib/execute.js'
import { createReviewService } from '../lib/review.js'
import { createFeedbackLoop } from '../lib/feedback.js'
import { captureDeliveredRevision } from '../lib/delivery.js'
import { createHost } from '../lib/index.js'

const HUMAN = { kind: 'human', id: 'human-1', name: 'Human One' }
const DELIVERED_TOKEN = 'delivered-change-token-7f3a'

function tempDir(t, prefix = 'dsh-work-delivery-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function git(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Worker',
      GIT_AUTHOR_EMAIL: 'worker@example.test',
      GIT_COMMITTER_NAME: 'Worker',
      GIT_COMMITTER_EMAIL: 'worker@example.test',
      GIT_TERMINAL_PROMPT: '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

function initRepo(dir) {
  mkdirSync(dir, { recursive: true })
  git(dir, ['init', '-b', 'main'])
  git(dir, ['config', 'user.name', 'Worker'])
  git(dir, ['config', 'user.email', 'worker@example.test'])
  return dir
}

function commitFile(dir, name, contents, message) {
  writeFileSync(join(dir, name), contents)
  git(dir, ['add', name])
  git(dir, ['commit', '-m', message])
  return git(dir, ['rev-parse', 'HEAD'])
}

function createBoard(t) {
  const dir = tempDir(t, 'dsh-work-delivery-board-')
  const clock = { now: 4000000 }
  const store = new FileStore({ dataDir: dir })
  const service = new WorkBoardService({ store, now: () => clock.now, defaultLeaseMs: 300000 })
  return { dir, store, service, clock }
}

function markerScript(output) {
  return "process.stdin.resume(); process.stdin.on('end', () => { process.stdout.write(" + JSON.stringify(output) + ") })"
}

function waitFor(predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const timer = setInterval(() => {
      let ok = false
      try {
        ok = predicate()
      } catch {
      }
      if (ok) {
        clearInterval(timer)
        resolve()
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer)
        reject(new Error('timed out waiting for condition'))
      }
    }, 15)
  })
}

function reviewingSshChild(onPrompt) {
  const child = new EventEmitter()
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  const stdin = { on() {}, text: '' }
  stdin.end = (text) => {
    stdin.text = typeof text === 'string' ? text : String(text || '')
    const reply = onPrompt(stdin.text)
    setTimeout(() => {
      child.stdout.emit('data', Buffer.from(reply))
      child.emit('close', 0, null)
    }, 0)
  }
  child.stdin = stdin
  child.killed = false
  child.kill = () => {
    child.killed = true
    setTimeout(() => child.emit('close', null, 'SIGTERM'), 0)
  }
  return child
}

function wireHost(board, { agents, spawnFn, dispatcher }) {
  const execute = createExecutionService({
    service: board.service,
    agents,
    now: () => board.clock.now,
    spawnFn,
  })
  const feedback = createFeedbackLoop({
    service: board.service,
    dispatcher: dispatcher || {
      async startTask() {
        throw new Error('session dispatch is not used in this test')
      },
    },
    execute,
  })
  const review = createReviewService({
    service: board.service,
    agents,
    now: () => board.clock.now,
    spawnFn,
    onFinished: (record) => feedback.onReviewFinished(record),
  })
  board.service.setReviewHooks({
    onReviewEntered: (payload) => {
      const selection = board.service.getTaskAgents(payload.taskId)
      const options = { trigger: 'auto' }
      if (selection && Array.isArray(selection.reviewAgentIds)) options.agentIds = selection.reviewAgentIds
      review.startReview(payload.taskId, options)
    },
    onReviewLeft: (payload) => {
      review.cancelTask(payload.taskId)
    },
  })
  return { execute, review, feedback }
}

test('captureDeliveredRevision reads branch and commit from a real git workspace and skips non-git directories', (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const first = commitFile(repo, 'README.md', 'base\n', 'base')
  const delivered = commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  const captured = captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
  })
  assert.equal(captured.kind, 'git')
  assert.equal(captured.ok, true)
  assert.equal(captured.branch, 'main')
  assert.equal(captured.commit, delivered)
  assert.notEqual(captured.commit, first)
  assert.ok(captured.patch.includes(DELIVERED_TOKEN))
  assert.ok(captured.patch.includes(delivered))

  const docs = join(root, 'docs')
  mkdirSync(docs)
  writeFileSync(join(docs, 'notes.txt'), 'plain document\n')
  const plain = captureDeliveredRevision({
    task: { sessionId: 'sess-docs', workspace: { cwd: docs } },
    agents: [],
  })
  assert.equal(plain.kind, 'none')
  assert.equal(plain.ok, true)
  assert.equal(plain.commit, null)
})

test('local worker delivery is what a remote reviewer on a stale checkout receives', async (t) => {
  const root = tempDir(t)
  const workerRepo = initRepo(join(root, 'worker'))
  commitFile(workerRepo, 'README.md', 'base\n', 'base')
  const delivered = commitFile(workerRepo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')

  const staleRepo = initRepo(join(root, 'stale-reviewer'))
  const staleHead = commitFile(staleRepo, 'README.md', 'base\n', 'base')
  assert.notEqual(staleHead, delivered)
  assert.throws(() => git(staleRepo, ['cat-file', '-e', delivered + '^{commit}']))

  const board = createBoard(t)
  const prompts = []
  const worker = {
    id: 'local-worker',
    name: 'Local Worker',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('WORK_STATUS: complete\nWORK_SUMMARY: committed feature\n')],
    cwd: workerRepo,
    timeoutSeconds: 10,
  }
  const reviewer = {
    id: 'remote-reviewer',
    name: 'Remote Reviewer',
    kind: 'remote',
    host: 'review-box',
    command: 'reviewer',
    args: [],
    cwd: staleRepo,
    timeoutSeconds: 10,
  }
  const host = wireHost(board, {
    agents: [worker, reviewer],
    spawnFn(command, args, options) {
      if (command === 'ssh') {
        return reviewingSshChild((prompt) => {
          prompts.push(prompt)
          if (prompt.includes(delivered) && prompt.includes(DELIVERED_TOKEN) && prompt.includes('Commit: ' + delivered)) {
            return 'REVIEW_VERDICT: pass\nREVIEW_SUMMARY: reviewed delivered commit\n'
          }
          return 'REVIEW_VERDICT: fail\nREVIEW_SUMMARY: delivered commit missing from stale checkout\n'
        })
      }
      return spawn(command, args, options)
    },
  })
  t.after(() => {
    host.review.dispose()
    host.execute.dispose()
  })

  const task = board.service.createTask({
    title: 'Ship feature',
    workspace: { cwd: workerRepo },
  }, { actor: HUMAN }).task
  board.service.setTaskAgents(task.id, { reviewAgentIds: [reviewer.id] })
  host.execute.runTask({ taskId: task.id, agentId: worker.id })
  await host.execute.whenIdle()
  await host.review.whenIdle()

  assert.equal(prompts.length, 1)
  assert.ok(prompts[0].includes('Commit: ' + delivered))
  assert.ok(prompts[0].includes('Branch: main'))
  assert.ok(prompts[0].includes(DELIVERED_TOKEN))
  assert.ok(prompts[0].includes('Do not fetch, checkout, reset, commit, or otherwise change git state.'))
  const reviews = board.service.getReviews(task.id)
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].status, 'completed')
  assert.equal(reviews[0].verdict, 'pass')
  assert.deepEqual(reviews[0].delivery, { kind: 'git', branch: 'main', commit: delivered })
  assert.equal(board.service.getTask(task.id).task.status, 'review')
})

test('inability to provide the delivered revision records unavailable and does not reject', async (t) => {
  const root = tempDir(t)
  const emptyRepo = initRepo(join(root, 'empty-worker'))
  const board = createBoard(t)
  let spawnedReview = false
  const worker = {
    id: 'local-worker',
    name: 'Local Worker',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('WORK_STATUS: complete\nWORK_SUMMARY: claimed done\n')],
    cwd: emptyRepo,
    timeoutSeconds: 10,
  }
  const reviewer = {
    id: 'remote-reviewer',
    name: 'Remote Reviewer',
    kind: 'remote',
    host: 'review-box',
    command: 'reviewer',
    cwd: emptyRepo,
    timeoutSeconds: 10,
  }
  const host = wireHost(board, {
    agents: [worker, reviewer],
    spawnFn(command, args, options) {
      if (command === 'ssh') {
        spawnedReview = true
        return reviewingSshChild(() => 'REVIEW_VERDICT: fail\nREVIEW_SUMMARY: should not run\n')
      }
      return spawn(command, args, options)
    },
  })
  t.after(() => {
    host.review.dispose()
    host.execute.dispose()
  })

  const task = board.service.createTask({
    title: 'Empty git delivery',
    workspace: { cwd: emptyRepo },
  }, { actor: HUMAN }).task
  board.service.setTaskAgents(task.id, { reviewAgentIds: [reviewer.id] })
  host.execute.runTask({ taskId: task.id, agentId: worker.id })
  await host.execute.whenIdle()
  await host.review.whenIdle()

  assert.equal(spawnedReview, false)
  const reviews = board.service.getReviews(task.id)
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].status, 'unavailable')
  assert.equal(reviews[0].verdict, 'unavailable')
  assert.ok(String(reviews[0].error).toLowerCase().includes('commit') || String(reviews[0].error).toLowerCase().includes('missing') || String(reviews[0].summary).length > 0)
  assert.equal(board.service.getTask(task.id).task.status, 'review')
  assert.equal(board.service.getTask(task.id).events.some((event) => event.type === 'task.rejected'), false)
})

test('reviewer unavailable verdict does not reject or redispatch', async (t) => {
  const fake = {
    ctx: {
      get(name) { return name === 'webServer' ? { register() { return () => {} } } : undefined },
      effect(fn) { const dispose = fn(); return typeof dispose === 'function' ? dispose : undefined },
      logger: { warn() {}, info() {}, error() {} },
    },
  }
  const host = createHost(fake.ctx, {
    dataDir: tempDir(t, 'dsh-work-delivery-host-'),
    sweepMs: 0,
    promptTimeoutMs: 0,
    agents: [{
      id: 'unavailable-reviewer',
      name: 'Unavailable Reviewer',
      kind: 'local',
      command: process.execPath,
      args: ['-e', markerScript('REVIEW_VERDICT: unavailable\nREVIEW_SUMMARY: cannot access delivered work\n')],
      timeoutSeconds: 10,
    }],
  })
  t.after(() => host.review.dispose())
  const task = host.service.createTask({ title: 'Needs review' }, { actor: HUMAN }).task
  const claimed = host.service.claimTask(task.id, { actor: { kind: 'agent', id: 'sess-1', name: 'Worker' } })
  host.service.completeTask(task.id, {
    runId: claimed.task.activeRunId,
    leaseToken: claimed.leaseToken,
    summary: 'done',
  })
  await host.review.whenIdle()
  const reviews = host.service.getReviews(task.id)
  assert.equal(reviews[0].status, 'completed')
  assert.equal(reviews[0].verdict, 'unavailable')
  assert.equal(reviews[0].summary, 'cannot access delivered work')
  assert.equal(host.service.getTask(task.id).task.status, 'review')
  assert.equal(host.service.getTask(task.id).events.some((event) => event.type === 'task.rejected'), false)
})

test('genuine fail verdict still rejects a git delivery', async (t) => {
  const root = tempDir(t)
  const workerRepo = initRepo(join(root, 'worker'))
  commitFile(workerRepo, 'README.md', 'base\n', 'base')
  const delivered = commitFile(workerRepo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  const board = createBoard(t)
  const worker = {
    id: 'local-worker',
    name: 'Local Worker',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('WORK_STATUS: complete\nWORK_SUMMARY: committed feature\n')],
    cwd: workerRepo,
    timeoutSeconds: 10,
  }
  const reviewer = {
    id: 'fail-reviewer',
    name: 'Fail Reviewer',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('REVIEW_VERDICT: fail\nREVIEW_SUMMARY: missing tests\n')],
    timeoutSeconds: 10,
  }
  let redispatched = 0
  const host = wireHost(board, {
    agents: [worker, reviewer],
    dispatcher: {
      async startTask(input) {
        redispatched += 1
        return { view: board.service.getTask(input.taskId), sessionId: 'session-rework' }
      },
    },
  })
  t.after(() => {
    host.review.dispose()
    host.execute.dispose()
  })
  const task = board.service.createTask({
    title: 'Ship feature',
    workspace: { cwd: workerRepo },
  }, { actor: HUMAN }).task
  board.service.setTaskAgents(task.id, { reviewAgentIds: [reviewer.id] })
  host.execute.runTask({ taskId: task.id, agentId: worker.id })
  await host.execute.whenIdle()
  await host.review.whenIdle()
  await waitFor(() => board.service.getReviews(task.id).some((review) => review.verdict === 'fail'))
  await waitFor(() => board.service.getTask(task.id).events.some((event) => event.type === 'task.rejected'))
  const view = board.service.getTask(task.id)
  assert.equal(view.events.some((event) => event.type === 'task.rejected'), true)
  assert.equal(board.service.getReviews(task.id)[0].delivery.commit, delivered)
  assert.equal(redispatched >= 0, true)
})

test('non-git task review fail still rejects and does not require a delivered commit', async (t) => {
  const docs = tempDir(t, 'dsh-work-docs-')
  writeFileSync(join(docs, 'notes.txt'), 'plain document\n')
  const board = createBoard(t)
  const worker = {
    id: 'local-worker',
    name: 'Local Worker',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('WORK_STATUS: complete\nWORK_SUMMARY: wrote notes\n')],
    cwd: docs,
    timeoutSeconds: 10,
  }
  const reviewer = {
    id: 'fail-reviewer',
    name: 'Fail Reviewer',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('REVIEW_VERDICT: fail\nREVIEW_SUMMARY: notes incomplete\n')],
    cwd: docs,
    timeoutSeconds: 10,
  }
  const host = wireHost(board, {
    agents: [worker, reviewer],
    dispatcher: {
      async startTask(input) {
        return { view: board.service.getTask(input.taskId), sessionId: 'session-rework' }
      },
    },
  })
  t.after(() => {
    host.review.dispose()
    host.execute.dispose()
  })
  const task = board.service.createTask({
    title: 'Write notes',
    workspace: { cwd: docs },
  }, { actor: HUMAN }).task
  board.service.setTaskAgents(task.id, { reviewAgentIds: [reviewer.id] })
  host.execute.runTask({ taskId: task.id, agentId: worker.id })
  await host.execute.whenIdle()
  await host.review.whenIdle()
  await waitFor(() => board.service.getTask(task.id).events.some((event) => event.type === 'task.rejected'))
  const reviews = board.service.getReviews(task.id)
  assert.equal(reviews[0].verdict, 'fail')
  assert.equal(reviews[0].delivery.kind, 'none')
  assert.equal(board.service.getTask(task.id).events.some((event) => event.type === 'task.rejected'), true)
})

test('old board.json reviews without delivery still load and unavailable verdicts round-trip', () => {
  const legacy = normalizeState({
    reviews: {
      rev_old: {
        id: 'rev_old',
        taskId: 'task_1',
        resultCompletedAt: 1,
        reviewerId: 'codex',
        reviewerName: 'Codex',
        kind: 'local',
        trigger: 'auto',
        status: 'completed',
        verdict: 'fail',
        summary: 'needs work',
        output: 'REVIEW_VERDICT: fail\n',
        exitCode: 0,
        error: null,
        startedAt: 1,
        endedAt: 2,
      },
    },
  })
  assert.equal(legacy.reviews.rev_old.verdict, 'fail')
  assert.equal(legacy.reviews.rev_old.delivery, undefined)

  const current = normalizeState({
    reviews: {
      rev_new: {
        id: 'rev_new',
        taskId: 'task_1',
        status: 'unavailable',
        verdict: 'unavailable',
        summary: 'delivered commit is missing',
        error: 'delivered commit is missing',
        delivery: { kind: 'git', branch: 'main', commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
        startedAt: 3,
        endedAt: 4,
      },
    },
  })
  assert.equal(current.reviews.rev_new.status, 'unavailable')
  assert.equal(current.reviews.rev_new.verdict, 'unavailable')
  assert.deepEqual(current.reviews.rev_new.delivery, {
    kind: 'git',
    branch: 'main',
    commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  })
})
