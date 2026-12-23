const empty = '<p class="empty">Ничего не найдено</p>'
const live = (rows) => rows.filter((item) => item.status === 'active')
function searchBox(placeholder = 'Название, категория или ключевые слова') {
  return `<form id="search">${icon('search')}<input type="search" maxlength="160" placeholder="${placeholder}" aria-label="Поиск"><button>Найти</button></form>`
}
function bindSearch(render) {
  let delay,
    sequence = 0
  const search = $('#search')
  async function execute() {
    const request = ++sequence
    const q = search.querySelector('input').value.trim()
    const data = q ? await api('library?q=' + encodeURIComponent(q)) : { documents, situations }
    if (request === sequence) render(data, q)
  }
  search.onsubmit = (e) => {
    e.preventDefault()
    clearTimeout(delay)
    execute()
  }
  search.oninput = () => {
    clearTimeout(delay)
    delay = setTimeout(execute, 210)
  }
  document.querySelectorAll('.filters select').forEach((input) => (input.onchange = execute))
  execute()
}
function badge(d) {
  return d.status === 'active'
    ? '<span class="badge">В каталоге</span>'
    : '<span class="badge gray">В архиве</span>'
}
function bookmark(d) {
  return `<button class="plain ${d.favorite ? 'saved' : ''}" aria-label="${d.favorite ? 'Удалить из избранного' : 'В избранное'}" onclick="favorite(${d.id},this)">${icon('bookmark')}</button>`
}
async function favorite(id, button) {
  if (!user)
    return (location.href = '/login?back=' + encodeURIComponent(location.pathname + location.search))
  const d = documents.find((item) => item.id === id)
  button.disabled = true
  try {
    await api('profile/' + id + '/' + (d.favorite ? 'remove' : 'save'), {})
    d.favorite = !d.favorite
    if (page === 'favorites') profile()
    else button.outerHTML = bookmark(d)
    notify(d.favorite ? 'Добавлено в избранное' : 'Удалено из избранного')
  } finally {
    button.disabled = false
  }
}
function compact(d) {
  return `<div class="row"><span class="tile">${icon('file')}</span><a class="grow" href="/document?id=${d.id}">${esc(d.title)}<small>${esc(d.category)} · ${esc(d.source)} · ${date(d.publication_date)}</small></a>${bookmark(d)}</div>`
}
function situationRow(s) {
  return `<a class="row" href="/situation?id=${s.id}"><span class="grow">${esc(s.title)}<small>${esc(s.category)} · Документов: ${s.links.length}</small></span>${icon('arrow')}</a>`
}
function group(title, link, rows) {
  return `<section><div class="bar"><h2>${title}</h2><a href="/${link}">Все ${icon('arrow')}</a></div><div class="panel list">${rows || empty}</div></section>`
}
function home() {
  const icons = ['heart', 'lungs', 'brain', 'thyroid', 'stomach', 'virus', 'child', 'med']
  main.innerHTML = `<section class="hero"><h1>Клинические рекомендации</h1>${searchBox('Поиск по названию, теме или тексту PDF')}<div class="examples">Например: ${['Гипертензия', 'Астма', 'Диабет'].map((v) => `<button class="plain">${v}</button>`).join('')}</div></section><div id="results"></div>`
  document.querySelectorAll('.examples button').forEach(
    (button) =>
      (button.onclick = () => {
        $('#search input').value = button.textContent
        $('#search').requestSubmit()
      }),
  )
  bindSearch((data, q) => {
    const docs = live(data.documents),
      items = live(data.situations)
    const popular = items.filter((s) => [1, 7, 17, 39, 31].includes(s.id))
    $('#results').innerHTML = `<div class="appear">${
      q
        ? ''
        : `<div class="bar"><h2>Категории</h2><a href="/documents">Весь каталог ${icon('arrow')}</a></div>
 <div class="categories">${categories
   .filter((c) => docs.some((d) => d.category_id === c.id) && c.name !== 'Учебные материалы')
   .map((c) => `<a href="/documents?category=${c.id}">${icon(icons[c.id - 1])}${esc(c.name)}</a>`)
   .join('')}</div>`
    }
 <div class="columns">${group(q ? 'Рекомендации' : 'Недавно обновлены', 'documents', (q ? docs : docs.filter((d) => !d.title.startsWith('Учебный пример ·')).slice(0, 5)).map(compact).join(''))}
 ${group(q ? 'Клинические ситуации' : 'Популярные ситуации', 'situations', (q ? items : popular).map(situationRow).join(''))}</div></div>`
  })
}
function card(d, ref = '') {
  return `<article class="panel"><div class="bar"><span class="meta">${esc(d.category)} · ${d.publication_date.slice(0, 4)} · ${esc(d.source)}</span>${bookmark(d)}</div>
 <h2><a href="/document?id=${d.id}">${esc(d.title)}</a></h2><p>${esc(d.description)}</p>
 <div class="actions">${badge(d)} <small>Редакций: ${d.version_count} · ${esc(d.version_name)}</small>${external(ref, 'Раздел источника')}<a class="end" href="/document?id=${d.id}">Открыть ${icon('arrow')}</a></div></article>`
}
function catalog() {
  const isDoc = page === 'documents'
  const years = [...new Set(documents.map((d) => d.publication_date.slice(0, 4)))].sort().reverse()
  main.innerHTML =
    heading(isDoc ? 'Рекомендации' : 'Клинические ситуации') +
    searchBox() +
    `<div class="filters">
 <select id="category" aria-label="Категория"><option value="">Все категории</option>${categories
   .filter((c) => (isDoc ? documents : live(situations)).some((r) => r.category_id === c.id))
   .map((c) => option(c.id, c.name, params.get('category')))
   .join('')}</select>
 ${
   isDoc
     ? `<select id="year" aria-label="Год"><option value="">Все годы</option>${years.map((y) => option(y, y)).join('')}</select>
 <select id="status" aria-label="Статус"><option value="active">В каталоге</option><option value="archived">В архиве</option><option value="">Все статусы</option></select>
 <select id="sort" aria-label="Сортировка"><option value="">По релевантности</option><option value="title">По названию</option><option value="updated_at">По обновлению</option><option value="publication_date">По публикации</option></select>`
     : ''
 }
 <button class="plain" onclick="location.href=location.pathname">Сбросить</button></div><div id="results"></div>`
  bindSearch((data) => {
    let rows = (isDoc ? data.documents : live(data.situations)).filter(
      (d) => !$('#category').value || d.category_id == $('#category').value,
    )
    if (isDoc) {
      rows = rows.filter(
        (d) =>
          d.publication_date.startsWith($('#year').value) && d.status.startsWith($('#status').value),
      )
      const sort = $('#sort').value
      if (sort)
        rows.sort((a, b) =>
          sort === 'title' ? a.title.localeCompare(b.title, 'ru') : b[sort].localeCompare(a[sort]),
        )
    }
    $('#results').innerHTML =
      `<div class="appear"><p>Найдено: ${rows.length}</p><div class="${isDoc ? '' : 'panel list'}">${rows.map((d) => (isDoc ? card(d) : situationRow(d))).join('') || empty}</div></div>`
  })
}
function profile() {
  const history = page === 'history'
  const rows = history
    ? documents.filter((d) => d.viewed_at).sort((a, b) => b.view_order - a.view_order)
    : documents.filter((d) => d.favorite)
  main.innerHTML =
    heading(history ? 'История просмотров' : 'Избранное') +
    (rows.map((d) => (history ? `<small>${time(d.viewed_at)}</small>` : '') + card(d)).join('') ||
      '<p>Здесь пока нет документов. <a href="/documents">К каталогу</a></p>')
}
function files(v) {
  const file = '/api/versions/' + v.version_id + '/pdf'
  return `<div class="actions">${external(v.local ? file : v.pdf_url, 'Открыть PDF', 'btn')}${v.local ? `<a class="btn soft" download href="${file}?download=1">Скачать PDF</a>` : ''}${external(v.source_url, 'Источник')}</div>`
}
function versionInfo(v) {
  return `<h3>${esc(v.version_name)}</h3><p>${date(v.publication_date)} · ${esc(v.source)}</p><p>${esc(v.change_description)}</p>
 <small>${v.local ? 'Локальный PDF' : v.pdf_url ? 'PDF у издателя' : 'Нет локального PDF'} · ${v.indexed ? 'Текст проиндексирован' : 'Нет полнотекстового индекса'}</small>${files(v)}`
}
function compare(versions) {
  popup(
    'Сравнение редакций',
    `<div class="compare">${[0, 1].map((n) => `<div><select aria-label="Редакция ${n + 1}">${versions.map((v, i) => option(i, v.version_name, n)).join('')}</select><section></section></div>`).join('')}</div>`,
  )
  const selects = [...dialog.querySelectorAll('select')]
  function update() {
    for (const select of selects) {
      select.nextElementSibling.innerHTML = versionInfo(versions[select.value])
      for (const opt of select.options)
        opt.disabled = opt.value === selects.find((el) => el !== select).value
    }
  }
  selects.forEach((select) => (select.onchange = update))
  update()
}
async function detail() {
  const doc = page === 'document'
  const d = (doc ? documents : situations).find((row) => row.id === key)
  if (!d) {
    main.innerHTML = heading('Запись не найдена')
    return
  }
  main.innerHTML = `<a href="/${page}s">← ${doc ? 'Рекомендации' : 'Клинические ситуации'}</a><section class="panel detail"><div class="actions">${badge(d)} ${esc(d.category)} ${doc ? bookmark(d) : ''}</div>${heading(d.title)}
 ${d.original_title && d.pdf_url ? `<small>${esc(d.original_title)} · Оригинал на английском</small>` : ''}<p>${esc(d.description)}</p>
 <small>Ключевые слова: ${esc(d.keywords) || '—'}</small></section>`
  if (!doc) {
    main.innerHTML +=
      external(d.source_url, 'Источник ситуации') +
      '<h2>Связанные рекомендации</h2>' +
      d.links
        .map((link) =>
          card(
            documents.find((x) => x.id === link.document_id),
            link.section_reference,
          ),
        )
        .join('')
    return
  }
  const versions = await api('documents/' + key + '/versions')
  const linked = live(situations).filter((s) => s.links.some((l) => l.document_id === key))
  main.innerHTML += `<div class="columns"><div><section class="panel"><div class="bar"><h2>Текущая редакция</h2>${versions.length > 1 ? '<button id="compare" class="soft">Сравнить</button>' : ''}</div>
 ${versionInfo(versions[0])}<small>${d.first_published ? 'Первая публикация: ' + date(d.first_published) + ' · ' : ''}Добавлено: ${date(d.created_at)}</small></section>
 <h2>Предыдущие редакции</h2>${
   versions
     .slice(1)
     .map((v) => `<section class="panel">${versionInfo(v)}</section>`)
     .join('') || '<p>Других редакций нет</p>'
 }</div>
 ${group('Связанные ситуации', 'situations', linked.map(situationRow).join(''))}</div>`
  if ($('#compare')) $('#compare').onclick = () => compare(versions)
  if (user) await api('profile/' + key + '/view', {})
}
