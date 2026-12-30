import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHost, performAction } from '../lib/index.js'
import { normalizeState } from '../lib/store.js'
import { normalizeEnvironments, resolveAgentEnvironments, validateEnvironment } from '../lib/environments.js'
import { discoverAgents } from '../lib/discover.js'
import { WorkBoardError } from '../lib/errors.js'

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-env-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function fakeCtx() {
  const routes = []
  const services = new Map()
  services.set('webServer', {
    register(route) {
      routes.push(route)
      return () => {}
    },
  })
  return {
    routes,
    ctx: {
      get(name) { return services.get(name) },
      effect(fn) {
        const dispose = fn()
        return typeof dispose === 'function' ? dispose : undefined
      },
      logger: { warn() {}, info() {}, error() {} },
    },
  }
}

test('environment normalization and legacy agent migration bind agents to environments', () => {
  const environments = normalizeEnvironments([
    { id: 'devbox', name: 'Dev Box', kind: 'remote', host: 'devbox', user: 'dev', port: 2222 },
    { id: 'local', name: 'Local', kind: 'remote', host: 'bad' },
    { id: 'bad-host', name: 'Bad', kind: 'remote', host: '-bad' },
    { id: 'dup', name: 'First', kind: 'remote', host: 'first' },
    { id: 'dup', name: 'Second', kind: 'remote', host: 'second' },
  ])
  assert.deepEqual(environments, [{ id: 'devbox', name: 'Dev Box', kind: 'remote', host: 'devbox', user: 'dev', port: 2222 }, { id: 'dup', name: 'First', kind: 'remote', host: 'first' }])
  assert.equal(validateEnvironment({ id: 'x', kind: 'local', host: 'x' }).ok, false)

  const state = normalizeState({
    environments,
    agents: [
      { id: 'local-agent', kind: 'local', command: 'claude', args: ['-p'] },
      { id: 'bound-agent', kind: 'remote', environmentId: 'devbox', host: 'old-host', command: 'pi' },
      { id: 'legacy-remote', kind: 'remote', host: 'vultr', command: 'pi' },
    ],
  })
  const byId = Object.fromEntries(state.agents.map((agent) => [agent.id, agent]))
  assert.equal(byId['local-agent'].environmentId, 'local')
  assert.equal(byId['bound-agent'].environmentId, 'devbox')
  assert.equal(byId['bound-agent'].host, 'devbox')
  assert.equal(byId['bound-agent'].port, 2222)
  assert.equal(byId['legacy-remote'].environmentId, 'ssh-vultr')
  assert.equal(byId['legacy-remote'].host, 'vultr')
  assert.deepEqual(state.environments.map((entry) => entry.id), ['devbox', 'dup', 'ssh-vultr'])
  assert.equal(state.environments.find((entry) => entry.id === 'ssh-vultr').name, 'vultr')

  const resolved = resolveAgentEnvironments([{ id: 'a', kind: 'local', environmentId: 'devbox', command: 'x' }], environments)
  assert.equal(resolved.agents[0].kind, 'remote')
  assert.equal(resolved.agents[0].host, 'devbox')
})

test('environment actions persist config, sync agents and block unsafe deletion', async (t) => {
  const fake = fakeCtx()
  const host = createHost(fake.ctx, { dataDir: tempDir(t), sweepMs: 0, promptTimeoutMs: 0 })
  t.after(() => {
    host.execute.dispose()
    host.review.dispose()
  })
  let result = await performAction(host, {
    action: 'save-environment',
    environment: { id: 'devbox', name: 'Dev Box', kind: 'remote', host: 'vultr', user: 'dev', port: 2222 },
  })
  assert.deepEqual(result.environments.map((entry) => entry.id), ['local', 'devbox'])
  result = await performAction(host, {
    action: 'save-agent',
    agent: { id: 'dev-pi', name: 'Pi Dev', environmentId: 'devbox', command: 'pi', args: ['-p', '--no-session'] },
  })
  assert.equal(result.agents[0].environmentId, 'devbox')
  assert.equal(result.agents[0].kind, 'remote')
  assert.equal(result.agents[0].host, 'vultr')
  assert.equal(result.agents[0].user, 'dev')
  assert.equal(result.agents[0].port, 2222)

  await performAction(host, {
    action: 'save-environment',
    originalId: 'devbox',
    environment: { id: 'devbox', name: 'Dev Box 2', kind: 'remote', host: 'box2', port: 2200 },
  })
  assert.equal(host.review.listAgents()[0].host, 'box2')
  assert.equal(host.review.listAgents()[0].port, 2200)
  assert.equal(host.review.listAgents()[0].user, undefined)

  await assert.rejects(
    async () => performAction(host, { action: 'delete-environment', environmentId: 'devbox' }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_state' && error.message.includes('dev-pi'),
  )
  await assert.rejects(
    async () => performAction(host, { action: 'delete-environment', environmentId: 'local' }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input',
  )
  await assert.rejects(
    async () => performAction(host, { action: 'save-agent', agent: { id: 'missing-env', environmentId: 'missing', command: 'pi' } }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input' && error.message.includes('unknown environment'),
  )
  await performAction(host, { action: 'delete-agent', agentId: 'dev-pi' })
  result = await performAction(host, { action: 'delete-environment', environmentId: 'devbox' })
  assert.deepEqual(result.environments.map((entry) => entry.id), ['local'])
})

test('discoverAgents scans each configured environment and carries its identity', async () => {
  let captured
  const environments = [
    { id: 'local', name: 'Local', kind: 'local' },
    { id: 'devbox', name: 'Dev Box', kind: 'remote', host: 'vultr', user: 'dev', port: 2222 },
  ]
  const result = await discoverAgents({
    environments,
    execFn: async (command, args) => {
      captured = { command, args }
      return { stdout: 'pi=/usr/local/bin/pi\n' }
    },
  })
  assert.equal(captured.command, 'ssh')
  assert.equal(captured.args[0], '-o')
  assert.ok(captured.args.includes('-p'))
  assert.equal(captured.args[captured.args.indexOf('-p') + 1], '2222')
  assert.equal(captured.args[captured.args.indexOf('--') + 1], 'dev@vultr')
  assert.deepEqual(result.environmentScans.map((scan) => scan.environmentId), ['local', 'devbox'])
  assert.ok(result.environmentScans[0].agents.every((entry) => entry.environmentId === 'local'))
  const remote = result.environmentScans[1]
  assert.equal(remote.environmentName, 'Dev Box')
  assert.equal(remote.error, null)
  assert.equal(remote.agents[0].preset, 'pi')
  assert.equal(remote.agents[0].environmentId, 'devbox')
  assert.equal(remote.agents[0].environmentName, 'Dev Box')
})

test('discover-agents action scans local environment by default and validates environment ids', async (t) => {
  const fake = fakeCtx()
  const host = createHost(fake.ctx, { dataDir: tempDir(t), sweepMs: 0, promptTimeoutMs: 0 })
  t.after(() => {
    host.execute.dispose()
    host.review.dispose()
  })
  const result = await performAction(host, { action: 'discover-agents' })
  assert.deepEqual(result.discovery.environmentScans.map((scan) => scan.environmentId), ['local'])
  assert.ok(Array.isArray(result.discovery.local))
  await assert.rejects(
    async () => performAction(host, { action: 'discover-agents', environmentIds: ['missing'] }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input' && error.message.includes('unknown environment'),
  )
  await assert.rejects(
    async () => performAction(host, { action: 'discover-agents', environmentIds: [] }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input',
  )
})
