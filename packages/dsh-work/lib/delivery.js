import { execFile } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export const DELIVERY_PATCH_MAX = 200000
export const DELIVERY_GIT_TIMEOUT_MS = 15000
export const DELIVERY_SSH_TIMEOUT_MS = 20000
export const NO_CODE_CHANGES_MARKER = 'No code changes in this delivery (base..HEAD empty, no uncommitted or untracked changes)'
const UNTRACKED_CONTENT_MAX = 32768

const SHA_PATTERN = /^[0-9a-f]{7,64}$/i

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isSha(value) {
  return typeof value === 'string' && SHA_PATTERN.test(value)
}

function quotePosix(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'"
}

function trimOutput(value) {
  return typeof value === 'string' ? value.replace(/\s+$/g, '') : ''
}

function gitEnv() {
  return { ...process.env, LC_ALL: 'C', LANG: 'C', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' }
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

async function runLocalGit(cwd, args, options = {}) {
  const timeout = typeof options.timeout === 'number' ? options.timeout : DELIVERY_GIT_TIMEOUT_MS
  const maxBuffer = typeof options.maxBuffer === 'number' ? options.maxBuffer : DELIVERY_PATCH_MAX + 65536
  const result = await execFileAsync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    timeout,
    maxBuffer,
    env: gitEnv(),
  })
  return result.stdout
}

async function runRemoteGit(agent, cwd, args, options = {}) {
  const timeout = typeof options.timeout === 'number' ? options.timeout : DELIVERY_SSH_TIMEOUT_MS
  const maxBuffer = typeof options.maxBuffer === 'number' ? options.maxBuffer : DELIVERY_PATCH_MAX + 65536
  const gitCommand = ['LC_ALL=C', 'LANG=C', 'git', '-C', quotePosix(cwd), ...args.map((arg) => quotePosix(arg))].join(' ')
  const sshArgs = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10']
  if (agent.port !== undefined) sshArgs.push('-p', String(agent.port))
  sshArgs.push('--', agent.user ? agent.user + '@' + agent.host : agent.host, gitCommand)
  const result = await execFileAsync('ssh', sshArgs, {
    encoding: 'utf8',
    timeout,
    maxBuffer,
    env: gitEnv(),
  })
  return result.stdout
}

function makeRunner(source, runners) {
  if (source.kind === 'remote') {
    if (typeof runners.runRemoteGit === 'function') {
      return (args, options) => Promise.resolve(runners.runRemoteGit(source.agent, source.cwd, args, options))
    }
    return (args, options) => runRemoteGit(source.agent, source.cwd, args, options)
  }
  if (typeof runners.runLocalGit === 'function') {
    return (args, options) => Promise.resolve(runners.runLocalGit(source.cwd, args, options))
  }
  return (args, options) => runLocalGit(source.cwd, args, options)
}

function isNotGitFailure(reason) {
  const text = String(reason || '').toLowerCase()
  return text.includes('not a git repository') || text.includes('not a git repo')
}

async function probeGit(source, runners, recordedBase) {
  const expectGit = isSha(recordedBase)
  if (!source.cwd) {
    if (expectGit) return { git: true, error: 'executor workspace is missing, so the recorded delivery base cannot be read' }
    return { git: false }
  }
  if (source.kind !== 'remote' && !existsSync(source.cwd)) {
    if (expectGit) return { git: true, error: 'executor workspace is missing, so the recorded delivery base cannot be read' }
    return { git: false }
  }
  const run = makeRunner(source, runners)
  try {
    const inside = trimOutput(await run(['rev-parse', '--is-inside-work-tree']))
    if (inside === 'true') return { git: true, run }
    if (expectGit) return { git: true, run, error: 'recorded delivery base exists but the workspace is not a git work tree' }
    return { git: false }
  } catch (error) {
    const classified = classifyGitFailure(error, 'could not read the executor git workspace')
    if (classified.tooLarge) return { git: true, run, error: classified.reason }
    if (isNotGitFailure(classified.reason) && !expectGit) return { git: false }
    return { git: true, run, error: 'could not read the executor git workspace: ' + classified.reason }
  }
}

function runnersFrom(opts) {
  return {
    runLocalGit: opts.runLocalGit,
    runRemoteGit: opts.runRemoteGit,
  }
}

function missingRemote(source) {
  return source.kind === 'remote' && (!source.agent || !isNonEmptyString(source.agent.host))
}

