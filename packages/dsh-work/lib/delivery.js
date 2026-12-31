import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export const DELIVERY_PATCH_MAX = 200000
export const DELIVERY_GIT_TIMEOUT_MS = 15000
export const DELIVERY_SSH_TIMEOUT_MS = 20000

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function quotePosix(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'"
}

function trimOutput(value) {
  return typeof value === 'string' ? value.replace(/\s+$/g, '') : ''
}

function gitEnv() {
  return { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' }
}

function classifyGitFailure(error, fallback) {
  const code = error && error.code
  if (code === 'ENOBUFS' || code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
    return { ok: false, tooLarge: true, reason: 'delivered diff is too large to attach (' + DELIVERY_PATCH_MAX + ' character limit)' }
  }
  const stderr = error && typeof error.stderr === 'string' ? error.stderr.trim() : ''
  const message = stderr || (error && error.message) || fallback
  return { ok: false, reason: String(message).slice(0, 400) }
}

export function resolveExecutorWorkspace(task, agents) {
  const list = Array.isArray(agents) ? agents : []
  const sessionId = task && typeof task.sessionId === 'string' ? task.sessionId : ''
  if (sessionId.startsWith('agent:')) {
    const agentId = sessionId.slice('agent:'.length)
    const agent = list.find((entry) => entry && entry.id === agentId)
    if (agent) {
      if (agent.kind === 'remote') {
        return {
          source: 'remote-agent',
          kind: 'remote',
          cwd: isNonEmptyString(agent.cwd) ? agent.cwd.trim() : '',
          agent,
        }
      }
      const cwd = isNonEmptyString(agent.cwd)
        ? agent.cwd.trim()
        : (task && task.workspace && isNonEmptyString(task.workspace.cwd) ? task.workspace.cwd.trim() : '')
      return { source: 'local-agent', kind: 'local', cwd, agent }
    }
  }
  const cwd = task && task.workspace && isNonEmptyString(task.workspace.cwd) ? task.workspace.cwd.trim() : ''
  return { source: 'workspace', kind: 'local', cwd, agent: null }
}

function runLocalGit(cwd, args, options = {}) {
  const timeout = typeof options.timeout === 'number' ? options.timeout : DELIVERY_GIT_TIMEOUT_MS
  const maxBuffer = typeof options.maxBuffer === 'number' ? options.maxBuffer : DELIVERY_PATCH_MAX + 65536
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    timeout,
    maxBuffer,
    env: gitEnv(),
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function runRemoteGit(agent, cwd, args, options = {}) {
  const timeout = typeof options.timeout === 'number' ? options.timeout : DELIVERY_SSH_TIMEOUT_MS
  const maxBuffer = typeof options.maxBuffer === 'number' ? options.maxBuffer : DELIVERY_PATCH_MAX + 65536
  const gitCommand = ['git', '-C', quotePosix(cwd), ...args.map((arg) => quotePosix(arg))].join(' ')
  const sshArgs = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10']
  if (agent.port !== undefined) sshArgs.push('-p', String(agent.port))
  sshArgs.push('--', agent.user ? agent.user + '@' + agent.host : agent.host, gitCommand)
  return execFileSync('ssh', sshArgs, {
    encoding: 'utf8',
    timeout,
    maxBuffer,
    env: gitEnv(),
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function makeRunner(source, runners) {
  if (source.kind === 'remote') {
    if (typeof runners.runRemoteGit === 'function') {
      return (args, options) => runners.runRemoteGit(source.agent, source.cwd, args, options)
    }
    return (args, options) => runRemoteGit(source.agent, source.cwd, args, options)
  }
  if (typeof runners.runLocalGit === 'function') {
    return (args, options) => runners.runLocalGit(source.cwd, args, options)
  }
  return (args, options) => runLocalGit(source.cwd, args, options)
}

function probeGit(source, runners) {
  if (!source.cwd) return { git: false }
  if (source.kind !== 'remote' && !existsSync(source.cwd)) return { git: false }
  const run = makeRunner(source, runners)
  try {
    const inside = trimOutput(run(['rev-parse', '--is-inside-work-tree']))
    return { git: inside === 'true', run }
  } catch (error) {
    if (source.kind === 'remote') {
      const classified = classifyGitFailure(error, 'could not read the executor workspace on the remote host')
      if (classified.tooLarge) return { git: true, run, error: classified.reason }
      const text = classified.reason.toLowerCase()
      if (text.includes('not a git repository') || text.includes('not a git repo')) return { git: false }
      return { git: true, run, error: 'could not read the executor git workspace: ' + classified.reason }
    }
    try {
      if (existsSync(source.cwd) && (existsSync(source.cwd + '/.git') || existsSync(source.cwd + '/.git/HEAD'))) {
        return { git: true, run, error: classifyGitFailure(error, 'git rev-parse failed').reason }
      }
    } catch {
    }
    return { git: false }
  }
}

function capturePatch(run, commit) {
  const show = run(['show', '--no-color', '--pretty=fuller', '--stat', '--patch', commit], {
    maxBuffer: DELIVERY_PATCH_MAX + 65536,
  })
  let extra = ''
  try {
    const dirty = trimOutput(run(['status', '--porcelain']))
    if (dirty.length > 0) {
      extra = '\n\nUncommitted changes in the executor workspace (git diff HEAD):\n' + run(['diff', '--no-color', 'HEAD'], {
        maxBuffer: DELIVERY_PATCH_MAX + 65536,
      })
    }
  } catch (error) {
    const classified = classifyGitFailure(error, 'could not read uncommitted changes')
    if (classified.tooLarge) throw error
  }
  return trimOutput(show) + extra
}

export function captureDeliveredRevision(input = {}) {
  const opts = isPlainObject(input) ? input : {}
  const task = opts.task
  const agents = opts.agents
  const runners = {
    runLocalGit: opts.runLocalGit,
    runRemoteGit: opts.runRemoteGit,
  }
  const source = resolveExecutorWorkspace(task, agents)
  const none = {
    kind: 'none',
    ok: true,
    branch: null,
    commit: null,
    patch: null,
    reason: null,
    cwd: source.cwd || null,
  }
  if (!source.cwd) return none
  if (source.kind === 'remote' && (!source.agent || !isNonEmptyString(source.agent.host))) {
    return {
      kind: 'git',
      ok: false,
      branch: null,
      commit: null,
      patch: null,
      reason: 'remote executor is missing SSH host details, so the delivered revision cannot be read',
      cwd: source.cwd,
    }
  }
  const probed = probeGit(source, runners)
  if (!probed.git) return none
  if (probed.error) {
    return {
      kind: 'git',
      ok: false,
      branch: null,
      commit: null,
      patch: null,
      reason: probed.error,
      cwd: source.cwd,
    }
  }
  const run = probed.run
  let commit
  let branch
  try {
    commit = trimOutput(run(['rev-parse', 'HEAD']))
    branch = trimOutput(run(['rev-parse', '--abbrev-ref', 'HEAD']))
  } catch (error) {
    const classified = classifyGitFailure(error, 'delivered commit is missing')
    return {
      kind: 'git',
      ok: false,
      branch: null,
      commit: null,
      patch: null,
      reason: classified.tooLarge ? classified.reason : 'delivered commit is missing: ' + classified.reason,
      cwd: source.cwd,
    }
  }
  if (!/^[0-9a-f]{7,64}$/i.test(commit)) {
    return {
      kind: 'git',
      ok: false,
      branch: branch || null,
      commit: commit || null,
      patch: null,
      reason: 'delivered commit is missing: HEAD did not resolve to a commit SHA',
      cwd: source.cwd,
    }
  }
  try {
    run(['cat-file', '-e', commit + '^{commit}'])
  } catch (error) {
    const classified = classifyGitFailure(error, 'delivered commit is missing')
    return {
      kind: 'git',
      ok: false,
      branch: branch || null,
      commit,
      patch: null,
      reason: 'delivered commit ' + commit + ' is missing: ' + classified.reason,
      cwd: source.cwd,
    }
  }
  let patch
  try {
    patch = capturePatch(run, commit)
  } catch (error) {
    const classified = classifyGitFailure(error, 'could not generate the delivered patch')
    return {
      kind: 'git',
      ok: false,
      branch: branch || null,
      commit,
      patch: null,
      reason: classified.tooLarge ? classified.reason : 'could not generate the delivered patch: ' + classified.reason,
      cwd: source.cwd,
    }
  }
  if (typeof patch !== 'string' || patch.length === 0) {
    return {
      kind: 'git',
      ok: false,
      branch: branch || null,
      commit,
      patch: null,
      reason: 'could not generate the delivered patch for commit ' + commit,
      cwd: source.cwd,
    }
  }
  if (patch.length > DELIVERY_PATCH_MAX) {
    return {
      kind: 'git',
      ok: false,
      branch: branch || null,
      commit,
      patch: null,
      reason: 'delivered diff is too large to attach (' + patch.length + ' characters, limit ' + DELIVERY_PATCH_MAX + ')',
      cwd: source.cwd,
    }
  }
  return {
    kind: 'git',
    ok: true,
    branch: branch || 'HEAD',
    commit,
    patch,
    reason: null,
    cwd: source.cwd,
  }
}

export function publicDelivery(delivery) {
  if (!isPlainObject(delivery) || (delivery.kind !== 'git' && delivery.kind !== 'none')) return null
  if (delivery.kind === 'none') return { kind: 'none', branch: null, commit: null }
  return {
    kind: 'git',
    branch: typeof delivery.branch === 'string' && delivery.branch.length > 0 ? delivery.branch : null,
    commit: typeof delivery.commit === 'string' && delivery.commit.length > 0 ? delivery.commit : null,
  }
}

export function normalizeDelivery(raw) {
  if (!isPlainObject(raw)) return null
  if (raw.kind !== 'git' && raw.kind !== 'none') return null
  return publicDelivery(raw)
}

export function unavailableReason(delivery) {
  if (!isPlainObject(delivery) || delivery.ok !== false) return 'delivered revision is unavailable'
  return isNonEmptyString(delivery.reason) ? delivery.reason.trim() : 'delivered revision is unavailable'
}

export const __internals = {
  quotePosix,
  runLocalGit,
  runRemoteGit,
}
