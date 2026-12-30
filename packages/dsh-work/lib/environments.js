import { validateHost } from './discover.js'

export const LOCAL_ENVIRONMENT_ID = 'local'
const ENV_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function clone(value) {
  return value === undefined ? undefined : structuredClone(value)
}

export function localEnvironment() {
  return { id: LOCAL_ENVIRONMENT_ID, name: 'Local', kind: 'local' }
}

export function normalizeEnvironment(raw, path, warn) {
  if (!isPlainObject(raw)) {
    warn(path + ' must be a plain object; entry skipped')
    return null
  }
  const allowed = ['id', 'name', 'kind', 'host', 'user', 'port']
  for (const key of Object.keys(raw)) {
    if (!allowed.includes(key)) {
      warn(path + '.' + key + ' is not allowed; entry skipped')
      return null
    }
  }
  if (!isNonEmptyString(raw.id) || !ENV_ID_PATTERN.test(raw.id.trim()) || raw.id.trim().length > 80) {
    warn(path + '.id must be a non-empty identifier; entry skipped')
    return null
  }
  const id = raw.id.trim()
  if (id === LOCAL_ENVIRONMENT_ID) {
    warn(path + '.id is reserved for the built-in local environment; entry skipped')
    return null
  }
  if (raw.kind !== 'remote') {
    warn(path + '.kind must be remote; entry skipped')
    return null
  }
  if (raw.name !== undefined && !isNonEmptyString(raw.name)) {
    warn(path + '.name must be a non-empty string; entry skipped')
    return null
  }
  if (!isNonEmptyString(raw.host) || !validateHost(raw.host)) {
    warn(path + '.host must be a valid SSH host or alias; entry skipped')
    return null
  }
  if (raw.user !== undefined && !isNonEmptyString(raw.user)) {
    warn(path + '.user must be a non-empty string; entry skipped')
    return null
  }
  if (raw.port !== undefined && (typeof raw.port !== 'number' || !Number.isInteger(raw.port) || raw.port < 1 || raw.port > 65535)) {
    warn(path + '.port must be an integer between 1 and 65535; entry skipped')
    return null
  }
  const environment = {
    id: id,
    name: raw.name !== undefined ? raw.name.trim() : id,
    kind: 'remote',
    host: raw.host.trim(),
  }
  if (raw.user !== undefined) environment.user = raw.user.trim()
  if (raw.port !== undefined) environment.port = raw.port
  return environment
}

export function normalizeEnvironments(value, warn) {
  const report = typeof warn === 'function' ? warn : () => {}
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    report('environments must be an array; remote environments are disabled')
    return []
  }
  const environments = []
  const seen = new Set()
  for (let index = 0; index < value.length; index += 1) {
    const environment = normalizeEnvironment(value[index], 'environments[' + index + ']', report)
    if (!environment) continue
    if (seen.has(environment.id)) {
      report('environments[' + index + '].id duplicates ' + environment.id + '; entry skipped')
      continue
    }
    seen.add(environment.id)
    environments.push(environment)
  }
  return environments
}

export function validateEnvironment(raw, label = 'environment') {
  const errors = []
  const environment = normalizeEnvironment(raw, label, (message) => errors.push(message))
  if (!environment) return { ok: false, error: errors[0] || label + ' is invalid' }
  return { ok: true, environment }
}

export function withLocalEnvironment(environments) {
  const local = localEnvironment()
  const list = Array.isArray(environments) ? environments : []
  const remote = []
  for (const environment of list) {
    if (!environment || environment.kind !== 'remote' || environment.id === LOCAL_ENVIRONMENT_ID) continue
    remote.push(clone(environment))
  }
  return [local, ...remote]
}

function uniqueEnvironmentId(host, environments) {
  const slug = String(host || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'remote'
  const base = 'ssh-' + slug
  if (!environments.some((entry) => entry.id === base)) return base
  let suffix = 2
  while (environments.some((entry) => entry.id === base + '-' + suffix)) suffix += 1
  return base + '-' + suffix
}

function applyEnvironment(agent, environment) {
  const next = clone(agent)
  next.environmentId = environment.id
  next.kind = 'remote'
  next.host = environment.host
  if (environment.user !== undefined) next.user = environment.user
  else delete next.user
  if (environment.port !== undefined) next.port = environment.port
  else delete next.port
  return next
}

function applyLocalEnvironment(agent) {
  const next = clone(agent)
  next.environmentId = LOCAL_ENVIRONMENT_ID
  next.kind = 'local'
  delete next.host
  delete next.user
  delete next.port
  return next
}

export function resolveAgentEnvironments(agents, environments) {
  const list = Array.isArray(agents) ? agents : []
  const remote = []
  for (const environment of Array.isArray(environments) ? environments : []) {
    if (!environment || environment.kind !== 'remote' || environment.id === LOCAL_ENVIRONMENT_ID) continue
    remote.push(clone(environment))
  }
  const resolvedAgents = []
  for (const raw of list) {
    if (!isPlainObject(raw)) continue
    const agent = clone(raw)
    if (typeof agent.environmentId === 'string' && agent.environmentId.trim() !== '' && agent.environmentId !== LOCAL_ENVIRONMENT_ID) {
      const environment = remote.find((entry) => entry.id === agent.environmentId)
      if (environment) {
        resolvedAgents.push(applyEnvironment(agent, environment))
        continue
      }
    }
    if (agent.environmentId === LOCAL_ENVIRONMENT_ID) {
      resolvedAgents.push(applyLocalEnvironment(agent))
      continue
    }
    if (agent.kind === 'remote' && isNonEmptyString(agent.host)) {
      let environment = remote.find((entry) => entry.host === agent.host && (entry.user || '') === (agent.user || '') && (entry.port || 0) === (agent.port || 0))
      if (!environment) {
        environment = {
          id: uniqueEnvironmentId(agent.host, remote),
          name: agent.host,
          kind: 'remote',
          host: agent.host,
        }
        if (isNonEmptyString(agent.user)) environment.user = agent.user
        if (agent.port !== undefined) environment.port = agent.port
        remote.push(environment)
      }
      resolvedAgents.push(applyEnvironment(agent, environment))
      continue
    }
    resolvedAgents.push(applyLocalEnvironment(agent))
  }
  return { agents: resolvedAgents, environments: remote }
}
