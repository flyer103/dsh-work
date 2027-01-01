import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { FileStore, normalizeState } from '../lib/store.js'
import { WorkBoardService } from '../lib/service.js'
import { createExecutionService } from '../lib/execute.js'
import { createReviewService } from '../lib/review.js'
import { createFeedbackLoop } from '../lib/feedback.js'
import { captureDeliveredRevision, recordRunDeliveryBase } from '../lib/delivery.js'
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

function commitWorkerScript(repo, commits) {
  const steps = commits.map((entry) => {
    return [
      'fs.writeFileSync(' + JSON.stringify(join(repo, entry.file)) + ', ' + JSON.stringify(entry.contents) + ')',
      'execFileSync("git", ["add", ' + JSON.stringify(entry.file) + '], { cwd: ' + JSON.stringify(repo) + ' })',
      'execFileSync("git", ["commit", "-m", ' + JSON.stringify(entry.message) + '], { cwd: ' + JSON.stringify(repo) + ', env: { ...process.env, GIT_AUTHOR_NAME: "Worker", GIT_AUTHOR_EMAIL: "worker@example.test", GIT_COMMITTER_NAME: "Worker", GIT_COMMITTER_EMAIL: "worker@example.test" } })',
    ].join('; ')
  }).join('; ')
  return "const fs = require('node:fs'); const { execFileSync } = require('node:child_process'); process.stdin.resume(); process.stdin.on('end', () => { " + steps + "; process.stdout.write('WORK_STATUS: complete\\nWORK_SUMMARY: committed delivery\\n') })"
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

test('captureDeliveredRevision reads branch and commit from a real git workspace and skips non-git directories', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const first = commitFile(repo, 'README.md', 'base\n', 'base')
  const delivered = commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base: first,
  })
  assert.equal(captured.kind, 'git')
  assert.equal(captured.ok, true)
  assert.equal(captured.branch, 'main')
  assert.equal(captured.commit, delivered)
  assert.equal(captured.base, first)
  assert.notEqual(captured.commit, first)
  assert.ok(captured.patch.includes(DELIVERED_TOKEN))
  assert.ok(captured.patch.includes(first + '..' + delivered) || captured.patch.includes('Delivered commits'))

  const docs = join(root, 'docs')
  mkdirSync(docs)
  writeFileSync(join(docs, 'notes.txt'), 'plain document\n')
  const plain = await captureDeliveredRevision({
    task: { sessionId: 'sess-docs', workspace: { cwd: docs } },
    agents: [],
  })
  assert.equal(plain.kind, 'none')
  assert.equal(plain.ok, true)
  assert.equal(plain.commit, null)
})

test('multi-commit delivery is fully included in the captured range', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  commitFile(repo, 'one.txt', 'first-commit-token-aaa\n', 'first delivery commit')
  const delivered = commitFile(repo, 'two.txt', 'second-commit-token-bbb\n', 'second delivery commit')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base,
  })
  assert.equal(captured.ok, true)
  assert.equal(captured.base, base)
  assert.equal(captured.commit, delivered)
  assert.ok(captured.patch.includes('first-commit-token-aaa'))
  assert.ok(captured.patch.includes('second-commit-token-bbb'))
  assert.ok(captured.patch.includes('first delivery commit'))
  assert.ok(captured.patch.includes('second delivery commit'))
})

test('old run without a recorded base uses merge-base with the upstream default branch', async (t) => {
  const root = tempDir(t)
  const upstream = initRepo(join(root, 'upstream'))
  const base = commitFile(upstream, 'README.md', 'base\n', 'base')
  const repo = join(root, 'worker')
  git(root, ['clone', upstream, repo])
  git(repo, ['config', 'user.name', 'Worker'])
  git(repo, ['config', 'user.email', 'worker@example.test'])
  commitFile(repo, 'one.txt', 'merge-base-token-one\n', 'first after clone')
  const delivered = commitFile(repo, 'two.txt', 'merge-base-token-two\n', 'second after clone')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
  })
  assert.equal(captured.ok, true)
  assert.equal(captured.base, base)
  assert.equal(captured.commit, delivered)
  assert.ok(captured.patch.includes('merge-base-token-one'))
  assert.ok(captured.patch.includes('merge-base-token-two'))
})