async function readHead(run) {
  const commit = trimOutput(await run(['rev-parse', 'HEAD']))
  if (!isSha(commit)) {
    const error = new Error('HEAD did not resolve to a commit SHA')
    error.code = 'invalid_head'
    throw error
  }
  await run(['cat-file', '-e', commit + '^{commit}'])
  return commit
}

async function resolveUpstreamRef(run) {
  try {
    const symbolic = trimOutput(await run(['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']))
    if (symbolic.startsWith('refs/remotes/')) {
      const ref = symbolic.slice('refs/remotes/'.length)
      await run(['rev-parse', '--verify', '--quiet', ref + '^{commit}'])
      return ref
    }
  } catch {
  }
  for (const candidate of ['origin/main', 'origin/master']) {
    try {
      await run(['rev-parse', '--verify', '--quiet', candidate + '^{commit}'])
      return candidate
    } catch {
    }
  }
  return null
}

async function resolveDeliveryBase(run, commit, recordedBase) {
  if (isSha(recordedBase)) {
    try {
      await run(['cat-file', '-e', recordedBase + '^{commit}'])
      return { ok: true, base: recordedBase, source: 'recorded' }
    } catch (error) {
      const classified = classifyGitFailure(error, 'recorded delivery base is missing')
      return {
        ok: false,
        reason: classified.tooLarge
          ? classified.reason
          : 'recorded delivery base ' + recordedBase + ' is missing: ' + classified.reason,
      }
    }
  }
  const upstream = await resolveUpstreamRef(run)
  if (!upstream) {
    return {
      ok: false,
      reason: 'delivery base is missing: no recorded run base and origin/HEAD, origin/main, or origin/master could not be resolved',
    }
  }
  try {
    const base = trimOutput(await run(['merge-base', commit, upstream]))
    if (!isSha(base)) {
      return { ok: false, reason: 'delivery base is missing: merge-base with ' + upstream + ' did not resolve to a commit SHA' }
    }
    return { ok: true, base, source: 'merge-base' }
  } catch (error) {
    const classified = classifyGitFailure(error, 'could not compute merge-base')
    return {
      ok: false,
      reason: classified.tooLarge
        ? classified.reason
        : 'delivery base is missing: could not compute merge-base with ' + upstream + ': ' + classified.reason,
    }
  }
}

function splitNul(value) {
  return String(value || '').split('\0').map((name) => name.replace(/\n+$/g, '')).filter((name) => name.length > 0)
}

function isInsideRoot(rootReal, candidate) {
  const rel = relative(rootReal, candidate)
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
}

function attachNote(error) {
  if (error && typeof error.code === 'string' && error.code.length > 0) return error.code
  const message = error && error.message ? String(error.message) : 'unreadable'
  return message.slice(0, 120)
}

function inspectLocalUntracked(root, relativePath) {
  if (!relativePath || relativePath.includes('\0') || isAbsolute(relativePath)) {
    return { note: 'not attached: path is outside the repository' }
  }
  if (relativePath.split(/[\\/]/).some((part) => part === '..')) {
    return { note: 'not attached: path is outside the repository' }
  }
  let rootReal
  try {
    rootReal = realpathSync(root)
  } catch (error) {
    return { note: 'not attached: ' + attachNote(error) }
  }
  const full = resolve(rootReal, relativePath)
  if (!isInsideRoot(rootReal, full)) {
    return { note: 'not attached: path is outside the repository' }
  }
  let stat
  try {
    stat = lstatSync(full)
  } catch (error) {
    return { note: 'not attached: ' + attachNote(error) }
  }
  if (stat.isSymbolicLink()) return { note: 'symlink' }
  try {
    const parentReal = realpathSync(dirname(full))
    if (!isInsideRoot(rootReal, parentReal)) {
      return { note: 'not attached: path is outside the repository' }
    }
    const fileReal = realpathSync(full)
    if (!isInsideRoot(rootReal, fileReal)) {
      return { note: 'not attached: path is outside the repository' }
    }
  } catch (error) {
    return { note: 'not attached: ' + attachNote(error) }
  }
  if (stat.isDirectory()) return { note: 'directory, content not attached' }
  if (!stat.isFile()) return { note: 'not attached: not a regular file' }
  if (stat.size > UNTRACKED_CONTENT_MAX) return { note: 'larger than 32KB, content not attached' }
  let buffer
  try {
    buffer = readFileSync(full)
  } catch (error) {
    return { note: 'not attached: ' + attachNote(error) }
  }
  try {
    const again = lstatSync(full)
    if (again.isSymbolicLink()) return { note: 'symlink' }
  } catch (error) {
    return { note: 'not attached: ' + attachNote(error) }
  }
  if (buffer.includes(0)) return { note: 'binary, content not attached' }
  return { contents: buffer.toString('utf8') }
}

