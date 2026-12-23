const path = require('node:path')
const fs = require('node:fs')
const { DatabaseSync } = require('node:sqlite')

// Миграция запускается до открытия порта. При ошибке исходные таблицы остаются на месте.
function migrate(db, storage, transaction) {
  if (db.prepare('PRAGMA user_version').get().user_version !== 1) return
  const folder = fs.mkdtempSync(path.join(storage, 'backup-v1-'))
  const file = path.join(folder, 'medguide.sqlite')
  const before = db.prepare('PRAGMA data_version').get().data_version
  db.prepare('VACUUM INTO ?').run(file)
  const backup = new DatabaseSync(file, { readOnly: true })
  try {
    if (backup.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') {
      throw new Error('Не удалось проверить резервную копию')
    }
    for (const { id } of backup.prepare('SELECT id FROM users').all()) {
      const favorites = backup
        .prepare('SELECT document_id FROM favorites WHERE user_id=?')
        .all(id)
        .map((row) => row.document_id)
      const history = backup
        .prepare(
          'SELECT document_id AS id, viewed_at AS viewed FROM view_history WHERE user_id=? ORDER BY id DESC',
        )
        .all(id)
      if (favorites.length || history.length) {
        fs.writeFileSync(
          path.join(folder, 'lists-' + id + '.json'),
          JSON.stringify({ favorites, history }),
          { flag: 'wx' },
        )
      }
    }
  } finally {
    backup.close()
  }
  transaction(() => {
    if (db.prepare('PRAGMA data_version').get().data_version !== before) {
      throw new Error(
        'База изменилась во время копирования. Остановите другие экземпляры и повторите запуск.',
      )
    }
    if (!db.prepare("SELECT 1 FROM users WHERE role='admin'").get())
      throw new Error('Нет администратора')
    db.exec(`DROP TABLE favorites;
             DROP TABLE view_history;
             DELETE FROM users WHERE role='user';
             PRAGMA user_version=2;`)
    if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Нарушены связи базы данных')
  })
  console.log('Резервная копия MedGuide и списки:', folder)
}
module.exports = migrate
