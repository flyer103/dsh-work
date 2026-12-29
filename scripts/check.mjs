import { execFileSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const skip = new Set(['node_modules', '.git', 'coverage', '.plugin-market'])
const files = []
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue
    const full = join(dir, name)
    const info = statSync(full)
    if (info.isDirectory()) walk(full)
    else if (full.endsWith('.js') || full.endsWith('.mjs')) files.push(full)
  }
}
walk(root)
for (const file of files.sort()) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' })
}
console.log(`checked ${files.length} JavaScript files`)
