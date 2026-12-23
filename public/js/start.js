async function start() {
  user = await api('me')
  header()
  if (page === 'login') return login()
  if (!user && page === 'admin') return location.replace('/login')
  await loadLibrary()
  switch (page) {
    case 'home':
      return home()
    case 'documents':
    case 'situations':
      return catalog()
    case 'document':
    case 'situation':
      return detail()
    case 'favorites':
    case 'history':
      return showList()
    case 'admin':
      return user.role === 'admin' ? admin() : (main.innerHTML = heading('Доступ ограничен'))
  }
}
start().catch((error) => (main.textContent = error.message))
