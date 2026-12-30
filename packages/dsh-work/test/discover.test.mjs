import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHost, performAction } from '../lib/index.js'
import {
  discoverAgents,
  discoverLocalAgents,
  discoverRemoteAgents,
  entryForPreset,
  validateHost,
  KNOWN_AGENT_PRESETS,
} from '../lib/discover.js'
import { WorkBoardError } from '../lib/errors.js'

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-work-discover-'))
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

test('local discovery finds installed known CLIs and builds preset invocations', (t) => {
  const dir = tempDir(t)
  for (const name of ['claude', 'pi', 'kimi', 'codex']) {
    writeFileSync(join(dir, name), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
  }
  const entries = discoverLocalAgents({ dirs: [dir] })
  assert.deepEqual(entries.map((entry) => entry.preset), ['claude', 'codex', 'pi', 'kimi'])
  const byPreset = Object.fromEntries(entries.map((entry) => [entry.preset, entry]))
  assert.equal(byPreset.claude.kind, 'local')
  assert.equal(byPreset.claude.command, join(dir, 'claude'))
  assert.deepEqual(byPreset.claude.args, ['-p'])
  assert.equal(byPreset.claude.suggestedId, 'local-claude')
  assert.equal(byPreset.claude.suggestedName, 'Claude Code (Local)')
  assert.equal(byPreset.codex.command, join(dir, 'codex'))
  assert.deepEqual(byPreset.codex.args, ['exec', '--skip-git-repo-check', '-'])
  assert.equal(byPreset.pi.command, join(dir, 'pi'))
  assert.deepEqual(byPreset.pi.args, ['-p', '--no-session'])
  assert.equal(byPreset.kimi.command, '/bin/sh')
  assert.equal(byPreset.kimi.args[0], '-c')
  assert.ok(byPreset.kimi.args[1].includes(join(dir, 'kimi')))
  assert.ok(byPreset.kimi.args[1].includes('-p "$(cat)"'))
  assert.equal(KNOWN_AGENT_PRESETS.some((preset) => preset.key === 'kimi'), true)
})

test('local discovery skips missing binaries', (t) => {
  const dir = tempDir(t)
  writeFileSync(join(dir, 'pi'), '#!/bin/sh\n', { mode: 0o755 })
  const entries = discoverLocalAgents({ dirs: [dir] })
  assert.deepEqual(entries.map((entry) => entry.preset), ['pi'])
})

test('remote discovery uses the plugin ssh probe and maps installed presets', async () => {
  let captured
  const result = await discoverRemoteAgents('vultr', {
    execFn: async (command, args, options) => {
      captured = { command, args, options }
      return { stdout: 'claude=/usr/local/bin/claude\npi=/usr/local/bin/pi\n' }
    },
  })
  assert.equal(captured.command, 'ssh')
  assert.deepEqual(captured.args.slice(0, 5), ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', '--'])
  assert.equal(captured.args[5], 'vultr')
  assert.ok(captured.args[6].includes('claude codex pi kimi'))
  assert.ok(captured.args[6].endsWith('exit 0'))
  assert.equal(result.error, null)
  assert.equal(result.host, 'vultr')
  assert.deepEqual(result.agents.map((entry) => entry.preset), ['claude', 'pi'])
  const pi = result.agents.find((entry) => entry.preset === 'pi')
  assert.equal(pi.kind, 'remote')
  assert.equal(pi.host, 'vultr')
  assert.equal(pi.command, '/usr/local/bin/pi')
  assert.equal(pi.suggestedId, 'vultr-pi')
  assert.equal(pi.suggestedName, 'Pi (vultr)')
})

test('remote discovery reports connection failures without throwing', async () => {
  const result = await discoverRemoteAgents('box', {
    execFn: async () => { throw new Error('Connection refused') },
  })
  assert.equal(result.host, 'box')
  assert.deepEqual(result.agents, [])
  assert.ok(result.error.includes('Connection refused'))
  const invalid = await discoverRemoteAgents('-bad', {})
  assert.deepEqual(invalid.agents, [])
  assert.ok(invalid.error.includes('invalid ssh host'))
})

test('host validation and preset entries', () => {
  assert.equal(validateHost(' vultr '), 'vultr')
  assert.equal(validateHost('dev@example.com'), 'dev@example.com')
  assert.equal(validateHost('-oProxyCommand=x'), null)
  assert.equal(validateHost('a b'), null)
  assert.equal(validateHost(''), null)
  assert.equal(validateHost(null), null)
  const kimi = entryForPreset(KNOWN_AGENT_PRESETS.find((preset) => preset.key === 'kimi'), { kind: 'remote', host: 'box', binaryPath: '/opt/kimi' })
  assert.equal(kimi.command, '/bin/sh')
  assert.ok(kimi.args[1].includes("'/opt/kimi'"))
})

test('discover-agents action returns local discovery and validates host input', async (t) => {
  const fake = fakeCtx()
  const host = createHost(fake.ctx, { dataDir: tempDir(t), sweepMs: 0, promptTimeoutMs: 0 })
  t.after(() => {
    host.execute.dispose()
    host.review.dispose()
  })
  const result = await performAction(host, { action: 'discover-agents' })
  assert.ok(Array.isArray(result.discovery.local))
  assert.deepEqual(result.discovery.remote, [])
  for (const entry of result.discovery.local) {
    assert.equal(typeof entry.preset, 'string')
    assert.equal(entry.kind, 'local')
    assert.ok(entry.suggestedId.startsWith('local-'))
  }
  await assert.rejects(
    async () => performAction(host, { action: 'discover-agents', hosts: 'vultr' }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input',
  )
  await assert.rejects(
    async () => performAction(host, { action: 'discover-agents', hosts: ['-bad'] }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input',
  )
  const many = Array.from({ length: 11 }, (_, index) => 'host' + index)
  await assert.rejects(
    async () => performAction(host, { action: 'discover-agents', hosts: many }),
    (error) => error instanceof WorkBoardError && error.code === 'invalid_input',
  )
})