async function captureUncommitted(run, source) {
  const buffer = { maxBuffer: DELIVERY_PATCH_MAX + 65536 }
  const dirty = trimOutput(await run(['status', '--porcelain'], buffer))
  if (dirty.length === 0) return { extra: '', dirty: false }
  let extra = '\n\nUncommitted changes in the executor workspace (git diff HEAD):\n' + await run(['diff', '--no-color', 'HEAD'], buffer)
  const untrackedFiles = splitNul(await run(['ls-files', '--others', '--exclude-standard', '-z', '--full-name'], buffer))
  const untrackedDirs = splitNul(await run(['ls-files', '--others', '--directory', '--exclude-standard', '-z', '--full-name'], buffer))
    .map((name) => name.replace(/\/+$/g, ''))
    .filter((name) => name.length > 0 && !untrackedFiles.includes(name))
  const untracked = untrackedDirs.concat(untrackedFiles)
  if (untracked.length > 0) {
    let toplevel = ''
    if (source.kind !== 'remote') {
      toplevel = trimOutput(await run(['rev-parse', '--show-toplevel']))
      if (!toplevel) {
        const error = new Error('could not resolve the git repository root')
        throw error
      }
    }
    const listed = []
    const attached = []
    for (const name of untracked) {
      if (source.kind === 'remote') {
        listed.push('- ' + name + ' (remote untracked file, content not attached)')
        continue
      }
      const inspected = inspectLocalUntracked(toplevel, name)
      if (typeof inspected.contents === 'string') {
        listed.push('- ' + name)
        attached.push('\n\nUntracked file ' + name + ':\n' + inspected.contents)
      } else {
        listed.push('- ' + name + ' (' + (inspected.note || 'not attached: unreadable') + ')')
      }
    }
    extra += '\n\nUntracked files:\n' + listed.join('\n') + attached.join('')
  }
  return { extra, dirty: true }
}

async function capturePatch(run, base, commit, source) {
  const range = base + '..' + commit
  const buffer = { maxBuffer: DELIVERY_PATCH_MAX + 65536 }
  const log = trimOutput(await run(['log', '--oneline', '--no-color', range], buffer))
  const stat = trimOutput(await run(['diff', '--no-color', '--stat', range], buffer))
  const diff = trimOutput(await run(['diff', '--no-color', range], buffer))
  const uncommitted = await captureUncommitted(run, source)
  const empty = log.length === 0 && diff.length === 0 && !uncommitted.dirty
  const patch = [
    empty ? NO_CODE_CHANGES_MARKER : null,
    empty ? '' : null,
    'Delivered commits (' + range + '):',
    log.length > 0 ? log : '(no commits in range)',
    '',
    'Diff stat:',
    stat.length > 0 ? stat : '(no committed changes)',
    '',
    'Diff:',
    diff.length > 0 ? diff : '(no committed changes)',
  ].filter((line) => line !== null).join('\n') + uncommitted.extra
  return { patch, empty }
}

function gitFailure(source, fields) {
  return {
    kind: 'git',
    ok: false,
    branch: fields.branch || null,
    commit: fields.commit || null,
    base: fields.base || null,
    patch: null,
    reason: fields.reason,
    cwd: source.cwd,
  }
}

export async function captureDeliveryBase(input = {}) {
  const opts = isPlainObject(input) ? input : {}
  const source = resolveExecutorWorkspace(opts.task, opts.agents)
  if (!source.cwd || missingRemote(source)) return { git: false, base: null, cwd: source.cwd || null }
  const probed = await probeGit(source, runnersFrom(opts), opts.base)
  if (!probed.git || probed.error) return { git: probed.git === true, base: null, cwd: source.cwd }
  try {
    const base = await readHead(probed.run)
    return { git: true, base, cwd: source.cwd }
  } catch {
    return { git: true, base: null, cwd: source.cwd }
  }
}

export async function recordRunDeliveryBase(input = {}) {
  const opts = isPlainObject(input) ? input : {}
  const service = opts.service
  if (!service || typeof service.setRunDeliveryBase !== 'function' || !isNonEmptyString(opts.runId)) return null
  try {
    const taskId = opts.task && typeof opts.task.id === 'string' ? opts.task.id : ''
    if (taskId && typeof service.getRunDeliveryBase === 'function') {
      const existing = service.getRunDeliveryBase(taskId)
      if (isSha(existing)) {
        service.setRunDeliveryBase(opts.runId, existing)
        return existing
      }
    }
    const captured = await captureDeliveryBase(opts)
    if (captured && isSha(captured.base)) {
      service.setRunDeliveryBase(opts.runId, captured.base)
      return captured.base
    }
  } catch {
  }
  return null
}