test('unresolvable delivery base marks capture unavailable instead of guessing', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  commitFile(repo, 'README.md', 'base\n', 'base')
  commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
  })
  assert.equal(captured.kind, 'git')
  assert.equal(captured.ok, false)
  assert.equal(captured.patch, null)
  assert.ok(String(captured.reason).toLowerCase().includes('delivery base'))
})

test('local worker delivery is what a remote reviewer on a stale checkout receives', async (t) => {
  const root = tempDir(t)
  const workerRepo = initRepo(join(root, 'worker'))
  const runBase = commitFile(workerRepo, 'README.md', 'base\n', 'base')

  const staleRepo = initRepo(join(root, 'stale-reviewer'))
  const staleHead = commitFile(staleRepo, 'README.md', 'base\n', 'base')
  assert.equal(staleHead.length > 0, true)

  const board = createBoard(t)
  const prompts = []
  const worker = {
    id: 'local-worker',
    name: 'Local Worker',
    kind: 'local',
    command: process.execPath,
    args: ['-e', commitWorkerScript(workerRepo, [
      { file: 'one.txt', contents: 'first-commit-token-aaa\n', message: 'first delivery commit' },
      { file: 'feature.txt', contents: DELIVERED_TOKEN + '\n', message: 'deliver feature' },
    ])],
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
          if (prompt.includes(DELIVERED_TOKEN) && prompt.includes('first-commit-token-aaa') && prompt.includes('Commit: ') && prompt.includes('Base: ' + runBase)) {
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

  const delivered = git(workerRepo, ['rev-parse', 'HEAD'])
  assert.notEqual(delivered, runBase)
  assert.throws(() => git(staleRepo, ['cat-file', '-e', delivered + '^{commit}']))
  assert.equal(prompts.length, 1)
  assert.ok(prompts[0].includes('Commit: ' + delivered))
  assert.ok(prompts[0].includes('Base: ' + runBase))
  assert.ok(prompts[0].includes('Branch: main'))
  assert.ok(prompts[0].includes(DELIVERED_TOKEN))
  assert.ok(prompts[0].includes('first-commit-token-aaa'))
  assert.ok(prompts[0].includes('Do not fetch, checkout, reset, commit, or otherwise change git state.'))
  const reviews = board.service.getReviews(task.id)
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].status, 'completed')
  assert.equal(reviews[0].verdict, 'pass')
  assert.deepEqual(reviews[0].delivery, { kind: 'git', branch: 'main', commit: delivered, base: runBase })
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
  const board = createBoard(t)
  const worker = {
    id: 'local-worker',
    name: 'Local Worker',
    kind: 'local',
    command: process.execPath,
    args: ['-e', commitWorkerScript(workerRepo, [
      { file: 'feature.txt', contents: DELIVERED_TOKEN + '\n', message: 'deliver feature' },
    ])],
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
  const delivered = git(workerRepo, ['rev-parse', 'HEAD'])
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

  const withBase = normalizeState({
    runs: {
      run_old: {
        id: 'run_old',
        taskId: 'task_1',
        status: 'completed',
        actor: { kind: 'agent', id: 'agent:local-worker' },
        sessionId: 'agent:local-worker',
        startedAt: 1,
        leaseExpiresAt: 2,
        heartbeatAt: 1,
      },
      run_new: {
        id: 'run_new',
        taskId: 'task_1',
        status: 'completed',
        actor: { kind: 'agent', id: 'agent:local-worker' },
        sessionId: 'agent:local-worker',
        startedAt: 3,
        leaseExpiresAt: 4,
        heartbeatAt: 3,
        deliveryBase: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      },
    },
  })
  assert.equal(withBase.runs.run_old.deliveryBase, undefined)
  assert.equal(withBase.runs.run_new.deliveryBase, 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')
})

test('review start returns running records before async capture finishes', async (t) => {
  const board = createBoard(t)
  const { task } = (() => {
    const created = board.service.createTask({ title: 'Needs review' }, { actor: HUMAN }).task
    const claimed = board.service.claimTask(created.id, { actor: { kind: 'agent', id: 'sess-1', name: 'Worker' } })
    board.service.completeTask(created.id, {
      runId: claimed.task.activeRunId,
      leaseToken: claimed.leaseToken,
      summary: 'done',
    })
    return { task: created }
  })()
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const review = createReviewService({
    service: board.service,
    agents: [{
      id: 'slow-capture',
      name: 'Slow Capture',
      kind: 'local',
      command: process.execPath,
      args: ['-e', markerScript('REVIEW_VERDICT: pass\nREVIEW_SUMMARY: ok\n')],
      timeoutSeconds: 10,
    }],
    now: () => board.clock.now,
    captureDelivery: async () => {
      await gate
      return { kind: 'none', ok: true, branch: null, commit: null, patch: null }
    },
  })
  t.after(() => review.dispose())
  const records = review.startReview(task.id, { trigger: 'manual' })
  assert.equal(records.length, 1)
  assert.equal(records[0].status, 'running')
  assert.equal(board.service.getReviews(task.id)[0].status, 'running')
  release()
  await review.whenIdle()
  assert.equal(board.service.getReviews(task.id)[0].status, 'completed')
})

test('old reviewing run without a recorded base falls back to merge-base', async (t) => {
  const root = tempDir(t)
  const upstream = initRepo(join(root, 'upstream'))
  const base = commitFile(upstream, 'README.md', 'base\n', 'base')
  const repo = join(root, 'worker')
  git(root, ['clone', upstream, repo])
  git(repo, ['config', 'user.name', 'Worker'])
  git(repo, ['config', 'user.email', 'worker@example.test'])
  commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  const board = createBoard(t)
  const prompts = []
  const reviewer = {
    id: 'local-reviewer',
    name: 'Local Reviewer',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('REVIEW_VERDICT: pass\nREVIEW_SUMMARY: saw range\n')],
    timeoutSeconds: 10,
  }
  const review = createReviewService({
    service: board.service,
    agents: [reviewer],
    now: () => board.clock.now,
    spawnFn(command, args, options) {
      const child = reviewingSshChild((prompt) => {
        prompts.push(prompt)
        return 'REVIEW_VERDICT: pass\nREVIEW_SUMMARY: saw range\n'
      })
      return child
    },
  })
  t.after(() => review.dispose())
  const task = board.service.createTask({
    title: 'Legacy delivery',
    workspace: { cwd: repo },
  }, { actor: HUMAN }).task
  const claimed = board.service.claimTask(task.id, { actor: { kind: 'agent', id: 'agent:local-worker', name: 'Worker' } })
  board.service.completeTask(task.id, {
    runId: claimed.task.activeRunId,
    leaseToken: claimed.leaseToken,
    summary: 'done',
  })
  review.startReview(task.id, { trigger: 'manual' })
  await review.whenIdle()
  assert.equal(prompts.length, 1)
  assert.ok(prompts[0].includes('Base: ' + base))
  assert.ok(prompts[0].includes(DELIVERED_TOKEN))
  assert.equal(board.service.getReviews(task.id)[0].status, 'completed')
  assert.equal(board.service.getReviews(task.id)[0].delivery.base, base)
})

test('unresolvable base on an old run records unavailable and does not reject', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  commitFile(repo, 'README.md', 'base\n', 'base')
  commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  const board = createBoard(t)
  let spawnedReview = false
  const reviewer = {
    id: 'local-reviewer',
    name: 'Local Reviewer',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('REVIEW_VERDICT: fail\nREVIEW_SUMMARY: should not run\n')],
    timeoutSeconds: 10,
  }
  const review = createReviewService({
    service: board.service,
    agents: [reviewer],
    now: () => board.clock.now,
    spawnFn() {
      spawnedReview = true
      throw new Error('reviewer should not spawn')
    },
  })
  t.after(() => review.dispose())
  const task = board.service.createTask({
    title: 'No base',
    workspace: { cwd: repo },
  }, { actor: HUMAN }).task
  const claimed = board.service.claimTask(task.id, { actor: { kind: 'agent', id: 'agent:local-worker', name: 'Worker' } })
  board.service.completeTask(task.id, {
    runId: claimed.task.activeRunId,
    leaseToken: claimed.leaseToken,
    summary: 'done',
  })
  review.startReview(task.id, { trigger: 'manual' })
  await review.whenIdle()
  assert.equal(spawnedReview, false)
  const reviews = board.service.getReviews(task.id)
  assert.equal(reviews[0].status, 'unavailable')
  assert.equal(reviews[0].verdict, 'unavailable')
  assert.ok(String(reviews[0].error).toLowerCase().includes('delivery base'))
  assert.equal(board.service.getTask(task.id).task.status, 'review')
  assert.equal(board.service.getTask(task.id).events.some((event) => event.type === 'task.rejected'), false)
})

