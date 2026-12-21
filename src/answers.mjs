import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { answerMessage } from './questions.mjs'
import { pagePort, pageUrl } from './link.mjs'

const run = promisify(execFile)

async function orcaJson(args) {
  const { stdout } = await run('orca', [...args, '--json']).catch((error) => error.stdout ? { stdout: error.stdout } : Promise.reject(error))
  let output
  try { output = JSON.parse(stdout) } catch { throw new Error('orca の応答を読めませんでした') }
  if (!output.ok) throw new Error(output.error?.message || 'orca が失敗しました')
  return output.result
}

// Bots read answers in the chat that owns the item; only bots can comment on items, so the answer goes to that chat.
export async function deliver(item, answer) {
  const at = new Date().toISOString()
  try {
    const shown = await orcaJson(['bot', 'item', 'show', String(item.item)])
    const chat = shown?.item?.chat?.id
    if (!chat) throw new Error(`項目 #${item.item} の bot のチャットが見つかりません。`)
    await orcaJson(['agent', 'send', `orca_session_id:${chat}`, answerMessage(item, answer)])
    return { ok: true, at, chat }
  } catch (error) { return { ok: false, at, error: error.message } }
}

const BODY_LIMIT = 64 * 1024
const readJson = (request) => new Promise((resolve, reject) => {
  let size = 0, chunks = []
  request.on('data', (chunk) => { size += chunk.length; if (size > BODY_LIMIT) { reject(new Error('答えが長すぎます')); request.destroy() } else chunks.push(chunk) })
  request.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch { reject(new Error('答えを読めませんでした')) } })
  request.on('error', reject)
})

// Pages are served here so their form can post back; the token keeps other web pages from reading or answering.
export function startAnswerServer({ allowed, page, status, submit, log }) {
  const token = randomUUID()
  const server = http.createServer(async (request, response) => {
    const reply = (code, body, type = 'application/json; charset=utf-8') => {
      response.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      response.end(type.startsWith('application/json') ? JSON.stringify(body) : body)
    }
    try {
      const url = new URL(request.url, 'http://127.0.0.1')
      const match = /^\/items\/([a-zA-Z0-9_-]+)(\/answer)?$/.exec(url.pathname)
      const given = url.searchParams.get('token')
      if (!match || !given || (given !== token && !(await allowed(match[1], given).catch(() => false)))) return reply(404, { error: 'Not found' })
      const [, id, answer] = match
      if (!answer && request.method === 'GET') return reply(200, await page(id), 'text/html; charset=utf-8')
      if (answer && request.method === 'GET') return reply(200, await status(id))
      if (answer && request.method === 'POST') {
        if (!String(request.headers['content-type']).startsWith('application/json')) return reply(415, { error: 'JSON で送ってください' })
        return reply(200, await submit(id, await readJson(request)))
      }
      reply(405, { error: 'Method not allowed' })
    } catch (error) { reply(400, { error: error.message }) }
  })
  const ready = new Promise((resolve, reject) => {
    const listen = (port) => server.listen(port, '127.0.0.1', () => { server.off('error', fallback); resolve(server.address().port) })
    const fallback = (error) => {
      if (error.code !== 'EADDRINUSE') return reject(error)
      log(`Inbox page port ${pagePort()} is in use; links pasted in Orca items will not open until it is free`)
      server.once('error', reject)
      listen(0)
    }
    server.once('error', fallback)
    listen(pagePort())
  })
  ready.catch(() => {})
  server.on('error', (error) => log(`Inbox answer server failed: ${error.message}`))
  server.unref()
  return {
    url: async (id, itemToken) => pageUrl(id, itemToken || token, await ready),
    close: () => server.close()
  }
}
