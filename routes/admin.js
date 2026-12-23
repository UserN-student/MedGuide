const router = require('express').Router()
const multer = require('multer')
const fs = require('node:fs')
const { randomUUID } = require('node:crypto')
const { db, transaction } = require('../database/db')
const { location, extract } = require('../utils/pdf')
router.use(require('../middleware/auth').requireAdmin)
const upload = multer({ limits: { fileSize: 50 * 1024 * 1024, fields: 20, fieldSize: 50000 } }).single(
  'pdf',
)
function check(condition, message = 'Проверьте заполнение полей') {
  if (!condition) throw Object.assign(new Error(message), { status: 400 })
}
function field(value, max = 250, required = true) {
  check(typeof value === 'string' && value.trim().length <= max && (!required || value.trim()))
  return value.trim()
}
function url(value, required = true) {
  const link = field(value || '', 2048, required)
  if (!link) return null
  check(/^https?:\/\//i.test(link) && URL.canParse(link), 'Укажите ссылку http или https')
  return link
}
function id(value) {
  const n = Number(value)
  check(Number.isSafeInteger(n) && n > 0, 'Неверный номер записи')
  return n
}
function log(req, doc, action, description) {
  db.prepare('INSERT INTO activity_log(user_id,document_id,action,description) VALUES(?,?,?,?)').run(
    req.session.user.id,
    doc,
    action,
    description,
  )
}
function metadata(body) {
  return [
    id(body.category_id),
    field(body.title),
    field(body.description, 3000),
    field(body.keywords, 800, false),
  ]
}
function makeCurrent(req, doc, version) {
  const row = db
    .prepare('SELECT * FROM document_versions WHERE id=? AND document_id=?')
    .get(version, doc)
  check(row, 'Редакция не найдена')
  if (row.is_current) return
  db.prepare('UPDATE document_versions SET is_current=0 WHERE document_id=?').run(doc)
  db.prepare('UPDATE document_versions SET is_current=1 WHERE id=?').run(version)
  db.prepare('UPDATE documents SET updated_at=CURRENT_TIMESTAMP WHERE id=?').run(doc)
  log(req, doc, 'Текущая редакция', row.version_name)
}
router.post(['/documents', '/documents/:id/versions'], upload, async (req, res) => {
  const b = req.body
  const name = field(b.version_name)
  const date = field(b.publication_date)
  check(
    /^\d{4}-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date),
    'Некорректная дата',
  )
  const source = field(b.source)
  const link = url(b.source_url, !req.file)
  const changes = field(b.change_description, 3000)
  let file = null,
    index = null
  try {
    if (req.file) {
      const { originalname, buffer } = req.file
      check(
        /\.pdf$/i.test(originalname) &&
          buffer.subarray(0, 5).toString() === '%PDF-' &&
          buffer.subarray(-4096).includes('%%EOF'),
        'Нужен файл PDF с корректной сигнатурой',
      )
      file = 'documents/' + randomUUID() + '.pdf'
      fs.writeFileSync(location(file), buffer, { flag: 'wx' })
      index = await extract(location(file))
    }
    const doc = transaction(() => {
      let doc
      if (req.params.id) {
        doc = id(req.params.id)
      } else {
        doc = db
          .prepare('INSERT INTO documents(category_id,title,description,keywords) VALUES(?,?,?,?)')
          .run(...metadata(b)).lastInsertRowid
        log(req, doc, 'Добавление документа', b.title)
      }
      const version = db
        .prepare(
          `INSERT INTO document_versions(document_id,version_name,publication_date,source,source_url,file_path,change_description,indexed_text)
    VALUES(?,?,?,?,?,?,?,?)`,
        )
        .run(doc, name, date, source, link, file, changes, index).lastInsertRowid
      log(req, doc, 'Добавление редакции', name)
      makeCurrent(req, doc, version)
      return doc
    })
    res.json({ id: doc })
  } catch (error) {
    if (file) fs.rmSync(location(file), { force: true })
    throw error
  }
})
router.post('/documents/:id/current/:version', (req, res) => {
  transaction(() => makeCurrent(req, id(req.params.id), id(req.params.version)))
  res.json({ ok: true })
})
router.post('/documents/:id', (req, res) => {
  const doc = id(req.params.id)
  transaction(() => {
    check(
      db
        .prepare(
          `UPDATE documents SET category_id=?,title=?,description=?,keywords=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        )
        .run(...metadata(req.body), doc).changes,
    )
    log(req, doc, 'Редактирование карточки', req.body.title)
  })
  res.json({ id: doc })
})
router.post('/:type/:id/status', (req, res) => {
  const { type } = req.params
  check(['documents', 'situations'].includes(type))
  const table = type === 'documents' ? 'documents' : 'clinical_situations'
  const key = id(req.params.id)
  const status = req.body.status
  check(['active', 'archived'].includes(status))
  transaction(() => {
    check(
      db
        .prepare('UPDATE ' + table + ' SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
        .run(status, key).changes,
    )
    if (type === 'documents')
      log(
        req,
        key,
        status === 'active' ? 'Восстановление' : 'Архивирование',
        db.prepare('SELECT title FROM documents WHERE id=?').get(key).title,
      )
  })
  res.json({ ok: true })
})
router.post('/categories', (req, res) => {
  const b = req.body
  const values = [field(b.name, 100), field(b.description, 1000, false)]
  const existing = db.prepare('SELECT * FROM categories').all()
  check(
    !existing.some((c) => c.id !== Number(b.id) && c.name.toLowerCase() === values[0].toLowerCase()),
    'Такое название уже есть',
  )
  if (b.id)
    check(
      db.prepare('UPDATE categories SET name=?,description=? WHERE id=?').run(...values, id(b.id))
        .changes,
    )
  else db.prepare('INSERT INTO categories(name,description) VALUES(?,?)').run(...values)
  res.json({ ok: true })
})
router.delete('/categories/:id', (req, res) => {
  check(db.prepare('DELETE FROM categories WHERE id=?').run(id(req.params.id)).changes)
  res.json({ ok: true })
})
router.post('/situations', (req, res) => {
  const b = req.body
  check(Array.isArray(b.links) && b.links.length, 'Выберите хотя бы один документ')
  const values = [...metadata(b), url(b.source_url)]
  transaction(() => {
    let key
    if (b.id) {
      key = id(b.id)
      check(
        db
          .prepare(
            'UPDATE clinical_situations SET category_id=?,title=?,description=?,keywords=?,source_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',
          )
          .run(...values, key).changes,
      )
      db.prepare('DELETE FROM situation_documents WHERE situation_id=?').run(key)
    } else
      key = db
        .prepare(
          'INSERT INTO clinical_situations(category_id,title,description,keywords,source_url) VALUES(?,?,?,?,?)',
        )
        .run(...values).lastInsertRowid
    for (const link of b.links)
      db.prepare('INSERT INTO situation_documents VALUES(?,?,?)').run(
        key,
        id(link.document_id),
        url(link.section_reference, false),
      )
  })
  res.json({ ok: true })
})
router.get('/activity', (req, res) =>
  res.json(
    db
      .prepare(
        `SELECT a.*,u.username,d.title FROM activity_log a
 JOIN users u ON a.user_id=u.id JOIN documents d ON d.id=a.document_id ORDER BY a.id DESC`,
      )
      .all(),
  ),
)
module.exports = router
