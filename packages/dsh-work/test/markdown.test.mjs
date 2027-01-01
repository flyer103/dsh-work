import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const clientPath = path.join(__dirname, '..', 'lib', 'client.js')
const source = fs.readFileSync(clientPath, 'utf8')

function createReactStub() {
  return {
    createElement(type, props, ...children) { return { type, props: props || null, children } },
    useState(initial) { return [typeof initial === 'function' ? initial() : initial, function () {}] },
    useEffect() {},
    useCallback(fn) { return fn },
    useRef(initial) { return { current: initial } },
    useMemo(fn) { return fn() },
  }
}

function loadClient() {
  let definition = null
  const previousWindow = globalThis.window
  globalThis.window = { __ModuleLoader__: { load(def) { definition = def } } }
  try {
    new Function(source)()
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  }
  assert.ok(definition, 'client bundle must call window.__ModuleLoader__.load')
  const requireStub = function (id) {
    if (id === 'react') return createReactStub()
    throw new Error('unexpected require: ' + id)
  }
  return definition.factory(requireStub)
}

function walk(node, visit) {
  if (node == null || node === false) return
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit)
    return
  }
  if (typeof node !== 'object') return
  visit(node)
  walk(node.children, visit)
}

function collectText(node) {
  if (node == null || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(collectText).join('')
  if (typeof node === 'object') return collectText(node.children)
  return ''
}

function findAll(nodes, type) {
  const found = []
  walk(nodes, function (entry) {
    if (entry.type === type) found.push(entry)
  })
  return found
}

function typesOf(nodes) {
  const types = []
  walk(nodes, function (entry) {
    if (typeof entry.type === 'string') types.push(entry.type)
  })
  return types
}

test('markdown renderer covers headings, paragraphs, lists, code, emphasis, links and quotes', () => {
  const api = loadClient().__internals
  const heading = api.renderMarkdown('# Title\n\n## Subtitle')
  assert.equal(heading[0].type, 'h1')
  assert.equal(collectText(heading[0]), 'Title')
  assert.equal(heading[1].type, 'h2')
  assert.equal(collectText(heading[1]), 'Subtitle')

  const para = api.renderMarkdown('Hello world\nstill same paragraph')
  assert.equal(para[0].type, 'p')
  assert.equal(collectText(para[0]), 'Hello world still same paragraph')

  const bullets = api.renderMarkdown('- one\n- two\n  - nested\n- three')
  assert.equal(bullets[0].type, 'ul')
  assert.equal(bullets[0].children.length, 3)
  assert.equal(collectText(bullets[0].children[0]), 'one')
  const nested = findAll(bullets[0].children[1], 'ul')
  assert.equal(nested.length, 1)
  assert.equal(collectText(nested[0]), 'nested')

  const numbered = api.renderMarkdown('1. first\n2. second\n   1. nested')
  assert.equal(numbered[0].type, 'ol')
  assert.equal(numbered[0].children.length, 2)
  assert.equal(findAll(numbered[0].children[1], 'ol').length, 1)

  const code = api.renderMarkdown('Use `renderMarkdown` please')
  const codes = findAll(code, 'code')
  assert.equal(codes.length, 1)
  assert.equal(collectText(codes[0]), 'renderMarkdown')

  const fence = api.renderMarkdown('```js\nconst x = 1\n```')
  assert.equal(fence[0].type, 'pre')
  assert.equal(collectText(fence[0]), 'const x = 1')

  const emph = api.renderMarkdown('**bold** and *italic* plus __also__')
  assert.equal(findAll(emph, 'strong').length, 2)
  assert.equal(collectText(findAll(emph, 'strong')[0]), 'bold')
  assert.equal(findAll(emph, 'em').length, 1)
  assert.equal(collectText(findAll(emph, 'em')[0]), 'italic')

  const snake = api.renderMarkdown('call parse_retry_after and model_invisible_retry')
  assert.equal(collectText(snake), 'call parse_retry_after and model_invisible_retry')
  assert.equal(findAll(snake, 'em').length, 0)
  assert.equal(findAll(snake, 'strong').length, 0)

  const paths = api.renderMarkdown('see a_b/c_d.rs and src/foo_bar.rs')
  assert.equal(collectText(paths), 'see a_b/c_d.rs and src/foo_bar.rs')
  assert.equal(findAll(paths, 'em').length, 0)
  assert.equal(findAll(paths, 'strong').length, 0)

  const dunder = api.renderMarkdown('override __init__ in the class')
  assert.equal(findAll(dunder, 'strong').length, 1)
  assert.equal(collectText(findAll(dunder, 'strong')[0]), 'init')
  assert.equal(collectText(dunder), 'override init in the class')

  const dunderCode = api.renderMarkdown('override `__init__` in the class')
  assert.equal(collectText(findAll(dunderCode, 'code')[0]), '__init__')
  assert.equal(findAll(dunderCode, 'strong').length, 0)

  const intrawordStrong = api.renderMarkdown('foo__init__bar')
  assert.equal(collectText(intrawordStrong), 'foo__init__bar')
  assert.equal(findAll(intrawordStrong, 'strong').length, 0)
  assert.equal(findAll(intrawordStrong, 'em').length, 0)

  const starIntraword = api.renderMarkdown('foo*bar*baz')
  assert.equal(findAll(starIntraword, 'em').length, 1)
  assert.equal(collectText(findAll(starIntraword, 'em')[0]), 'bar')
  assert.equal(collectText(starIntraword), 'foobarbaz')

  const underEmph = api.renderMarkdown('use _italic_ here')
  assert.equal(findAll(underEmph, 'em').length, 1)
  assert.equal(collectText(findAll(underEmph, 'em')[0]), 'italic')

  const link = api.renderMarkdown('See [docs](https://example.com/docs)')
  const anchors = findAll(link, 'a')
  assert.equal(anchors.length, 1)
  assert.equal(anchors[0].props.href, 'https://example.com/docs')
  assert.equal(anchors[0].props.target, '_blank')
  assert.match(String(anchors[0].props.rel), /noopener/)
  assert.equal(collectText(anchors[0]), 'docs')

  const quote = api.renderMarkdown('> quoted **text**')
  assert.equal(quote[0].type, 'blockquote')
  assert.equal(collectText(quote[0]), 'quoted text')
  assert.equal(findAll(quote, 'strong').length, 1)
})

test('markdown renderer degrades unknown syntax and keeps Chinese text', () => {
  const api = loadClient().__internals
  const unknown = api.renderMarkdown('| a | b |\n| --- | --- |\n![img](https://example.com/x.png)')
  assert.ok(collectText(unknown).includes('| a | b |'))
  assert.ok(collectText(unknown).includes('![img](https://example.com/x.png)'))
  assert.equal(findAll(unknown, 'table').length, 0)
  assert.equal(findAll(unknown, 'img').length, 0)

  const zh = api.renderMarkdown('## 背景\n\n需要**安全**渲染，并支持 `代码`。\n\n- 列表一项\n- 列表二项')
  assert.equal(zh[0].type, 'h2')
  assert.equal(collectText(zh[0]), '背景')
  assert.ok(collectText(zh).includes('需要安全渲染'))
  assert.equal(findAll(zh, 'ul')[0].children.length, 2)
})

test('markdown renderer never emits raw HTML and rejects unsafe links', () => {
  const api = loadClient().__internals
  const script = api.renderMarkdown('<script>alert(1)</script>')
  assert.equal(findAll(script, 'script').length, 0)
  assert.equal(collectText(script), '<script>alert(1)</script>')
  assert.ok(!typesOf(script).includes('script'))

  const html = api.renderMarkdown('Hello <b>world</b> <img src=x onerror=alert(1)>')
  assert.equal(findAll(html, 'b').length, 0)
  assert.equal(findAll(html, 'img').length, 0)
  assert.equal(collectText(html), 'Hello <b>world</b> <img src=x onerror=alert(1)>')

  const js = api.renderMarkdown('[click](javascript:alert(1))')
  assert.equal(findAll(js, 'a').length, 0)
  assert.equal(collectText(js), '[click](javascript:alert(1))')

  const data = api.renderMarkdown('[x](data:text/html,hi)')
  assert.equal(findAll(data, 'a').length, 0)
  assert.equal(collectText(data), '[x](data:text/html,hi)')

  const mixed = api.renderMarkdown('[ok](https://example.com) and [bad](javascript:alert(1))')
  assert.equal(findAll(mixed, 'a').length, 1)
  assert.equal(findAll(mixed, 'a')[0].props.href, 'https://example.com')
  assert.ok(collectText(mixed).includes('[bad](javascript:alert(1))'))

  assert.equal(api.isSafeHttpUrl('https://example.com'), true)
  assert.equal(api.isSafeHttpUrl('http://example.com/path'), true)
  assert.equal(api.isSafeHttpUrl('javascript:alert(1)'), false)
  assert.equal(api.isSafeHttpUrl('JAVASCRIPT:alert(1)'), false)
  assert.equal(api.isSafeHttpUrl('data:text/html,hi'), false)
  assert.equal(api.isSafeHttpUrl('https://example.com/<script>'), false)
  assert.equal(api.isSafeHttpUrl(' https://example.com'), true)
})

test('card snippet prefers blocked reason, then rejection, then result summary', () => {
  const api = loadClient().__internals
  assert.equal(api.cardSnippet({
    status: 'blocked',
    lastError: 'Need the lease timeout?\nsecond line',
    result: { summary: 'done', rejectionReason: 'nope' },
  }), 'Need the lease timeout?')
  assert.equal(api.cardSnippet({
    status: 'open',
    result: { summary: '## Finished the work\nmore', rejectionReason: 'Please add **tests**' },
  }), 'Please add tests')
  const tEn = function (key) { return api.EN[key] || key }
  const tZh = function (key) { return api.ZH[key] || key }
  assert.equal(api.cardSnippet({
    status: 'blocked',
    lastError: 'Need the lease timeout?\nsecond line',
    result: { summary: 'done', rejectionReason: 'nope' },
  }, tEn), 'Question: Need the lease timeout?')
  assert.equal(api.cardSnippet({
    status: 'blocked',
    lastError: '需要确认权限口径',
  }, tZh), '提问：需要确认权限口径')
  assert.equal(api.cardSnippet({
    status: 'open',
    result: { summary: '## Finished the work\nmore', rejectionReason: 'Please add **tests**' },
  }, tEn), 'Rejected: Please add tests')
  assert.equal(api.cardSnippet({
    status: 'open',
    result: { summary: '已替换提示', rejectionReason: '提示仍缺少下一步操作' },
  }, tZh), '驳回：提示仍缺少下一步操作')
  assert.equal(api.cardSnippet({
    status: 'review',
    result: { summary: '## 完成情况\n\n已实现渲染' },
  }, tZh), '完成情况')
  assert.equal(api.cardSnippet({ status: 'open', description: 'full description should stay off the card' }), '')
  assert.equal(api.firstContentLine('```js\ncode\n```\nVisible line'), 'Visible line')
  assert.equal(api.isLongSection(Array.from({ length: 13 }, (_, i) => 'line ' + (i + 1)).join('\n')), true)
  assert.equal(api.isLongSection('short'), false)
})

test('client rendering uses markdown helpers and keeps cards free of full descriptions', () => {
  assert.ok(source.includes('function renderMarkdown'))
  assert.ok(source.includes('MarkdownSection'))
  assert.ok(source.includes('dw-card-snippet'))
  assert.ok(source.includes('dw-evidence-list'))
  assert.ok(source.includes("rel: 'noopener noreferrer'"))
  assert.ok(!source.includes('dangerouslySetInnerHTML'))
  assert.ok(!source.includes('innerHTML'))
  const taskCardSource = source.slice(source.indexOf('function TaskCard'), source.indexOf('function TaskBoard'))
  assert.ok(taskCardSource.includes('cardSnippet'))
  assert.ok(taskCardSource.includes("t('status.' + task.status)") || taskCardSource.includes('statusLabel'))
  assert.ok(!taskCardSource.includes('task.description'))
  const api = loadClient().__internals
  assert.ok(api.CSS.includes('.dw-md-pre'))
  assert.ok(api.CSS.includes('.dw-collapse--clamped'))
  assert.ok(api.CSS.includes('--dsw-alias-label-primary'))
  assert.equal(api.EN['detail.showMore'], 'Show more')
  assert.equal(api.ZH['detail.showMore'], '展开')
  assert.notEqual(api.EN['card.attemptN'], api.ZH['card.attemptN'])
})
