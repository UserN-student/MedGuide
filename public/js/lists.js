const listsKey = 'medguide.lists.v1'
function validateLists(data) {
  const validId = (id) => Number.isSafeInteger(id) && id > 0
  if (
    !Array.isArray(data?.favorites) ||
    !Array.isArray(data.history) ||
    !data.favorites.every(validId) ||
    !data.history.every(
      (row) =>
        validId(row?.id) &&
        typeof row.viewed === 'string' &&
        /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(row.viewed),
    )
  ) {
    throw Error('Некорректный формат списков')
  }
  return data
}
function readLists() {
  try {
    const raw = localStorage.getItem(listsKey)
    return raw === null ? { favorites: [], history: [] } : validateLists(JSON.parse(raw))
  } catch {
    notify('Не удалось прочитать списки в этом браузере')
    return null
  }
}
function writeLists(data) {
  try {
    localStorage.setItem(listsKey, JSON.stringify(data))
    return true
  } catch {
    notify('Не удалось сохранить данные. Проверьте настройки хранилища браузера.')
    return false
  }
}
function recordView(id) {
  const lists = readLists()
  if (!lists) return
  const viewed = new Date().toISOString().slice(0, 19).replace('T', ' ')
  lists.history = [{ id, viewed }, ...lists.history.filter((row) => row.id !== id)]
  writeLists(lists)
}
function favorite(id, button) {
  const lists = readLists()
  if (!lists) return
  const saved = new Set(lists.favorites)
  if (saved.has(id)) saved.delete(id)
  else saved.add(id)
  lists.favorites = [...saved]
  if (!writeLists(lists)) return
  if (page === 'favorites') showList()
  else button.outerHTML = bookmark({ id })
  notify(saved.has(id) ? 'Добавлено в избранное' : 'Удалено из избранного')
}
function showList() {
  const lists = readLists()
  const history = page === 'history'
  main.innerHTML = heading(history ? 'История просмотров' : 'Избранное')
  if (!lists) return
  const entries = history ? lists.history : lists.favorites.map((id) => ({ id }))
  const byId = new Map(documents.map((doc) => [doc.id, doc]))
  const rows = entries.filter((row) => byId.has(row.id))
  main.innerHTML +=
    rows
      .map((row) => (history ? '<small>' + time(row.viewed) + '</small>' : '') + card(byId.get(row.id)))
      .join('') || '<p>Здесь пока нет документов. <a href="/documents">К каталогу</a></p>'
  if (!history && location.hash === '#import') {
    main.insertAdjacentHTML(
      'beforeend',
      '<label>Восстановить избранное и историю из копии MedGuide<input type="file" accept=".json" id="import"></label>',
    )
    $('#import').onchange = importLists
  }
}
async function importLists(event) {
  const file = event.target.files[0]
  if (!file) return
  const lists = readLists()
  if (!lists) return
  try {
    const old = validateLists(JSON.parse(await file.text()))
    lists.favorites = [...new Set([...lists.favorites, ...old.favorites])]
    const seen = new Set(lists.history.map((row) => row.id))
    for (const row of old.history) {
      if (!seen.has(row.id)) lists.history.push(row)
      seen.add(row.id)
    }
    if (!writeLists(lists)) return
    showList()
    notify('Списки восстановлены в этом браузере')
  } catch {
    notify('Выберите файл списков MedGuide в формате JSON')
  }
}
function refreshLists() {
  if (!documents) return
  if (page === 'favorites' || page === 'history') return showList()
  document.querySelectorAll('[data-bookmark]').forEach((button) => {
    button.outerHTML = bookmark({ id: Number(button.dataset.bookmark) })
  })
}
window.addEventListener('storage', (event) => {
  if (!event.key || event.key === listsKey) refreshLists()
})
window.addEventListener('pageshow', (event) => {
  if (event.persisted) refreshLists()
})

window.addEventListener('hashchange', () => {
  if (page === 'favorites' && documents) showList()
})
