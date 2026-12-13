import assert from 'node:assert/strict'
import test from 'node:test'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHandler } from '../scripts/ai-server.mjs'

const host = '127.0.0.1:8787'
const env = { AI_ENDPOINT: 'http://127.0.0.1:8790/v1/chat/completions', AI_MODEL: 'demo' }
const payload = { question: '', sources: [{ id: 'S1', text: '第 45 周' }, { id: 'S2', text: '出货 100 万颗' }] }
const answer = { items: [{ text: '出货 100 万颗', refs: ['S2'] }] }
const response = content => Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] })

async function send(handler, { url = '/api/insights', method = 'POST', body = payload, headers, signal } = {}) {
  const req = Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))])
  req.socket = { localPort: 8787 }
  req.method = method
  req.url = url
  req.headers = { host, origin: 'http://' + host, 'content-type': 'application/json', ...headers }
  const res = new EventEmitter()
  res.headers = {}
  res.setHeader = (name, value) => { res.headers[name.toLowerCase()] = value }
  res.writeHead = (status, values = {}) => { res.status = status; Object.assign(res.headers, values); return res }
  res.end = body => { res.body = String(body) }
  signal?.addEventListener('abort', () => res.emit('close'))
  await handler(req, res)
  return res
}

test('只在已配置的站点启用 AI，限制静态文件根目录和主机', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'weekly-ai-'))
  t.after(() => rm(temp, { force: true, recursive: true }))
  const root = join(temp, 'site')
  await mkdir(root)
  await writeFile(join(root, 'index.html'), '<html><head></head></html>')
  await writeFile(join(temp, 'other.json'), '{}')
  await symlink(join(temp, 'other.json'), join(root, 'outside.json'))
  const disabled = createHandler({ root, env: {} })
  assert.doesNotMatch((await send(disabled, { method: 'GET', url: '/' })).body, /weekly-ai/)
  assert.equal((await send(disabled)).status, 503)
  const handler = createHandler({ root, env })
  const page = await send(handler, { method: 'GET', url: '/' })
  assert.equal(page.status, 200)
  assert.match(page.body, /<meta name="weekly-ai" content="enabled">/)
  assert.ok(!page.body.includes(env.AI_ENDPOINT))
  for (const url of ['/outside.json', '/%2e%2e%2fother.json', '/.env', '/%ZZ']) {
    assert.notEqual((await send(handler, { method: 'GET', url })).status, 200)
  }
  assert.equal((await send(handler, { method: 'GET', url: '/', headers: { host: 'invalid.test' } })).status, 403)
  for (const AI_ENDPOINT of ['http://example.test', 'https://a:b@example.test', 'file:///bad', 'invalid']) {
    assert.throws(() => createHandler({ env: { ...env, AI_ENDPOINT } }), /AI_ENDPOINT/)
  }
})

test('拒绝跨站请求、错误方法及异常输入，避免调用模型', async () => {
  let calls = 0
  const handler = createHandler({ env, request: async () => { calls++; return response(answer) } })
  for (const [options, status] of [
    [{ method: 'GET' }, 405], [{ headers: { origin: undefined } }, 403],
    [{ headers: { origin: 'https://invalid.test' } }, 403],
    [{ headers: { 'content-type': 'text/plain' } }, 415],
    [{ body: '{' }, 400], [{ body: null }, 400], [{ body: { ...payload, endpoint: 'https://invalid.test' } }, 400],
    [{ body: { question: '', sources: [] } }, 400],
    [{ body: { ...payload, sources: [payload.sources[0], payload.sources[0]] } }, 400],
    [{ body: { ...payload, question: '长'.repeat(1001) } }, 400],
    [{ body: '字'.repeat(100000) }, 413],
  ]) assert.equal((await send(handler, options)).status, status)
  assert.equal(calls, 0)
})

test('摘要与提问通过固定上游，模型结果须可追溯，隐藏上游错误内容', async () => {
  const calls = []
  const credential = crypto.randomUUID()
  const request = async (url, config) => { calls.push([String(url), config]); return response(answer) }
  const handler = createHandler({ env: { ...env, AI_API_KEY: credential }, request })
  for (const question of ['', '本周出货如何？']) {
    const res = await send(handler, { body: { ...payload, question } })
    assert.equal(res.status, 200)
    assert.deepEqual(JSON.parse(res.body), answer)
    const [url, config] = calls.at(-1)
    assert.equal(url, env.AI_ENDPOINT)
    assert.equal(config.redirect, 'error')
    assert.ok(config.headers.Authorization === 'Bearer ' + credential)
    assert.ok(!config.body.includes(credential))
    assert.ok(!res.body.includes(credential))
    const body = JSON.parse(config.body)
    assert.equal(body.model, env.AI_MODEL)
    assert.equal(body.messages[0].role, 'system')
    assert.ok(body.messages[1].content.includes(question))
  }
  for (const upstream of [new Response('provider private detail', { status: 401 }), new Response('bad json'),
    response({ items: [{ text: '进度 75%', refs: ['S2'] }] }), response({ items: [{ text: '结论', refs: ['S8'] }] })]) {
    const res = await send(createHandler({ env, request: async () => upstream }))
    assert.equal(res.status, 502)
    assert.doesNotMatch(res.body, /provider|private|75%|S8/)
  }
})

test('超时和关闭页面都会中止模型请求', async () => {
  for (const cancel of [true, false]) {
    const controller = new AbortController()
    let aborted = false
    const request = (_, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => { aborted = true; reject(signal.reason) })
      if (cancel) controller.abort()
    })
    const keepAlive = setTimeout(() => {}, 1000)
    const res = await send(createHandler({ env, request, timeoutMs: 50 }), { signal: controller.signal })
    clearTimeout(keepAlive)
    assert.equal(aborted, true)
    if (!cancel) assert.equal(res.status, 504)
  }
})