test('rework keeps the original delivery base so review still sees the first commits', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const originalBase = commitFile(repo, 'README.md', 'base\n', 'base')
  const board = createBoard(t)
  const task = board.service.createTask({ title: 'Rework feature', workspace: { cwd: repo } }, { actor: HUMAN }).task
  const first = board.service.claimTask(task.id, { actor: { kind: 'agent', id: 'agent:local-worker', name: 'Worker' } })
  await recordRunDeliveryBase({ service: board.service, task: first.task, agents: [], runId: first.task.activeRunId })
  commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  board.service.completeTask(task.id, { runId: first.task.activeRunId, leaseToken: first.leaseToken, summary: 'feature' })
  board.service.rejectTask(task.id, { actor: HUMAN, reason: 'needs a fix' })
  const second = board.service.claimTask(task.id, { actor: { kind: 'agent', id: 'agent:local-worker', name: 'Worker' } })
  await recordRunDeliveryBase({ service: board.service, task: second.task, agents: [], runId: second.task.activeRunId })
  commitFile(repo, 'fix.txt', 'rework-fix-token\n', 'fix review')
  board.service.completeTask(task.id, { runId: second.task.activeRunId, leaseToken: second.leaseToken, summary: 'fixed' })
  assert.equal(board.service.getRunDeliveryBase(task.id), originalBase)
  const captured = await captureDeliveredRevision({
    task: board.service.getTask(task.id).task,
    agents: [],
    base: board.service.getRunDeliveryBase(task.id),
  })
  assert.equal(captured.ok, true)
  assert.equal(captured.base, originalBase)
  assert.ok(captured.patch.includes(DELIVERED_TOKEN))
  assert.ok(captured.patch.includes('rework-fix-token'))
})

