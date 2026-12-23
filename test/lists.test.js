const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')
const source = fs.readFileSync(path.join(__dirname, '../public/js/lists.js'), 'utf8')

function openTab(storage) {
  const messages = []
  const tab = vm.createContext({
    window: { addEventListener() {} },
    localStorage: storage,
    notify: (message) => messages.push(message),
    messages,
    page: 'documents',
    bookmark: () => '',
  })
  vm.runInContext(source, tab)
  return tab
}

test('Списки переживают перезагрузку, повторный просмотр перемещается наверх', () => {
  const storage = new Map()
  storage.getItem = (key) => storage.get(key) ?? null
  storage.setItem = (key, value) => storage.set(key, value)
  const tab = openTab(storage)
  tab.favorite(5, {})
  for (const id of [1, 2, 1]) tab.recordView(id)
  const next = openTab(storage)
  const lists = next.readLists()
  assert.deepEqual(
    Array.from(lists.history, (row) => row.id),
    [1, 2],
  )
  assert.deepEqual(Array.from(lists.favorites), [5])
  next.favorite(5, {})
  assert.equal(tab.readLists().favorites.length, 0)
})
test('Повреждённые или недоступные списки не перезаписываются', () => {
  const tab = openTab({ getItem: () => '{', setItem: () => assert.fail() })
  tab.recordView(3)
  assert.equal(tab.messages.length, 1)
  const blocked = openTab({
    getItem: () => null,
    setItem: () => {
      throw Error('quota')
    },
  })
  blocked.favorite(2, {})
  assert.match(blocked.messages[0], /Не удалось сохранить/)
})
