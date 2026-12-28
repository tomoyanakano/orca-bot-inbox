import './free-port.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import activate, { deactivate } from '../src/worker.mjs'
import { cliLanguage } from '../src/language.mjs'
import { languageOf, messages } from '../src/messages.mjs'
import { inboxDir } from './inbox-dir.mjs'

const JAPANESE = /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/
const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort()

test('both languages have every message with the same placeholders, and English has no Japanese', () => {
  assert.deepEqual(Object.keys(messages.ja).sort(), Object.keys(messages.en).sort())
  for (const [key, text] of Object.entries(messages.en)) {
    assert.ok(text.trim() && messages.ja[key].trim(), key)
    assert.deepEqual(placeholders(messages.ja[key]), placeholders(text), key)
    assert.doesNotMatch(text, JAPANESE, key)
  }
})

test('no Japanese text is left outside the message table', async () => {
  for (const dir of ['src', 'bin']) for (const name of await readdir(dir)) {
    if (name === 'messages.mjs' || /\.(test|check)\./.test(name)) continue
    assert.doesNotMatch(await readFile(path.join(dir, name), 'utf8'), JAPANESE, name)
  }
})

test('the OS language picks Japanese only when it comes first', () => {
  assert.equal(languageOf('(\n    "ja-JP",\n    "en-US"\n)\n'), 'ja')
  assert.equal(languageOf('(\n    en,\n    ja\n)\n'), 'en')
  for (const [locale, language] of [['ja', 'ja'], ['ja_JP.UTF-8', 'ja'], ['fr-FR', 'en'], ['C', 'en'], ['', 'en']]) assert.equal(languageOf(locale), language)
})

test('the plugin setting reaches the CLI, new pages, the panel and the answers', async () => {
  const dir = await inboxDir('auto')
  let language = 'en', changed
  const handlers = new Map(), tooltips = []
  const cli = (name, ...args) => spawnSync(process.execPath, [`bin/${name}.mjs`, '--dir', dir, ...args], { encoding: 'utf8' })
  const apply = async (next) => {
    language = next
    changed()
    for (let i = 0; i < 100 && (await readFile(path.join(dir, '.language'), 'utf8')).trim() !== next; i++) await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(await cliLanguage(dir), next)
  }
  activate({
    settings: { get: async (key) => key === 'language' ? language : dir, onDidChange: (fn) => { changed = fn; return { dispose() {} } } },
    host: { call: async (_method, { tooltip }) => { tooltips.push(tooltip) } },
    log: () => {}, panels: { handle: (name, fn) => handlers.set(name, fn), post: () => {} }
  })
  try {
    await writeFile(path.join(dir, 'b.md'), 'Body')
    await writeFile(path.join(dir, 'q.json'), JSON.stringify([{ text: 'Which?', reason: 'Fast', options: [{ label: 'One', recommended: true }, { label: 'Two' }] }]))
    const add = () => cli('inbox-add', '--bot', 'Example', '--kind', 'report', '--title', 'T', '--summary', 'S', '--body-path', path.join(dir, 'b.md'), '--questions-path', path.join(dir, 'q.json')).stdout.trim().split('\n')
    const post = async (link, query, body) => (await (await fetch(link.replace('?', '/answer?') + query, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json())

    await apply('en')
    const [id, link, markdown] = add(), page = await (await fetch(link)).text()
    assert.equal(markdown, `[Open "T" in Bot Inbox](${link})`)
    assert.match(page, /<html lang="en">/)
    assert.match(page, /Decisions to make: 1\. Answer each one as you read\./)
    assert.match(page, /Unanswered questions:/)
    assert.doesNotMatch(page, JAPANESE)
    assert.match(cli('inbox-read', id).stdout, /Status: open \(unread, version 1\)\nAnswer: none yet/)
    assert.equal((await post(link, '&lang=en', {})).error, messages.en.answerEmpty)
    assert.equal((await post(link, '', {})).error, messages.ja.answerEmpty, 'pages from before the setting are Japanese')
    assert.equal((await handlers.get('inbox.list')()).language, 'en')
    await assert.rejects(handlers.get('inbox.open')({ id: 'missing' }), /No entry missing/)

    await apply('ja')
    const [, japaneseLink] = add(), japanesePage = await (await fetch(japaneseLink)).text()
    assert.match(japanesePage, /<html lang="ja">/)
    assert.match(japanesePage, /決めてほしいことが 1 件あります。本文を読みながら、その場で答えてください/)
    assert.match(japanesePage, /まだ答えていない問い:/)
    assert.match(await (await fetch(link)).text(), /<html lang="en">/, 'a saved page keeps its language')
    assert.equal((await post(link, '&lang=en', { choices: { 1: 'B' } })).answer.choices[1], 'B')
    assert.match(cli('inbox-read', id).stdout, /状態: 回答済み（未読、版 1）[\s\S]*問い 1\. Which\?\n答え: B: Two/)
    assert.equal((await handlers.get('inbox.list')()).language, 'ja')
    await assert.rejects(handlers.get('inbox.open')({ id: 'missing' }), /missing は .* にありません/)
    assert.deepEqual([tooltips[0], tooltips.at(-1)], [messages.en.statusBar, messages.ja.statusBar])
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})

test('the last of several quick changes stays, and the tooltip follows even when the copy cannot be written', async () => {
  const dir = await inboxDir('auto'), tooltips = [], logs = []
  const until = async (done) => { for (let i = 0; i < 100 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 10)) }
  let language = 'en', delay = 100, changed
  activate({
    settings: {
      get: async (key) => {
        if (key !== 'language') return dir
        const value = language, wait = delay
        delay = 0
        await new Promise((resolve) => setTimeout(resolve, wait))
        return value
      },
      onDidChange: (fn) => { changed = fn; return { dispose() {} } }
    },
    host: { call: async (_method, { tooltip }) => { tooltips.push(tooltip) } },
    log: (line) => logs.push(line), panels: { handle: () => {}, post: () => {} }
  })
  try {
    language = 'ja'
    changed()
    await until(() => tooltips.length === 2)
    assert.equal(await cliLanguage(dir), 'ja', 'the slow start does not overwrite the later change')
    assert.equal(tooltips.at(-1), messages.ja.statusBar)

    await rm(path.join(dir, '.language'))
    await mkdir(path.join(dir, '.language'))
    language = 'en'
    changed()
    await until(() => tooltips.length === 3)
    assert.equal(tooltips.at(-1), messages.en.statusBar)
    assert.match(logs.join('\n'), /Inbox language/)
  } finally { deactivate(); await rm(dir, { recursive: true, force: true }) }
})
