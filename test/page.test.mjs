import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { inboxDir } from './inbox-dir.mjs'
import { execFileSync, spawnSync } from 'node:child_process'
import { markdownToHtml, renderPage, sanitizeFragment } from '../bin/inbox-page.mjs'
import { normalizeQuestions } from '../src/questions.mjs'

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
  const dir = await inboxDir('en')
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
    assert.doesNotMatch(page, /color:white|x\(\)/)
    assert.match(spawnSync(process.execPath, [...args, '--body-path', path.join(dir, 'body.txt')], { encoding: 'utf8' }).stderr, /\.md or \.html/)
    assert.match(spawnSync(process.execPath, [...args, '--body-path', body, '--url', 'https://example.com'], { encoding: 'utf8' }).stderr, /exactly one/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

const THREE_QUESTIONS = normalizeQuestions([
  { id: 'first', text: 'First question ($& literal)', options: [{ label: 'One', recommended: true }, { label: 'Two' }], reason: 'Clear reason' },
  { text: 'Second question', options: [{ label: 'Alpha' }, { label: 'Beta' }] },
  { id: 'third', text: 'Third question', options: [{ label: 'Yes' }, { label: 'No' }] }
])

test('inline {{question:<id>}} markers place questions in place and leave unplaced ones after the body in JSON order', () => {
  const body = [
    '## Section A',
    '',
    'See `{{question:first}}` and inline {{question:first}} text.',
    '{{question:2}}',
    '',
    '## Section B',
    '',
    '<div style="color:red" onclick="bad()">Safe text</div>',
    '<script>evil()</script>',
    '<!--inbox-q:fake:0-->'
  ].join('\n')
  const page = renderPage({ title: 'Design', bot: 'Bot', createdAt: new Date('2026-12-28T00:00:00Z'), summary: 'Summary line.', body, format: 'markdown', questions: THREE_QUESTIONS, language: 'ja' })
  const askStart = page.indexOf('<div class="ask">')
  const askBox = page.slice(askStart, page.indexOf('\n  </div>', askStart))
  assert.match(askBox, /決めてほしいことが 3 件あります。本文を読みながら、その場で答えてください/)
  assert.doesNotMatch(askBox, /<a\b/)
  assert.doesNotMatch(page, /color:red|bad\(\)|evil\(\)/)
  assert.match(page, /<code>\{\{question:first\}\}<\/code>/)
  assert.match(page, /inline \{\{question:first\}\} text/)
  assert.equal((page.match(/<fieldset class="question"/g) ?? []).length, 3)
  assert.equal((page.match(/<textarea name="note" /g) ?? []).length, 1)
  assert.equal((page.match(/<button type="submit">/g) ?? []).length, 1)
  assert.equal((page.match(/<p class="answer-status" role="status">/g) ?? []).length, 1)
  assert.match(page, /First question \(\$&#38;|First question \(\$&amp; literal\)/)
  const posSectionA = page.indexOf('<h2>Section A</h2>')
  const posQ2 = page.indexOf('data-question="2"')
  const posSectionB = page.indexOf('<h2>Section B</h2>')
  const posForm = page.indexOf('<form class="questions" data-version=')
  const posQ1 = page.indexOf('data-question="first"')
  const posQ3 = page.indexOf('data-question="third"')
  assert.ok(posSectionA < posQ2 && posQ2 < posSectionB && posSectionB < posForm && posForm < posQ1 && posQ1 < posQ3, 'placed question stays inline; unplaced questions follow body in JSON order')
})

test('pages without markers put all questions after the body, and placing all questions hides the extra heading', () => {
  const noMarkers = renderPage({ title: 'Design', bot: 'Bot', createdAt: new Date('2026-12-28T00:00:00Z'), summary: 'Summary.', body: '## Intro\n\nBody text', format: 'markdown', questions: THREE_QUESTIONS, language: 'en' })
  assert.ok(noMarkers.indexOf('Body text') < noMarkers.indexOf('<form class="questions" data-version='))
  assert.match(noMarkers, /<h2>Your decisions<\/h2>/)
  assert.match(noMarkers, /Decisions to make: 3\. Answer each one as you read\./)

  const allPlaced = renderPage({ title: 'Design', bot: 'Bot', createdAt: new Date('2026-12-28T00:00:00Z'), summary: 'Summary.', body: '{{question:first}}\n\n{{question:2}}\n\n{{question:third}}', format: 'markdown', questions: THREE_QUESTIONS, language: 'en' })
  assert.doesNotMatch(allPlaced, /<h2>Your decisions<\/h2>/)
  assert.match(allPlaced, /<form class="questions questions-footer" data-version=/)
  assert.equal((allPlaced.match(/<fieldset class="question"/g) ?? []).length, 3)

  const htmlBody = renderPage({ title: 'Design', bot: 'Bot', createdAt: new Date('2026-12-28T00:00:00Z'), summary: 'Summary.', body: '<p>HTML body</p>\n{{question:first}}', format: 'html', questions: THREE_QUESTIONS, language: 'en' })
  assert.ok(htmlBody.indexOf('<p>HTML body</p>') < htmlBody.indexOf('<form class="questions" data-version='))
  assert.equal((htmlBody.match(/<fieldset class="question"/g) ?? []).length, 3)
})

test('markers inside fenced code blocks are never replaced or rejected', () => {
  const body = [
    '```markdown',
    '{{question:missing}}',
    '{{question:first}}',
    '{{question:first}}',
    '```',
    '',
    '~~~',
    '{{question:also-missing}}',
    '~~~',
    '',
    '{{question:first}}'
  ].join('\n')
  const page = renderPage({ title: 'Code', bot: 'Bot', createdAt: new Date('2026-12-28T00:00:00Z'), summary: 'Summary.', body, format: 'markdown', questions: [THREE_QUESTIONS[0]], language: 'en' })
  assert.match(page, /<pre><code>\{\{question:missing\}\}\n\{\{question:first\}\}\n\{\{question:first\}\}<\/code><\/pre>/)
  assert.match(page, /<pre><code>\{\{question:also-missing\}\}<\/code><\/pre>/)
  assert.equal((page.match(/<fieldset class="question"/g) ?? []).length, 1)
})

test('inbox-add rejects unknown or duplicate question markers without creating files, in both languages', async () => {
  for (const [language, unknownPattern, duplicatePattern] of [
    ['ja', /本文の \{\{question:nope\}\} に当たる問いがありません/, /本文に \{\{question:first\}\} が 2 回以上あります/],
    ['en', /Body marker \{\{question:nope\}\} does not match any question/, /Body marker \{\{question:first\}\} appears more than once/]
  ]) {
    const dir = await inboxDir(language)
    try {
      const qPath = path.join(dir, 'q.json')
      await writeFile(qPath, JSON.stringify([{ id: 'first', text: 'Q1', options: [{ label: 'A' }, { label: 'B' }] }]))
      const unknownBody = path.join(dir, 'unknown.md')
      await writeFile(unknownBody, '## Intro\n\n{{question:nope}}\n')
      const dupBody = path.join(dir, 'dup.md')
      await writeFile(dupBody, '{{question:first}}\n\n{{question:first}}\n')
      const base = ['bin/inbox-add.mjs', '--dir', dir, '--bot', 'Example', '--kind', 'design', '--title', 'T', '--summary', 'S']

      const badUnknown = spawnSync(process.execPath, [...base, '--body-path', unknownBody, '--questions-path', qPath], { encoding: 'utf8' })
      assert.equal(badUnknown.status, 1)
      assert.match(badUnknown.stderr, unknownPattern)

      const badDup = spawnSync(process.execPath, [...base, '--body-path', dupBody, '--questions-path', qPath], { encoding: 'utf8' })
      assert.equal(badDup.status, 1)
      assert.match(badDup.stderr, duplicatePattern)

      const badWithoutQuestions = spawnSync(process.execPath, [...base, '--body-path', unknownBody], { encoding: 'utf8' })
      assert.equal(badWithoutQuestions.status, 1)
      assert.match(badWithoutQuestions.stderr, unknownPattern)

      const entries = (await readdir(dir)).filter((name) => name !== '.language' && name !== 'q.json' && name !== 'unknown.md' && name !== 'dup.md')
      assert.deepEqual(entries, [], 'failed runs create neither entry JSON nor pages/')
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
})

test('body elements with colliding ids or data-question cannot hijack the answer form or question boxes', () => {
  const body = [
    '<h2 id="answers">Answers</h2>',
    '<p id="answer-status">Body status</p>',
    '<p id="unanswered">Body unanswered</p>',
    '<div id="question-first">Body anchor</div>',
    '<fieldset data-question="first"><input type="radio" name="choice:first" value="A" checked></fieldset>',
    '',
    '{{question:first}}'
  ].join('\n')
  const page = renderPage({ title: 'Collision', bot: 'Bot', createdAt: new Date('2026-12-28T00:00:00Z'), summary: 'Summary.', body, format: 'markdown', questions: THREE_QUESTIONS.slice(0, 2), language: 'en' })
  const scriptBlock = page.slice(page.indexOf('<script>'), page.indexOf('</script>'))
  assert.doesNotMatch(scriptBlock, /getElementById\(['"](?:answers|answer-status|unanswered)['"]\)/, 'script must not grab elements by colliding document IDs')
  assert.match(scriptBlock, /currentScript\.previousElementSibling/, 'script must anchor to its own form')
  const nonceMatch = /data-inbox-q="([a-f0-9]+)"/.exec(page)
  assert.ok(nonceMatch, 'rendered question fieldsets carry a per-render token')
  const nonce = nonceMatch[1]
  assert.equal((page.match(new RegExp(`data-inbox-q="${nonce}"`, 'g')) ?? []).length, 2, 'only rendered questions carry the token')
  assert.match(scriptBlock, new RegExp(`data-inbox-q`), 'script scopes question lookups by the per-render token')
  assert.equal((page.match(/id="question-first"/g) ?? []).length, 1, 'rendered question id does not collide with body id="question-first"')
})

test('indented fenced code blocks (up to 3 spaces) ignore markers inside and place markers after closing', () => {
  const body = [
    'Paragraph right before indented fence',
    '  ```markdown',
    '  {{question:missing}}',
    '  {{question:first}}',
    '  ```',
    '',
    '   ~~~',
    '   {{question:also-missing}}',
    '   ~~~',
    '',
    '```',
    '{{question:first}}',
    '   ```',
    '',
    '{{question:first}}'
  ].join('\n')
  const page = renderPage({ title: 'Indented', bot: 'Bot', createdAt: new Date('2026-12-28T00:00:00Z'), summary: 'Summary.', body, format: 'markdown', questions: [THREE_QUESTIONS[0]], language: 'en' })
  assert.match(page, /<p>Paragraph right before indented fence<\/p>\n<pre><code>  \{\{question:missing\}\}\n  \{\{question:first\}\}<\/code><\/pre>/)
  assert.match(page, /<pre><code>   \{\{question:also-missing\}\}<\/code><\/pre>/)
  assert.match(page, /<pre><code>\{\{question:first\}\}<\/code><\/pre>/)
  assert.equal((page.match(/<fieldset class="question"/g) ?? []).length, 1)
  assert.ok(page.lastIndexOf('</code></pre>') < page.indexOf('<fieldset class="question"'), 'marker after indented closing fence is placed outside the code block')
})

test('markers inside single-line and multi-line HTML comments are neither validated nor placed', () => {
  const body = [
    '<!-- {{question:missing}} -->',
    '<!--',
    '{{question:first}}',
    '',
    '{{question:missing}}',
    '-->',
    'HTML comments start with `<!--` in Markdown.',
    '{{question:2}}',
    'Intro text <!-- comment',
    '{{question:third}}',
    '{{question:2}}',
    '-->',
    'After comment.'
  ].join('\n')
  const page = renderPage({ title: 'Comments', bot: 'Bot', createdAt: new Date('2026-12-28T00:00:00Z'), summary: 'Summary.', body, format: 'markdown', questions: THREE_QUESTIONS, language: 'en' })
  assert.equal((page.match(/<fieldset class="question"/g) ?? []).length, 3)
  const formStart = page.indexOf('<form class="questions"')
  const beforeForm = page.slice(0, formStart)
  const inForm = page.slice(formStart)
  assert.match(beforeForm, /<!--\n\{\{question:first\}\}\n\n\{\{question:missing\}\}\n-->/, 'multi-line comment keeps its raw marker text')
  assert.match(beforeForm, /data-question="2"/, 'question 2 after inline backtick `<!--` is placed inline')
  assert.doesNotMatch(beforeForm, /data-question="first"/, 'commented-out question 1 is not placed in the body')
  assert.doesNotMatch(beforeForm, /data-question="third"/, 'mid-line commented-out question 3 is not placed in the body')
  assert.match(inForm, /data-question="first"[\s\S]*data-question="third"/, 'commented-only questions fall back after the body in JSON order')
})
