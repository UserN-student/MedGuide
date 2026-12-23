const { DatabaseSync } = require('node:sqlite')
const fs = require('node:fs')
const path = require('node:path')
const storage = path.resolve(process.env.MEDGUIDE_STORAGE || path.join(__dirname, '../storage'))
fs.mkdirSync(path.join(storage, 'documents'), { recursive: true })
const db = new DatabaseSync(path.join(storage, 'medguide.sqlite'))
db.exec('PRAGMA foreign_keys=ON')
require('./migrate')(db, storage, transaction)
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))

function transaction(work) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
module.exports = { db, transaction, storage }
