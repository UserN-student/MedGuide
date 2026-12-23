const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { once } = require('node:events')

test('Справочник, права, редакции и целостность данных', async (t) => {
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'medguide-'))
  process.env.MEDGUIDE_STORAGE = temp
  const app = require('../server')
  const seed = require('../database/seed')
  const { db } = require('../database/db')
  const server = app.listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
    db.close()
    fs.rmSync(temp, { recursive: true, force: true })
  })
  await once(server, 'listening')
  await seed()
  await seed()
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  let cookie = ''
  async function request(url, body, status = 200, method = body ? 'POST' : 'GET') {
    const form = body instanceof FormData
    const res = await fetch(base + url, {
      method,
      headers: { cookie, ...(form ? {} : { 'content-type': 'application/json' }) },
      body: form ? body : JSON.stringify(body),
    })
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    const data = await res.json()
    assert.equal(res.status, status, url + ' ' + (data?.error || ''))
    return data
  }
  const catalog = await request('library')
  assert.equal(catalog.documents.length, 22)
  assert.equal(catalog.situations.length, 40)
  assert.equal((await request('library?q=КАРТОТЕКА')).documents.length, 2)
  assert.deepEqual(
    (await request('library?q=лЕгких')).documents.map((d) => d.version_name),
    ['NG115', 'NG250'],
  )
  await request('admin/activity', undefined, 403)
  for (const action of ['save', 'remove', 'view']) {
    assert.equal((await fetch(base + 'profile/1/' + action, { method: 'POST' })).status, 404)
  }
  await request('login', { username: 'user', password: 'User123' }, 401)
  await request('login', { username: 'admin', password: 'wrong' }, 401)
  await request('admin/documents/1/status', { status: 'archived' }, 403)
  assert.deepEqual(db.prepare('SELECT role FROM users').all().map(row => row.role), ['admin'])
  assert.ok(catalog.documents.every(d => !('favorite' in d || 'viewed_at' in d)))
  await request('login', { username: 'admin', password: 'Admin123' })
  const meta = { title: 'Пример', keywords: '', description: 'Тест', category_id: 1 }
  const edition = {
    version_name: 'v1',
    publication_date: '2026-01-01',
    source: 'MedGuide',
    change_description: 'Начало',
  }
  const pdf = fs.readFileSync(path.join(__dirname, '../database/demo-documents/sample-1-2.pdf'))
  function upload(bytes, name = 'example.pdf') {
    const data = new FormData()
    for (const [k, v] of Object.entries({ ...meta, ...edition })) data.set(k, v)
    data.set('pdf', new Blob([bytes], { type: 'application/pdf' }), name)
    return data
  }
  await request('admin/documents', upload('текст'), 400)
  await request('admin/documents', upload(pdf, 'text.txt'), 400)
  await request('admin/documents', upload('%PDF-1.6\ninvalid\n%%EOF'), 400)
  await request('admin/documents', { ...meta, ...edition, source_url: 'javascript:void(0)' }, 400)
  const { id } = await request('admin/documents', upload(pdf))
  const route = 'admin/documents/' + id
  const versions = 'documents/' + id + '/versions'
  const [old] = await request(versions)
  assert.ok(old.local && old.indexed)
  assert.deepEqual(
    Buffer.from(await (await fetch(base + 'versions/' + old.version_id + '/pdf')).arrayBuffer()),
    pdf,
  )
  await request(route + '/versions', upload(pdf), 400)
  assert.equal(fs.readdirSync(path.join(temp, 'documents')).length, 1)
  await request(route + '/versions', {
    ...edition,
    version_name: 'v2',
    source_url: 'https://www.nice.org.uk/guidance/ng136',
  })
  const rows = await request(versions)
  assert.deepEqual(
    rows.map((v) => v.is_current),
    [1, 0],
  )
  assert.equal(rows[1].version_id, old.version_id)
  await request(route + '/current/1', {}, 400)
  await request(route + '/current/' + old.version_id, {})
  assert.equal((await request(versions))[0].version_id, old.version_id)
  await request(route, meta)
  for (const status of ['archived', 'active']) await request(route + '/status', { status })
  assert.equal((await request('admin/activity')).length, 9)
  const situation = {
    ...meta,
    source_url: 'https://www.nice.org.uk/guidance/ng136',
    links: [{ document_id: id }, { document_id: 1 }],
  }
  await request('admin/situations', situation)
  const item = (await request('library')).situations.at(-1)
  assert.equal(item.links.length, 2)
  await request('admin/situations', { ...situation, id: item.id, links: [{ document_id: 99999 }] }, 400)
  assert.equal((await request('library')).situations.at(-1).links.length, 2)
  await request('admin/categories/1', undefined, 400, 'DELETE')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  assert.equal(db.prepare('SELECT count(*) n FROM document_versions WHERE is_current=1').get().n, 23)
})
