import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { markdownToHtml, sanitizeFragment } from '../bin/inbox-page.mjs'

test('markdown renders headings, lists, tables, links, bold, code and details', () => {
  const html = markdownToHtml([
    '## Plan', '', '- **A** and `x<y`', '- [doc](https://example.com)', '', '1. first', '2. second', '',
    '| Option | Cost |', '|---|---:|', '| A | 1 |', '', '<details><summary>More</summary>', '', 'Line one', 'line two', '', '</details>', '', '```', '<b>raw</b>', '```',
  ].join('\n'))
  assert.match(html, /<h2>Plan<\/h2>/)
  assert.match(html, /<ul><li><strong>A<\/strong> and <code>x&lt;y<\/code><\/li><li><a href="https:\/\/example.com">doc<\/a><\/li><\/ul>/)
  assert.match(html, /<ol><li>first<\/li><li>second<\/li><\/ol>/)
  assert.match(html, /<thead><tr><th>Option<\/th><th>Cost<\/th><\/tr><\/thead><tbody><tr><td>A<\/td><td>1<\/td><\/tr><\/tbody>/)
  assert.match(html, /<details><summary>More<\/summary>\n<p>Line one<br>line two<\/p>\n<\/details>/)
  assert.match(html, /<pre><code>&lt;b&gt;raw&lt;\/b&gt;<\/code><\/pre>/)
})

test('fragments lose style, script, event handlers and javascript links', () => {
  const html = sanitizeFragment('<style>p{color:#fff}</style><div class="ok" style="background:#fff" onclick="x()">Hi</div><script>alert(1)</script><link rel="stylesheet" href="a.css"><a href="javascript:alert(1)">x</a>')
  assert.equal(html, '<div class="ok">Hi</div><a href="#">x</a>')
  assert.doesNotMatch(sanitizeFragment('<scr<script>ipt>alert(1)</scr</script>ipt><p st style="a"yle="color:red">x</p>'), /<script|style=/i)
})

test('CLI wraps --body-path in the shared page and stores it under pages/', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bot-inbox-test-'))
  try {
    const body = path.join(dir, 'body.html')
    await writeFile(body, '<p style="color:white">Body</p><script>x()</script>')
    const args = ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example<Bot>', '--kind', 'report', '--title', 'Report', '--summary', 'Done.\nPlease read.']
    const id = execFileSync(process.execPath, [...args, '--body-path', body], { encoding: 'utf8' }).split('\n')[0]
    const item = JSON.parse(await readFile(path.join(dir, `${id}.json`), 'utf8'))
    assert.match(item.htmlPath, new RegExp(`^${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/pages/\\d{8}-${id.slice(0, 8)}\\.html$`))
    const page = await readFile(item.htmlPath, 'utf8')
    assert.match(page, /prefers-color-scheme: dark/)
    assert.match(page, /<h1>Report<\/h1>/)
    assert.match(page, /Example&lt;Bot&gt;/)
    assert.match(page, /<p>Done.<\/p>\n    <p>Please read.<\/p>/)
    assert.match(page, /<p>Body<\/p>/)
    assert.doesNotMatch(page, /color:white|<script/)
    assert.match(spawnSync(process.execPath, [...args, '--body-path', path.join(dir, 'body.txt')], { encoding: 'utf8' }).stderr, /\.md or \.html/)
    assert.match(spawnSync(process.execPath, [...args, '--body-path', body, '--url', 'https://example.com'], { encoding: 'utf8' }).stderr, /exactly one/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})
