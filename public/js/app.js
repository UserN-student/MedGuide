const $ = (selector) => document.querySelector(selector)
const main = $('main'),
  dialog = $('dialog')
const page = location.pathname.slice(1).replace(/^index\.html$|\/$/, '') || 'home'
const params = new URLSearchParams(location.search)
const key = Number(params.get('id'))
let user, documents, situations, categories
function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
function date(value) {
  return value ? value.slice(0, 10).split('-').reverse().join('.') : '—'
}
function time(value) {
  return date(value) + ' · ' + value.slice(11, 16) + ' UTC'
}
const paths = {
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  file: 'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 4h6',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  heart: 'M3 11C0 3 8 1 12 6c4-5 12-3 9 5M5 15l7 6 7-6M2 12h6l2-4 3 8 2-4h7',
  lungs: 'M12 2v8l-5 5m5-5 5 5M9 7Q5 6 2 17c-1 6 8 4 8 0v-5M15 7q4-1 7 10c1 6-8 4-8 0v-5',
  brain:
    'M12 6c-1-5-7-4-7 1-4 1-4 7-1 8-2 5 6 9 8 4 2 5 10 1 8-4 3-1 3-7-1-8 0-5-6-6-7-1v13M5 7l2 2m12-2-2 2M4 15l3-1m13 1-3-1',
  thyroid: 'M11 10C-2-3 3 12 5 13c-4 8 5 10 6 2h2c1 8 10 6 6-2 2-1 7-16-6-3zM10 3v3m4-3v3',
  stomach: 'M9 2c0 12 7-1 11 7 4 9-7 14-13 10-2-1-2 3-2 3m1-20c0 8 6 7 3 12-2 3-7-1-7 8',
  virus:
    'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M10 10h.2M14 14h.2',
  child:
    'M4 9c2-9 14-9 16 0 4 1 3 6 0 6-2 8-14 8-16 0-3 0-4-5 0-6M9 11v1m6-1v1m-5 4q2 2 4 0M12 3q4 5-1 4',
  med: 'M5 3H3v6a5 5 0 0 0 10 0V3h-2M8 14v2a6 6 0 0 0 12 0v-4M22 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  close: 'M6 6l12 12M6 18 18 6',
}
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name] || paths.file}"/></svg>`
}
let timer
function notify(message) {
  const box = $('#toast')
  box.textContent = message
  box.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (box.hidden = true), 3200)
}
function fail(error) {
  const target = dialog.open ? $('dialog output') : $('main output')
  if (target) target.textContent = error.message
  else notify(error.message)
}
window.addEventListener('unhandledrejection', (event) => fail(event.reason))
async function api(url, body, method = body ? 'POST' : 'GET') {
  const form = body instanceof FormData
  const res = await fetch('/api/' + url, {
    method,
    headers: body && !form ? { 'Content-Type': 'application/json' } : {},
    body: form ? body : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw Error(data?.error || 'Ошибка запроса. Обновите страницу.')
  return data
}
async function loadLibrary() {
  const data = await api('library')
  documents = data.documents
  situations = data.situations
  categories = data.categories
}
function popup(title, body) {
  dialog.innerHTML = `<div class="bar"><h2>${esc(title)}</h2><button class="plain" aria-label="Закрыть" onclick="dialog.close()">${icon('close')}</button></div>${body}<output></output>`
  dialog.showModal()
}
function heading(title, action = '') {
  document.title = title + ' · MedGuide'
  return `<div class="bar"><h1>${esc(title)}</h1>${action}</div>`
}
function option(value, text, current) {
  return `<option value="${esc(value)}" ${String(value) === String(current) ? 'selected' : ''}>${esc(text)}</option>`
}
function external(url, label, style = '') {
  return url
    ? `<a class="${style}" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${label} ↗</a>`
    : ''
}
function header() {
  const items = [
    ['home', 'Главная'],
    ['documents', 'Рекомендации'],
    ['situations', 'Клинические ситуации'],
    ['favorites', 'Избранное'],
    ['history', 'История'],
  ]
  if (user?.role === 'admin') items.push(['admin', 'Управление'])
  $('header').innerHTML =
    `<div class="wrap"><a class="logo" href="/"><svg viewBox="0 0 36 36"><rect width="36" height="36" rx="8" fill="#5956be"/><path stroke="white" stroke-width="4" d="M18 7v14M11 14h14"/><path stroke="white" d="M6 22l12 6 12-6"/></svg>MedGuide</a>
 <button id="menu" class="plain" aria-controls="sections" aria-expanded="false" onclick="this.setAttribute('aria-expanded',document.querySelector('nav').classList.toggle('open'))">Меню</button>
 <nav id="sections">${items.map(([path, label]) => `<a class="${page === path || page + 's' === path ? 'active' : ''}" href="/${path === 'home' ? '' : path}">${label}</a>`).join('')}</nav>
 ${user ? `<button class="soft" title="${esc(user.name)}" onclick="logout()">Выйти</button>` : `<a class="btn soft" href="/login">${icon('user')}Войти</a>`}</div>`
}
async function logout() {
  await api('logout', {})
  location.href = '/'
}
function login() {
  main.innerHTML = `<form class="panel login">${heading('Вход в MedGuide')}<label>Логин<input name="username" autocomplete="username" required></label><label>Пароль<input type="password" name="password" autocomplete="current-password" required></label><output></output><button>Войти</button></form>`
  $('form').onsubmit = async (e) => {
    e.preventDefault()
    const account = await api('login', Object.fromEntries(new FormData(e.target)))
    const back = params.get('back')
    location.href =
      back && /^\/[a-z]+(\?id=\d+)?$/.test(back) ? back : account.role === 'admin' ? '/admin' : '/'
  }
}
