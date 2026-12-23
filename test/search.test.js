const test = require('node:test')
const assert = require('node:assert/strict')
const { rank } = require('../utils/search')
test('Порядок полей и русский регистр', () => {
  const rows = ['indexed_text', 'description', 'category', 'keywords', 'title'].map((key) => ({
    [key]: 'Лёгкие',
  }))
  assert.deepEqual(
    rank(rows, 'ЛЕГКИЕ').map((row) => row.score),
    [10, 5, 4, 3, 1],
  )
})
test('Слова из разных полей, без повторного начисления', () => {
  const rows = [{ title: 'Астма', indexed_text: 'обследование' }, { title: 'Астма' }]
  assert.deepEqual(
    rank(rows, 'астма астма обслед').map((row) => row.score),
    [11],
  )
  assert.deepEqual(rank(rows, '   '), rows)
})
