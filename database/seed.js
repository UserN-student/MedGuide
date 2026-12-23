const bcrypt = require('bcryptjs')
const { db, transaction } = require('./db')
const { location, extract } = require('../utils/pdf')
const catalog = require('./catalog.json')

async function seed() {
  if (db.prepare('PRAGMA user_version').get().user_version) return
  const samples = []
  for (const number of [1, 2]) {
    const versions = []
    for (const edition of [1, 2]) {
      const file = 'demo-documents/sample-' + number + '-' + edition + '.pdf'
      versions.push([file, await extract(location(file))])
    }
    samples.push(versions)
  }
  transaction(() => {
    const user = db.prepare('INSERT INTO users(username,full_name,password_hash,role) VALUES(?,?,?,?)')
    user.run('admin', 'Администратор', bcrypt.hashSync('Admin123', 10), 'admin')
    user.run('user', 'Читатель', bcrypt.hashSync('User123', 10), 'user')
    const categories = [
      'Кардиология',
      'Пульмонология',
      'Неврология',
      'Эндокринология',
      'Гастроэнтерология',
      'Инфекционные заболевания',
      'Педиатрия',
      'Терапия',
      'Учебные материалы',
    ]
    for (const name of categories) db.prepare('INSERT INTO categories(name) VALUES(?)').run(name)
    const doc = db.prepare(
      'INSERT INTO documents(category_id,title,description,keywords) VALUES(?,?,?,?)',
    )
    const version = db.prepare(`INSERT INTO document_versions
      (document_id,version_name,publication_date,source,source_url,pdf_url,change_description,is_current,file_path,indexed_text)
      VALUES(?,?,?,?,?,?,?,?,?,?)`)
    const link = db.prepare('INSERT INTO situation_documents VALUES(?,?,?)')
    const ids = {}
    for (const item of catalog) {
      const { category, name, keywords, code, topics, dates, original, pdf } = item
      const url = 'https://www.nice.org.uk/guidance/' + code
      const summary = Object.keys(topics).join('. ') + '.'
      const id = doc.run(
        category + 1,
        name,
        summary,
        keywords + ', ' + code.toUpperCase(),
      ).lastInsertRowid
      ids[code] = id
      version.run(
        id,
        code.toUpperCase(),
        dates.at(-1),
        'NICE',
        url,
        pdf,
        'Сведения об изменениях не внесены.',
        1,
        null,
        null,
      )
      db.prepare('UPDATE documents SET original_title=?, first_published=? WHERE id=?').run(
        original,
        dates[0],
        id,
      )
      for (const [title, anchor] of Object.entries(topics)) {
        const ref = url + '/chapter/Recommendations#' + anchor
        const situation = db
          .prepare(
            `INSERT INTO clinical_situations
          (category_id,title,description,keywords,source_url) VALUES(?,?,?,?,?)`,
          )
          .run(
            category + 1,
            title,
            'Найти раздел «' + title + '» в руководстве NICE «' + name + '».',
            keywords,
            url,
          )
        link.run(situation.lastInsertRowid, id, ref)
      }
    }
    link.run(
      db
        .prepare('SELECT id FROM clinical_situations WHERE title=?')
        .get('Оценка сердечно-сосудистого риска').id,
      ids.ng136,
      'https://www.nice.org.uk/guidance/ng136/chapter/Recommendations#assessing-cardiovascular-risk-and-target-organ-damage',
    )
    samples.forEach((versions, i) => {
      const id = doc.run(
        9,
        'Учебный пример · ' + ['Паспорт документа', 'Указатель разделов'][i],
        'Материал для проверки поиска и сравнения версий. Не является клинической рекомендацией.',
        'пример, обучение',
      ).lastInsertRowid
      versions.forEach(([file, index], j) =>
        version.run(
          id,
          'Версия ' + (j + 1),
          '2026-12-2' + (j + 1),
          'MedGuide',
          null,
          null,
          j ? 'Добавлен раздел с контрольной меткой.' : 'Первая учебная редакция.',
          j,
          file,
          index,
        ),
      )
    })
    db.exec('PRAGMA user_version=1')
  })
}
module.exports = seed
