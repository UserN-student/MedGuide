const router = require('express').Router()
const fs = require('node:fs')
const { db } = require('../database/db')
const { location } = require('../utils/pdf')
const { rank } = require('../utils/search')
function local(file) {
  const target = location(file)
  return Boolean(target && fs.existsSync(target))
}
const versionFields = `v.id version_id,v.version_name,v.source,v.source_url,v.pdf_url,v.publication_date,
 v.file_path,v.is_current,v.change_description,v.indexed_text IS NOT NULL AS "indexed"`
function visible(row) {
  const { file_path, indexed_text, ...data } = row
  if (file_path !== undefined) data.local = local(file_path)
  return data
}
router.get('/library', (req, res) => {
  const query = String(req.query.q || '')
    .trim()
    .slice(0, 160)
  const docs = db
    .prepare(
      `SELECT d.*,c.name category,${versionFields},
  (SELECT count(*) FROM document_versions WHERE document_id=d.id) version_count
  ${query ? ',v.indexed_text' : ''}
  FROM documents d JOIN categories c ON c.id=d.category_id
  JOIN document_versions v ON v.document_id=d.id AND v.is_current=1
  ORDER BY d.updated_at DESC,v.publication_date DESC,d.id DESC`,
    )
    .all()
  const situations = db
    .prepare(
      `SELECT s.*,c.name category FROM clinical_situations s
 JOIN categories c ON s.category_id=c.id WHERE s.status='active' OR ?=1 ORDER BY s.id`,
    )
    .all(req.session.user?.role === 'admin' ? 1 : 0)
  const links = db.prepare('SELECT * FROM situation_documents').all()
  for (const s of situations) s.links = links.filter((link) => link.situation_id === s.id)
  res.json({
    documents: rank(docs, query).map(visible),
    situations: rank(situations, query),
    categories: db.prepare('SELECT * FROM categories ORDER BY id').all(),
  })
})
router.get('/documents/:id/versions', (req, res) => {
  res.json(
    db
      .prepare(
        `SELECT ${versionFields} FROM document_versions v WHERE document_id=? ORDER BY is_current DESC,publication_date DESC,id DESC`,
      )
      .all(req.params.id)
      .map(visible),
  )
})
router.get('/versions/:id/pdf', (req, res) => {
  const row = db.prepare('SELECT file_path FROM document_versions WHERE id=?').get(req.params.id)
  if (!local(row?.file_path)) return res.status(404).send('Файл недоступен')
  const file = location(row.file_path)
  if (req.query.download) return res.download(file, 'MedGuide-' + req.params.id + '.pdf')
  res.type('application/pdf').sendFile(file)
})
module.exports = router