test('block resume deliver keeps the original base and is not an empty diff', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const originalBase = commitFile(repo, 'README.md', 'base\n', 'base')
  const board = createBoard(t)
  const task = board.service.createTask({ title: 'Blocked feature', workspace: { cwd: repo } }, { actor: HUMAN }).task
  const first = board.service.claimTask(task.id, { actor: { kind: 'agent', id: 'sess-block', name: 'Worker' } })
  await recordRunDeliveryBase({ service: board.service, task: first.task, agents: [], runId: first.task.activeRunId })
  commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  board.service.blockTask(task.id, { runId: first.task.activeRunId, leaseToken: first.leaseToken, reason: 'need input' })
  board.service.unblockTask(task.id, { actor: HUMAN })
  const second = board.service.claimTask(task.id, { actor: { kind: 'agent', id: 'sess-block', name: 'Worker' } })
  await recordRunDeliveryBase({ service: board.service, task: second.task, agents: [], runId: second.task.activeRunId })
  board.service.completeTask(task.id, { runId: second.task.activeRunId, leaseToken: second.leaseToken, summary: 'delivered after resume' })
  assert.equal(board.service.getRunDeliveryBase(task.id), originalBase)
  const captured = await captureDeliveredRevision({
    task: board.service.getTask(task.id).task,
    agents: [],
    base: board.service.getRunDeliveryBase(task.id),
  })
  assert.equal(captured.ok, true)
  assert.ok(captured.patch.includes(DELIVERED_TOKEN))
})

test('empty base..HEAD with no uncommitted changes still captures a reviewable marker', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const head = commitFile(repo, 'README.md', 'base\n', 'base')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base: head,
  })
  assert.equal(captured.ok, true)
  assert.equal(captured.noCodeChanges, true)
  assert.ok(captured.patch.includes('No code changes in this delivery (base..HEAD empty, no uncommitted or untracked changes)'))
})

