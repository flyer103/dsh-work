import { execFile } from 'node:child_process'
import { accessSync, constants, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const KNOWN_AGENT_PRESETS = Object.freeze([
  Object.freeze({ key: 'claude', label: 'Claude Code', binary: 'claude', args: Object.freeze(['-p']) }),
  Object.freeze({ key: 'codex', label: 'Codex CLI', binary: 'codex', args: Object.freeze(['exec', '--skip-git-repo-check', '-']) }),
  Object.freeze({ key: 'pi', label: 'Pi', binary: 'pi', args: Object.freeze(['-p', '--no-session']) }),
  Object.freeze({ key: 'kimi', label: 'Kimi Code', binary: 'kimi', args: Object.freeze([]) }),
])

function quotePosix(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'"
}

function commandBase(value) {
  const text = String(value || '')
  const index = Math.max(text.lastIndexOf('/'), text.lastIndexOf('\\'))
  return index === -1 ? text : text.slice(index + 1)
}

function invocationFor(preset, binaryPath) {
  if (preset.key === 'kimi') {
    const binary = quotePosix(binaryPath || preset.binary)
    return { command: '/bin/sh', args: ['-c', 'exec ' + binary + ' -p "$(cat)" --output-format text'] }
  }
  return { command: binaryPath || preset.binary, args: preset.args.slice() }
}

function isExecutable(filePath) {
  try {
    accessSync(filePath, constants.X_OK)
    return true
  } catch {
    return false
  }
}

function defaultSearchDirs(pathEnv) {
  const dirs = []
  const seen = new Set()
  function add(dir) {
    if (typeof dir !== 'string') return
    const value = dir.trim()
    if (value.length === 0 || seen.has(value)) return
    seen.add(value)
    dirs.push(value)
  }
  add(join(homedir(), '.local', 'bin'))
  add('/opt/homebrew/bin')
  add('/usr/local/bin')
  add('/usr/bin')
  add('/bin')
  try {
    const base = join(homedir(), '.local', 'share', 'fnm', 'node-versions')
    for (const version of readdirSync(base)) add(join(base, version, 'installation', 'bin'))
  } catch {
  }
  for (const dir of String(pathEnv || '').split(':')) add(dir)
  return dirs
}

export function findLocalBinary(binary, options = {}) {
  const dirs = Array.isArray(options.dirs) ? options.dirs : defaultSearchDirs(options.pathEnv === undefined ? process.env.PATH : options.pathEnv)
  for (const dir of dirs) {
    const candidate = join(dir, binary)
    if (isExecutable(candidate)) return candidate
  }
  return null
}

function sanitizeHost(host) {
  const slug = String(host || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return slug || 'remote'
}

export function entryForPreset(preset, { kind, host, binaryPath } = {}) {
  const invocation = invocationFor(preset, binaryPath)
  const remote = kind === 'remote'
  const prefix = remote ? sanitizeHost(host) : 'local'
  return {
    preset: preset.key,
    label: preset.label,
    binary: preset.binary,
    path: binaryPath || preset.binary,
    kind: remote ? 'remote' : 'local',
    host: remote ? host : undefined,
    command: invocation.command,
    args: invocation.args,
    suggestedId: prefix + '-' + preset.key,
    suggestedName: preset.label + (remote ? ' (' + host + ')' : ' (Local)'),
  }
}

export function discoverLocalAgents(options = {}) {
  const presets = Array.isArray(options.presets) ? options.presets : KNOWN_AGENT_PRESETS
  const results = []
  for (const preset of presets) {
    const binaryPath = findLocalBinary(preset.binary, options)
    if (!binaryPath) continue
    results.push(entryForPreset(preset, { kind: 'local', binaryPath }))
  }
  return results
}

export function validateHost(host) {
  if (typeof host !== 'string') return null
  const value = host.trim()
  if (value.length === 0 || value.length > 255) return null
  if (value.startsWith('-') || /\s/.test(value)) return null
  if (!/^[A-Za-z0-9@._:\[\]-]+$/.test(value)) return null
  return value
}

function remoteProbeScript(presets) {
  const binaries = presets.map((preset) => preset.binary).join(' ')
  return 'for c in ' + binaries + '; do p=$(command -v "$c" 2>/dev/null) && printf "%s=%s\\n" "$c" "$p"; done; exit 0'
}

function defaultRemoteExec(command, args, options) {
  return new Promise((resolve, reject) => {
    execFile(command, args, options, (error, stdout, stderr) => {
      if (error) {
        const detail = stderr && String(stderr).trim().length > 0 ? String(stderr).trim() : String(error.message || error)
        reject(new Error(detail.slice(0, 500)))
        return
      }
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') })
    })
  })
}

export async function discoverRemoteAgents(host, options = {}) {
  const validated = validateHost(host)
  if (!validated) return { host: String(host || ''), agents: [], error: 'invalid ssh host' }
  const presets = Array.isArray(options.presets) ? options.presets : KNOWN_AGENT_PRESETS
  const execFn = typeof options.execFn === 'function' ? options.execFn : defaultRemoteExec
  const timeout = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 8000
  const script = remoteProbeScript(presets)
  const user = typeof options.user === 'string' ? options.user.trim() : ''
  if (user && !/^[A-Za-z0-9._-]+$/.test(user)) return { host: validated, agents: [], error: 'invalid ssh user' }
  if (options.port !== undefined && (typeof options.port !== 'number' || !Number.isInteger(options.port) || options.port < 1 || options.port > 65535)) return { host: validated, agents: [], error: 'invalid ssh port' }
  const sshArgs = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5']
  if (options.port !== undefined) sshArgs.push('-p', String(options.port))
  sshArgs.push('--', (user ? user + '@' : '') + validated, script)
  let stdout
  try {
    const result = await execFn('ssh', sshArgs, { timeout, maxBuffer: 64 * 1024 })
    stdout = typeof result === 'string' ? result : result && typeof result.stdout === 'string' ? result.stdout : ''
  } catch (error) {
    return { host: validated, agents: [], error: String(error && error.message ? error.message : error).slice(0, 500) }
  }
  const found = new Map()
  for (const line of stdout.split(/\r?\n/)) {
    const index = line.indexOf('=')
    if (index <= 0) continue
    const name = line.slice(0, index).trim()
    const path = line.slice(index + 1).trim()
    if (name && path) found.set(name, path)
  }
  const agents = []
  for (const preset of presets) {
    const binaryPath = found.get(preset.binary)
    if (!binaryPath) continue
    agents.push(entryForPreset(preset, { kind: 'remote', host: validated, binaryPath }))
  }
  return { host: validated, agents, error: null }
}

export async function discoverEnvironmentAgents(environment, options = {}) {
  const source = environment && typeof environment === 'object' ? environment : {}
  const kind = source.kind === 'remote' ? 'remote' : 'local'
  const environmentId = typeof source.id === 'string' && source.id ? source.id : (kind === 'local' ? 'local' : 'remote')
  const environmentName = typeof source.name === 'string' && source.name ? source.name : environmentId
  if (kind === 'local') {
    const agents = discoverLocalAgents(options).map((entry) => Object.assign({}, entry, { environmentId: environmentId, environmentName: environmentName }))
    return { environmentId: environmentId, environmentName: environmentName, kind: 'local', host: null, agents: agents, error: null }
  }
  const host = typeof source.host === 'string' ? source.host : ''
  const result = await discoverRemoteAgents(host, Object.assign({}, options, {
    user: source.user,
    port: source.port,
  }))
  const agents = result.agents.map((entry) => Object.assign({}, entry, { environmentId: environmentId, environmentName: environmentName }))
  return { environmentId: environmentId, environmentName: environmentName, kind: 'remote', host: result.host, agents: agents, error: result.error }
}

export async function discoverAgents(options = {}) {
  if (Array.isArray(options.environments)) {
    const scans = []
    const local = []
    const remote = []
    for (const environment of options.environments) {
      const scan = await discoverEnvironmentAgents(environment, options)
      scans.push(scan)
      if (scan.kind === 'local') local.push(...scan.agents)
      else remote.push({ host: scan.host, agents: scan.agents, error: scan.error, environmentId: scan.environmentId, environmentName: scan.environmentName })
    }
    return { local: local, remote: remote, environmentScans: scans }
  }
  const hosts = Array.isArray(options.hosts) ? options.hosts : []
  const local = discoverLocalAgents(options)
  const remote = []
  const environmentScans = [{ environmentId: 'local', environmentName: 'Local', kind: 'local', host: null, agents: local.map((entry) => Object.assign({}, entry, { environmentId: 'local', environmentName: 'Local' })), error: null }]
  const seen = new Set()
  for (const raw of hosts) {
    const host = validateHost(raw)
    if (!host || seen.has(host)) continue
    seen.add(host)
    const result = await discoverRemoteAgents(host, options)
    const environmentId = 'host-' + sanitizeHost(host)
    const agents = result.agents.map((entry) => Object.assign({}, entry, { environmentId: environmentId, environmentName: host }))
    remote.push({ host: result.host, agents: agents, error: result.error, environmentId: environmentId, environmentName: host })
    environmentScans.push({ environmentId: environmentId, environmentName: host, kind: 'remote', host: result.host, agents: agents, error: result.error })
  }
  return { local, remote, environmentScans }
}

export const __internals = { commandBase, invocationFor, quotePosix, sanitizeHost, remoteProbeScript, defaultSearchDirs }
