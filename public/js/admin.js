const tabs = {
  documents: 'Документы',
  versions: 'Редакции',
  categories: 'Категории',
  situations: 'Клинические ситуации',
  activity: 'История изменений',
}
const tab = Object.hasOwn(tabs, location.hash.slice(1)) ? location.hash.slice(1) : 'documents'
if (page === 'admin') window.onhashchange = () => location.reload()
function admin() {
  main.innerHTML =
    heading('Управление справочником') +
    `<div class="actions">${Object.entries(tabs)
      .map(([k, v]) => `<a class="btn ${tab === k ? '' : 'soft'}" href="#${k}">${v}</a>`)
      .join('')}</div><div id="workspace"></div>`
  return workspace()
}
function items() {
  return tab === 'categories' ? categories : tab === 'situations' ? situations : documents
}
async function workspace() {
  const area = $('#workspace')
  if (tab === 'activity') {
    const rows = await api('admin/activity')
    area.innerHTML =
      '<div class="panel list">' +
      (rows
        .map(
          (r) =>
            `<div class="row"><div>${esc(r.action)} · <a href="/document?id=${r.document_id}">${esc(r.title)}</a><small>${esc(r.description)} · ${esc(r.username)} · ${time(r.created_at)}</small></div></div>`,
        )
        .join('') || '<p class="empty">Изменений пока нет</p>') +
      '</div>'
    return
  }
  if (tab === 'versions') {
    area.innerHTML = `<label>Документ<select id="choose">${documents.map((d) => option(d.id, d.title, key)).join('')}</select></label><div id="versions"></div>`
    $('#choose').onchange = showVersions
    return showVersions()
  }
  const action = {
    documents: 'Добавить документ',
    categories: 'Добавить категорию',
    situations: 'Добавить ситуацию',
  }[tab]
  area.innerHTML = `<div class="bar"><input id="filter" type="search" placeholder="Поиск по названию" aria-label="Поиск по названию"><button onclick="edit()">${action}</button></div><div id="rows" class="panel list"></div>`
  function rows() {
    $('#rows').innerHTML =
      items()
        .filter((d) => (d.title || d.name).toLowerCase().includes($('#filter').value.toLowerCase()))
        .map(
          (
            d,
          ) => `<div class="row management"><div class="grow">${esc(d.title || d.name)}<small>${esc(d.category || d.description)}</small></div>
 ${d.status ? badge(d) : ''}${tab === 'documents' ? `<a href="/admin?id=${d.id}#versions">Редакции</a>` : ''}
 <button class="soft" onclick="edit(${d.id})">Изменить</button>
 <button class="plain" onclick="statusChange(${d.id})">${!d.status ? 'Удалить' : d.status === 'active' ? 'В архив' : 'Восстановить'}</button></div>`,
        )
        .join('') || empty
  }
  $('#filter').oninput = rows
  rows()
}
async function showVersions() {
  const doc = Number($('#choose').value)
  const versions = await api('documents/' + doc + '/versions')
  if (Number($('#choose').value) !== doc) return
  $('#versions').innerHTML =
    `<div class="bar"><a href="/document?id=${doc}">Карточка документа</a><button onclick="edit(${doc})">Добавить редакцию</button></div>` +
    versions
      .map(
        (v) =>
          `<section class="panel">${v.is_current ? '<span class="badge">Текущая</span>' : `<button class="soft" onclick="changeVersion(${doc},${v.version_id})">Сделать текущей</button>`}${versionInfo(v)}</section>`,
      )
      .join('')
}
async function changeVersion(doc, version) {
  await api('admin/documents/' + doc + '/current/' + version, {})
  await showVersions()
  notify('Текущая редакция изменена')
}
async function statusChange(id) {
  const row = items().find((d) => d.id === id)
  if (tab === 'categories') {
    if (!confirm('Удалить категорию «' + row.name + '»?')) return
    await api('admin/categories/' + id, undefined, 'DELETE')
  } else {
    await api('admin/' + tab + '/' + id + '/status', {
      status: row.status === 'active' ? 'archived' : 'active',
    })
  }
  await loadLibrary()
  await workspace()
  notify('Изменения сохранены')
}
function input(label, name, value = '', type = 'text', required = true) {
  const attrs = `name="${name}" ${required ? 'required' : ''}`
  return `<label>${label}${type === 'area' ? `<textarea ${attrs} maxlength="3000">${esc(value)}</textarea>` : `<input ${attrs} type="${type}" value="${esc(value)}">`}</label>`
}
function edition() {
  return `<h3>Редакция</h3>${input('Название или номер редакции', 'version_name')}${input('Дата публикации', 'publication_date', '', 'date')}
 ${input('Источник (издатель)', 'source')}${input('Ссылка на источник (обязательна без PDF)', 'source_url', '', 'url', false)}
 <label>Файл PDF до 50 МБ<input type="file" name="pdf" accept="application/pdf,.pdf"></label>
 ${input('Описание изменений', 'change_description', '', 'area')}<small>После сохранения эта редакция станет текущей.</small>`
}
function edit(id) {
  const d = items().find((item) => item.id === id) || {}
  let fields = ''
  if (tab === 'categories') {
    fields =
      input('Название', 'name', d.name) + input('Описание', 'description', d.description, 'area', false)
  } else if (tab === 'versions') {
    fields = `<p>${esc(d.title)}</p>` + edition()
  } else {
    fields =
      input('Название', 'title', d.title) +
      `<label>Категория<select name="category_id">${categories.map((c) => option(c.id, c.name, d.category_id)).join('')}</select></label>` +
      input('Краткое описание', 'description', d.description, 'area') +
      input('Ключевые слова через запятую', 'keywords', d.keywords, 'text', false)
    if (tab === 'documents' && !id) fields += edition()
    if (tab === 'situations') {
      fields +=
        input('Ссылка на источник', 'source_url', d.source_url, 'url') +
        '<h3>Связанные документы</h3><div class="choices">' +
        documents
          .map((doc) => {
            const link = d.links?.find((l) => l.document_id === doc.id)
            return `<div><label><input type="checkbox" value="${doc.id}" ${link ? 'checked' : ''} onchange="this.closest('div').querySelector('[type=url]').disabled=!this.checked"> ${esc(doc.title)} ${doc.status === 'archived' ? '(архив)' : ''}</label><input type="url" aria-label="Ссылка на раздел" placeholder="Ссылка на раздел, если проверена" value="${esc(link?.section_reference)}" ${link ? '' : 'disabled'}></div>`
          })
          .join('') +
        '</div>'
    }
  }
  popup(
    tabs[tab] + ' · ' + (id && tab !== 'versions' ? 'Изменение' : 'Добавление'),
    `<form>${fields}<div class="actions"><button>Сохранить</button><button type="button" class="plain" onclick="dialog.close()">Отмена</button></div></form>`,
  )
  $('dialog form').onsubmit = async (event) => {
    event.preventDefault()
    const form = event.target
    const button = form.querySelector('button')
    const data = new FormData(form)
    let body = Object.fromEntries(data)
    let path = tab
    if (id) body.id = id
    if (tab === 'documents' && id) path += '/' + id
    if (tab === 'versions' || (tab === 'documents' && !id)) {
      body = data
      if (tab === 'versions') path = 'documents/' + id + '/versions'
    }
    if (tab === 'situations') {
      body.links = [...form.querySelectorAll('input:checked')].map((el) => ({
        document_id: el.value,
        section_reference: el.closest('div').querySelector('[type=url]').value,
      }))
    }
    button.disabled = true
    button.textContent = 'Сохранение…'
    try {
      await api('admin/' + path, body)
      dialog.close()
      await loadLibrary()
      if (tab === 'versions') await showVersions()
      else await workspace()
      notify('Сохранено')
    } catch (error) {
      fail(error)
      $('dialog output').scrollIntoView({ block: 'nearest' })
    } finally {
      button.disabled = false
      button.textContent = 'Сохранить'
    }
  }
}
