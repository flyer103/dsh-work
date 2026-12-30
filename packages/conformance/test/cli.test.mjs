import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { CONFORMANCE_TEST_NAMES } from '../src/index.js'

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url))
const cli = join(repoRoot, 'packages', 'conformance', 'bin', 'conformance.js')
const fixture = (name) => join(repoRoot, 'packages', 'conformance', 'fixtures', name)

function runCli(args, options) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 60000,
    ...(options || {}),
  })
  if (result.error) throw result.error
  return { status: result.status, stdout: result.stdout, stderr: result.stderr }
}

test('CLI --reference --json exits 0 with machine-readable results', () => {
  const run = runCli(['--reference', '--json'])
  assert.equal(run.status, 0, run.stderr)
  const parsed = JSON.parse(run.stdout)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.passed, 16)
  assert.equal(parsed.failed, 0)
  assert.equal(parsed.tests.length, 16)
  assert.deepEqual(parsed.tests.map((entry) => entry.name), [...CONFORMANCE_TEST_NAMES])
  for (const entry of parsed.tests) {
    assert.equal(entry.ok, true)
    assert.equal(typeof entry.name, 'string')
  }
})

test('CLI --reference prints human-readable output and exits 0', () => {
  const run = runCli(['--reference'])
  assert.equal(run.status, 0, run.stderr)
  assert.equal(run.stderr, '')
  assert.match(run.stdout, /Work Board Protocol conformance/)
  assert.match(run.stdout, /PASS\s+01\s+create:/)
  assert.match(run.stdout, /PASS\s+15\s+lease expiry is applied lazily/)
  assert.match(run.stdout, /PASS\s+16\s+update: partial content/)
  assert.match(run.stdout, /Result: 16 passed, 0 failed, 16 total - PASS/)
})

test('CLI --reference honors --lease-ms', () => {
  const run = runCli(['--reference', '--json', '--lease-ms', '1000'])
  assert.equal(run.status, 0, run.stderr)
  const parsed = JSON.parse(run.stdout)
  assert.equal(parsed.ok, true)
  const run2 = runCli(['--reference', '--json', '--lease-ms=2000'])
  assert.equal(run2.status, 0, run2.stderr)
  const meta = runCli(['--reference', '--lease-ms', '2000'])
  assert.match(meta.stdout, /Lease: 2000ms/)
})

test('CLI --adapter loads a createAdapter factory export', () => {
  const run = runCli(['--adapter', fixture('adapter-factory.mjs'), '--json'])
  assert.equal(run.status, 0, run.stderr)
  const parsed = JSON.parse(run.stdout)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.passed, 16)
})

test('CLI --adapter loads a default adapter object export', () => {
  const run = runCli(['--adapter', 'packages/conformance/fixtures/adapter-default.mjs', '--json'])
  assert.equal(run.status, 0, run.stderr)
  const parsed = JSON.parse(run.stdout)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.passed, 16)
})

test('CLI exits 1 when a broken adapter fails a check (--json)', () => {
  const run = runCli(['--adapter', fixture('broken-heartbeat.mjs'), '--json'])
  assert.equal(run.status, 1)
  const parsed = JSON.parse(run.stdout)
  assert.equal(parsed.ok, false)
  assert.equal(parsed.passed + parsed.failed, 16)
  const heartbeat = parsed.tests.find((entry) => entry.name === CONFORMANCE_TEST_NAMES[7])
  assert.equal(heartbeat.ok, false)
  assert.equal(typeof heartbeat.error, 'string')
  assert.match(heartbeat.error, /leaseExpiresAt|leaseMs/)
})

test('CLI exits 1 and prints FAIL for a broken adapter (human output)', () => {
  const run = runCli(['--adapter', fixture('broken-heartbeat.mjs')])
  assert.equal(run.status, 1)
  assert.match(run.stdout, /FAIL\s+08\s+heartbeat extends/)
  assert.match(run.stdout, /PASS\s+01\s+create:/)
  assert.match(run.stdout, /- FAIL/)
})

test('CLI usage errors exit 2', () => {
  const noTarget = runCli([])
  assert.equal(noTarget.status, 2)
  assert.match(noTarget.stderr, /specify --reference or --adapter/)

  const both = runCli(['--reference', '--adapter', fixture('adapter-default.mjs')])
  assert.equal(both.status, 2)
  assert.match(both.stderr, /either --reference or --adapter/)

  const missingAdapter = runCli(['--adapter'])
  assert.equal(missingAdapter.status, 2)
  assert.match(missingAdapter.stderr, /--adapter requires a path/)

  const unknown = runCli(['--reference', '--bogus'])
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /unknown argument: --bogus/)

  const zeroLease = runCli(['--reference', '--lease-ms', '0'])
  assert.equal(zeroLease.status, 2)
  assert.match(zeroLease.stderr, /--lease-ms must be a positive integer/)

  const badLease = runCli(['--reference', '--lease-ms', 'abc'])
  assert.equal(badLease.status, 2)
  assert.match(badLease.stderr, /--lease-ms must be a positive integer/)

  const missingLease = runCli(['--reference', '--lease-ms'])
  assert.equal(missingLease.status, 2)
  assert.match(missingLease.stderr, /--lease-ms requires a positive integer/)

  const missingFile = runCli(['--adapter', fixture('does-not-exist.mjs')])
  assert.equal(missingFile.status, 2)
  assert.match(missingFile.stderr, /failed to load adapter module/)

  const emptyModule = runCli(['--adapter', fixture('empty-module.mjs')])
  assert.equal(emptyModule.status, 2)
  assert.match(emptyModule.stderr, /does not export an adapter/)

  const partial = runCli(['--adapter', fixture('partial-adapter.mjs')])
  assert.equal(partial.status, 2)
  assert.match(partial.stderr, /missing required method/)
})

test('CLI --help exits 0 and prints usage', () => {
  const run = runCli(['--help'])
  assert.equal(run.status, 0)
  assert.match(run.stdout, /Usage: work-board-conformance/)
  assert.match(run.stdout, /--reference/)
  assert.match(run.stdout, /--adapter <path>/)
  const short = runCli(['-h'])
  assert.equal(short.status, 0)
  assert.match(short.stdout, /Usage: work-board-conformance/)
})