test('empty git delivery still runs review with the no-code-changes marker', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const head = commitFile(repo, 'README.md', 'base\n', 'base')
  const board = createBoard(t)
  const prompts = []
  const reviewer = {
    id: 'local-reviewer',
    name: 'Local Reviewer',
    kind: 'local',
    command: process.execPath,
    args: ['-e', markerScript('REVIEW_VERDICT: pass\nREVIEW_SUMMARY: judged the textual result\n')],
    timeoutSeconds: 10,
  }
  const review = createReviewService({
    service: board.service,
    agents: [reviewer],
    now: () => board.clock.now,
    spawnFn() {
      return reviewingSshChild((prompt) => {
        prompts.push(prompt)
        return 'REVIEW_VERDICT: pass\nREVIEW_SUMMARY: judged the textual result\n'
      })
    },
  })
  t.after(() => review.dispose())
  const task = board.service.createTask({
    title: 'Verify the notes',
    description: 'Confirm the research notes are complete.',
    workspace: { cwd: repo },
  }, { actor: HUMAN }).task
  const claimed = board.service.claimTask(task.id, { actor: { kind: 'agent', id: 'agent:local-worker', name: 'Worker' } })
  board.service.setRunDeliveryBase(claimed.task.activeRunId, head)
  board.service.completeTask(task.id, {
    runId: claimed.task.activeRunId,
    leaseToken: claimed.leaseToken,
    summary: 'Research notes verified; no code changes.',
  })
  review.startReview(task.id, { trigger: 'manual' })
  await review.whenIdle()
  assert.equal(prompts.length, 1)
  assert.ok(prompts[0].includes('No code changes in this delivery (base..HEAD empty, no uncommitted or untracked changes)'))
  assert.equal(board.service.getReviews(task.id)[0].status, 'completed')
  assert.equal(board.service.getReviews(task.id)[0].verdict, 'pass')
  assert.equal(board.service.getTask(task.id).task.status, 'review')
})

test('uncommitted capture failure marks the delivery unavailable', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  writeFileSync(join(repo, 'dirty.txt'), 'uncommitted\n')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base,
    async runLocalGit(cwd, args) {
      if (args.includes('status') || (args[0] === 'diff' && args.includes('HEAD') && !args.includes('--stat'))) {
        const error = new Error('git status timed out')
        error.code = 'ETIMEDOUT'
        throw error
      }
      return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    },
  })
  assert.equal(captured.ok, false)
  assert.equal(captured.patch, null)
  assert.ok(String(captured.reason).length > 0)
})

test('git probe timeout in a subdirectory is unavailable rather than non-git', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  const subdir = join(repo, 'pkg')
  mkdirSync(subdir)
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'sess-sub', workspace: { cwd: subdir } },
    agents: [],
    base,
    async runLocalGit() {
      const error = new Error('git rev-parse timed out')
      error.code = 'ETIMEDOUT'
      throw error
    },
  })
  assert.equal(captured.kind, 'git')
  assert.equal(captured.ok, false)
  assert.ok(String(captured.reason).toLowerCase().includes('timed out') || String(captured.reason).toLowerCase().includes('could not read'))
})

test('deleted git workspace with a recorded base is unavailable and does not reject', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  commitFile(repo, 'feature.txt', DELIVERED_TOKEN + '\n', 'deliver feature')
  const board = createBoard(t)
  let spawnedReview = false
  const review = createReviewService({
    service: board.service,
    agents: [{
      id: 'local-reviewer',
      name: 'Local Reviewer',
      kind: 'local',
      command: process.execPath,
      args: ['-e', markerScript('REVIEW_VERDICT: fail\nREVIEW_SUMMARY: should not run\n')],
      timeoutSeconds: 10,
    }],
    now: () => board.clock.now,
    spawnFn() {
      spawnedReview = true
      throw new Error('reviewer should not spawn')
    },
  })
  t.after(() => review.dispose())
  const task = board.service.createTask({ title: 'Deleted repo', workspace: { cwd: repo } }, { actor: HUMAN }).task
  const claimed = board.service.claimTask(task.id, { actor: { kind: 'agent', id: 'agent:local-worker', name: 'Worker' } })
  board.service.setRunDeliveryBase(claimed.task.activeRunId, base)
  board.service.completeTask(task.id, { runId: claimed.task.activeRunId, leaseToken: claimed.leaseToken, summary: 'done' })
  rmSync(repo, { recursive: true, force: true })
  review.startReview(task.id, { trigger: 'manual' })
  await review.whenIdle()
  assert.equal(spawnedReview, false)
  const reviews = board.service.getReviews(task.id)
  assert.equal(reviews[0].status, 'unavailable')
  assert.equal(reviews[0].verdict, 'unavailable')
  assert.equal(board.service.getTask(task.id).task.status, 'review')
  assert.equal(board.service.getTask(task.id).events.some((event) => event.type === 'task.rejected'), false)
})