export async function captureDeliveredRevision(input = {}) {
  const opts = isPlainObject(input) ? input : {}
  const task = opts.task
  const agents = opts.agents
  const source = resolveExecutorWorkspace(task, agents)
  const none = {
    kind: 'none',
    ok: true,
    branch: null,
    commit: null,
    base: null,
    patch: null,
    reason: null,
    cwd: source.cwd || null,
  }
  if (!source.cwd) {
    if (isSha(opts.base)) {
      return gitFailure(source, { reason: 'executor workspace is missing, so the recorded delivery base cannot be read', base: opts.base })
    }
    return none
  }
  if (missingRemote(source)) {
    return gitFailure(source, {
      reason: 'remote executor is missing SSH host details, so the delivered revision cannot be read',
    })
  }
  const probed = await probeGit(source, runnersFrom(opts), opts.base)
  if (!probed.git) return none
  if (probed.error) {
    return gitFailure(source, { reason: probed.error, base: isSha(opts.base) ? opts.base : null })
  }
  let run = probed.run
  let captureSource = source
  try {
    const toplevel = trimOutput(await run(['rev-parse', '--show-toplevel']))
    if (!toplevel) {
      return gitFailure(source, {
        reason: 'could not resolve the git repository root',
        base: isSha(opts.base) ? opts.base : null,
      })
    }
    captureSource = { ...source, cwd: toplevel }
    run = makeRunner(captureSource, runnersFrom(opts))
  } catch (error) {
    const classified = classifyGitFailure(error, 'could not resolve the git repository root')
    return gitFailure(source, {
      reason: classified.tooLarge ? classified.reason : 'could not resolve the git repository root: ' + classified.reason,
      base: isSha(opts.base) ? opts.base : null,
    })
  }
  let commit
  let branch
  try {
    commit = await readHead(run)
    branch = trimOutput(await run(['rev-parse', '--abbrev-ref', 'HEAD']))
  } catch (error) {
    const classified = classifyGitFailure(error, 'delivered commit is missing')
    return gitFailure(captureSource, {
      reason: classified.tooLarge ? classified.reason : 'delivered commit is missing: ' + classified.reason,
    })
  }
  const resolved = await resolveDeliveryBase(run, commit, opts.base)
  if (!resolved.ok) {
    return gitFailure(captureSource, {
      branch: branch || null,
      commit,
      reason: resolved.reason,
    })
  }
  let captured
  try {
    captured = await capturePatch(run, resolved.base, commit, captureSource)
  } catch (error) {
    const classified = classifyGitFailure(error, 'could not generate the delivered patch')
    return gitFailure(captureSource, {
      branch: branch || null,
      commit,
      base: resolved.base,
      reason: classified.tooLarge ? classified.reason : 'could not generate the delivered patch: ' + classified.reason,
    })
  }
  const patch = captured && captured.patch
  if (typeof patch !== 'string' || patch.length === 0) {
    return gitFailure(captureSource, {
      branch: branch || null,
      commit,
      base: resolved.base,
      reason: 'could not generate the delivered patch for ' + resolved.base + '..' + commit,
    })
  }
  if (patch.length > DELIVERY_PATCH_MAX) {
    return gitFailure(captureSource, {
      branch: branch || null,
      commit,
      base: resolved.base,
      reason: 'delivered diff is too large to attach (' + patch.length + ' characters, limit ' + DELIVERY_PATCH_MAX + ')',
    })
  }
  return {
    kind: 'git',
    ok: true,
    branch: branch || 'HEAD',
    commit,
    base: resolved.base,
    patch,
    reason: null,
    cwd: captureSource.cwd,
    noCodeChanges: captured.empty === true,
  }
}

export function publicDelivery(delivery) {
  if (!isPlainObject(delivery) || (delivery.kind !== 'git' && delivery.kind !== 'none')) return null
  if (delivery.kind === 'none') return { kind: 'none', branch: null, commit: null }
  const view = {
    kind: 'git',
    branch: typeof delivery.branch === 'string' && delivery.branch.length > 0 ? delivery.branch : null,
    commit: typeof delivery.commit === 'string' && delivery.commit.length > 0 ? delivery.commit : null,
  }
  if (typeof delivery.base === 'string' && delivery.base.length > 0) view.base = delivery.base
  return view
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
