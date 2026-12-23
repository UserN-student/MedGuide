const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')

test('Миграция v1 сохраняет копию, разделяет списки и откатывается при конфликте', (t) => {
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'medguide-v1-'))
  process.env.MEDGUIDE_STORAGE = temp
  const { db, transaction } = require('../database/db')
  const migrate = require('../database/migrate')
  t.after(() => {
    db.close()
    fs.rmSync(temp, { recursive: true, force: true })
  })
  db.exec(`DROP TABLE users;
    CREATE TABLE users(id INTEGER PRIMARY KEY,role TEXT);
    INSERT INTO users VALUES (1,'admin'),(2,'user');
    CREATE TABLE favorites(user_id INTEGER,document_id INTEGER);
    INSERT INTO favorites VALUES (2,1);
    CREATE TABLE view_history(id INTEGER PRIMARY KEY,user_id INTEGER,document_id INTEGER,viewed_at TEXT);
    INSERT INTO view_history VALUES (1,1,1,'2026-01-01 10:00:00');
    INSERT INTO categories(name) VALUES ('Тест');
    INSERT INTO documents(category_id,title,description,keywords) VALUES (1,'Тест','Пример','');
    INSERT INTO activity_log(user_id,document_id,action,description) VALUES (2,1,'Действие','Пример');
    PRAGMA user_version=1;`)
  const run = () => migrate(db, temp, transaction)
  assert.throws(run, /FOREIGN KEY/)
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 1)
  assert.equal(db.prepare('SELECT user_id FROM favorites').get().user_id, 2)
  db.exec('UPDATE activity_log SET user_id=1')
  const previous = fs.readdirSync(temp)
  run()
  run()
  const backups = fs.readdirSync(temp).filter((name) => !previous.includes(name))
  assert.equal(backups.length, 1)
  const folder = path.join(temp, backups[0])
  const read = (id) => JSON.parse(fs.readFileSync(path.join(folder, 'lists-' + id + '.json'), 'utf8'))
  assert.deepEqual(read(2), { favorites: [1], history: [] })
  assert.deepEqual(read(1), { favorites: [], history: [{ id: 1, viewed: '2026-01-01 10:00:00' }] })
  const copy = new DatabaseSync(path.join(folder, 'medguide.sqlite'), { readOnly: true })
  assert.equal(copy.prepare('SELECT user_id FROM favorites').get().user_id, 2)
  copy.close()
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 2)
  assert.equal(db.prepare('SELECT count(*) n FROM users').get().n, 1)
  assert.equal(db.prepare('SELECT user_id FROM activity_log').get().user_id, 1)
  assert.equal(
    db.prepare("SELECT count(*) n FROM sqlite_master WHERE name IN ('favorites','view_history')").get()
      .n,
    0,
  )
})