test('untracked-only delivery is captured even when status hides untracked files', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  git(repo, ['config', 'status.showUntrackedFiles', 'no'])
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  mkdirSync(join(repo, 'notes'))
  writeFileSync(join(repo, 'notes', 'only-untracked.txt'), 'untracked-only-token\n')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base,
  })
  assert.equal(captured.ok, true)
  assert.equal(captured.noCodeChanges, false)
  assert.equal(captured.patch.includes('No code changes in this delivery'), false)
  assert.ok(captured.patch.includes('notes/only-untracked.txt'))
  assert.ok(captured.patch.includes('untracked-only-token'))
  assert.equal(captured.patch.includes('- notes (directory'), false)
})

test('untracked files are listed in the delivered patch', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  writeFileSync(join(repo, 'notes.txt'), 'untracked-note-token\n')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base,
  })
  assert.equal(captured.ok, true)
  assert.ok(captured.patch.includes('notes.txt'))
  assert.ok(captured.patch.includes('untracked-note-token'))
})

test('untracked symlink content is not attached to the review patch', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  const secret = join(root, 'outside-secret.txt')
  writeFileSync(secret, 'outside-secret-token-do-not-leak\n')
  symlinkSync(secret, join(repo, 'leak.txt'))
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base,
  })
  assert.equal(captured.ok, true)
  assert.ok(captured.patch.includes('leak.txt'))
  assert.ok(captured.patch.includes('symlink'))
  assert.equal(captured.patch.includes('outside-secret-token-do-not-leak'), false)
})

test('untracked files are read from the repo root when cwd is a subdirectory', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  const subdir = join(repo, 'pkg')
  mkdirSync(subdir)
  writeFileSync(join(repo, 'root-note.txt'), 'subdir-cwd-untracked-token\n')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'sess-sub', workspace: { cwd: subdir } },
    agents: [],
    base,
  })
  assert.equal(captured.ok, true)
  assert.ok(captured.patch.includes('root-note.txt'))
  assert.ok(captured.patch.includes('subdir-cwd-untracked-token'))
})

test('untracked Chinese filenames are listed under default quotePath', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  git(repo, ['config', 'core.quotePath', 'true'])
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  writeFileSync(join(repo, '笔记.txt'), 'chinese-untracked-token\n')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base,
  })
  assert.equal(captured.ok, true)
  assert.ok(captured.patch.includes('笔记.txt'))
  assert.ok(captured.patch.includes('chinese-untracked-token'))
})

test('untracked filenames containing arrow text are read as literal names', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  writeFileSync(join(repo, 'notes -> copy.txt'), 'arrow-untracked-token\n')
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base,
  })
  assert.equal(captured.ok, true)
  assert.ok(captured.patch.includes('notes -> copy.txt'))
  assert.ok(captured.patch.includes('arrow-untracked-token'))
})

test('one unreadable untracked file does not fail the whole delivery capture', async (t) => {
  const root = tempDir(t)
  const repo = initRepo(join(root, 'worker'))
  const base = commitFile(repo, 'README.md', 'base\n', 'base')
  writeFileSync(join(repo, 'good.txt'), 'good-untracked-token\n')
  symlinkSync(join(repo, 'missing-target.txt'), join(repo, 'dangling.txt'))
  const captured = await captureDeliveredRevision({
    task: { sessionId: 'agent:local-worker', workspace: { cwd: repo } },
    agents: [{ id: 'local-worker', kind: 'local', cwd: repo }],
    base,
  })
  assert.equal(captured.ok, true)
  assert.ok(captured.patch.includes('good-untracked-token'))
  assert.ok(captured.patch.includes('dangling.txt'))
  assert.ok(captured.patch.includes('symlink'))
})
