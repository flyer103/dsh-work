#!/usr/bin/env node
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  DEFAULT_LEASE_MS,
  formatResult,
  missingAdapterMethods,
  runConformance,
} from '../src/index.js'

const USAGE = [
  'Usage: work-board-conformance (--reference | --adapter <path>) [--json] [--lease-ms <ms>]',
  '',
  'Runs the Work Board Protocol v0.1 conformance suite against an adapter.',
  '',
  'Options:',
  '  --reference         run against the reference board from @flyer103/work-board-protocol',
  '  --adapter <path>    module exporting an adapter object, a default adapter, createAdapter() or an adapter factory',
  '  --json              print machine-readable JSON results',
  '  --lease-ms <ms>     lease duration used by the suite in milliseconds (default ' + DEFAULT_LEASE_MS + ')',
  '  -h, --help          show this help',
].join('\n')

function usageError(message) {
  const error = new Error(message)
  error.usage = true
  return error
}

function parseLeaseMs(raw) {
  if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) throw usageError('--lease-ms must be a positive integer')
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value <= 0) throw usageError('--lease-ms must be a positive integer')
  return value
}

function parseArgs(argv) {
  const args = { mode: null, adapterPath: null, json: false, leaseMs: undefined, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (token === '-h' || token === '--help') {
      args.help = true
      continue
    }
    if (token === '--json') {
      args.json = true
      continue
    }
    if (token === '--reference') {
      if (args.mode === 'adapter') throw usageError('use either --reference or --adapter, not both')
      args.mode = 'reference'
      continue
    }
    if (token === '--adapter' || token.startsWith('--adapter=')) {
      if (args.mode === 'reference') throw usageError('use either --reference or --adapter, not both')
      let value
      if (token === '--adapter') {
        value = argv[index + 1]
        if (value === undefined || value.startsWith('--')) throw usageError('--adapter requires a path')
        index += 1
      } else {
        value = token.slice('--adapter='.length)
        if (value.length === 0) throw usageError('--adapter requires a path')
      }
      args.mode = 'adapter'
      args.adapterPath = value
      continue
    }
    if (token === '--lease-ms' || token.startsWith('--lease-ms=')) {
      let value
      if (token === '--lease-ms') {
        value = argv[index + 1]
        if (value === undefined) throw usageError('--lease-ms requires a positive integer')
        index += 1
      } else {
        value = token.slice('--lease-ms='.length)
      }
      args.leaseMs = parseLeaseMs(value)
      continue
    }
    throw usageError('unknown argument: ' + token)
  }
  if (args.help) return args
  if (args.mode === null) throw usageError('specify --reference or --adapter <path>')
  return args
}

function isAdapterObject(value) {
  return Boolean(value) && typeof value === 'object' && typeof value.createTask === 'function'
}

async function instantiateCandidate(candidate, label) {
  if (isAdapterObject(candidate)) return candidate
  if (typeof candidate === 'function') {
    const result = await candidate()
    if (isAdapterObject(result)) return result
    throw new Error(label + ' factory did not return an adapter object')
  }
  if (candidate && typeof candidate === 'object' && typeof candidate.createAdapter === 'function') {
    const result = await candidate.createAdapter()
    if (isAdapterObject(result)) return result
    throw new Error(label + '.createAdapter() did not return an adapter object')
  }
  return null
}

async function resolveModuleAdapter(module, label) {
  if (isAdapterObject(module)) return module
  const candidates = []
  if (module.default !== undefined) candidates.push([module.default, label + ' default export'])
  if (module.createAdapter !== undefined) candidates.push([module.createAdapter, label + ' createAdapter export'])
  if (module.adapter !== undefined) candidates.push([module.adapter, label + ' adapter export'])
  for (const [candidate, candidateLabel] of candidates) {
    const adapter = await instantiateCandidate(candidate, candidateLabel)
    if (adapter) return adapter
  }
  throw new Error(label + ' does not export an adapter object, a default adapter, or a createAdapter factory')
}

async function loadReferenceTarget() {
  let module
  try {
    module = await import('@flyer103/work-board-protocol')
  } catch (error) {
    throw usageError('failed to import @flyer103/work-board-protocol: ' + (error && error.message ? error.message : String(error)))
  }
  if (typeof module.createReferenceBoard !== 'function') {
    throw usageError('@flyer103/work-board-protocol does not export createReferenceBoard')
  }
  const adapter = await module.createReferenceBoard()
  return { adapter, target: 'reference board (@flyer103/work-board-protocol)' }
}

async function loadAdapterTarget(specifier) {
  const absolute = resolve(process.cwd(), specifier)
  let module
  try {
    module = await import(pathToFileURL(absolute).href)
  } catch (error) {
    throw usageError('failed to load adapter module ' + absolute + ': ' + (error && error.message ? error.message : String(error)))
  }
  try {
    const adapter = await resolveModuleAdapter(module, absolute)
    return { adapter, target: specifier }
  } catch (error) {
    throw usageError(error && error.message ? error.message : String(error))
  }
}

async function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (error) {
    if (error && error.usage) {
      process.stderr.write('conformance: ' + error.message + '\n\n' + USAGE + '\n')
      return 2
    }
    throw error
  }
  if (args.help) {
    process.stdout.write(USAGE + '\n')
    return 0
  }
  let loaded
  try {
    loaded = args.mode === 'reference' ? await loadReferenceTarget() : await loadAdapterTarget(args.adapterPath)
  } catch (error) {
    if (error && error.usage) {
      process.stderr.write('conformance: ' + error.message + '\n')
      return 2
    }
    process.stderr.write('conformance: ' + (error && error.message ? error.message : String(error)) + '\n')
    return 1
  }
  const missing = missingAdapterMethods(loaded.adapter)
  if (missing.length > 0) {
    process.stderr.write('conformance: adapter is missing required method(s): ' + missing.join(', ') + '\n')
    return 2
  }
  const options = {}
  if (args.leaseMs !== undefined) options.leaseMs = args.leaseMs
  let result
  try {
    result = await runConformance(loaded.adapter, options)
  } catch (error) {
    process.stderr.write('conformance: ' + (error && error.message ? error.message : String(error)) + '\n')
    return 1
  }
  if (args.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  } else {
    process.stdout.write(formatResult(result, {
      target: loaded.target,
      leaseMs: args.leaseMs === undefined ? DEFAULT_LEASE_MS : args.leaseMs,
    }) + '\n')
  }
  return result.ok ? 0 : 1
}

try {
  const code = await main()
  process.exitCode = code
} catch (error) {
  process.stderr.write('conformance: unexpected error: ' + (error && error.stack ? error.stack : String(error)) + '\n')
  process.exitCode = 1
}
