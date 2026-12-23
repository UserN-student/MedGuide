const express = require('express')
const session = require('express-session')
const { randomBytes } = require('node:crypto')
const path = require('node:path')
const app = express()
app.disable('x-powered-by')
app.use(express.static(path.join(__dirname, 'public')))
app.use(express.json({ limit: '256kb' }))
app.use(
  session({
    secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
    name: 'medguide.sid',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 3600000 },
  }),
)

app.use(
  '/api',
  (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'GET' && req.headers['sec-fetch-site'] === 'cross-site')
      return res.sendStatus(403)
    next()
  },
  require('./routes/auth'),
  require('./routes/library'),
)

app.use(
  '/api/admin',
  (req, res, next) => {
    req.body ??= {}
    next()
  },
  require('./routes/admin'),
)
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  let message = 'Не удалось выполнить операцию'
  if (err.status === 413) message = 'Слишком большой объём данных'
  else if (err.status === 400) message = err.type ? 'Проверьте формат запроса' : err.message
  else if (err.code === 'LIMIT_FILE_SIZE') message = 'Максимальный размер файла — 50 МБ'
  else if (err.name === 'MulterError') message = 'Проверьте файл и поля формы'
  else if (err.errcode === 2067) message = 'Такая запись уже существует'
  else if (err.errcode === 787) message = 'Запись используется или связанный объект не найден'
  else {
    console.error(err)
    return res.status(500).json({ error: message })
  }
  res.status(400).json({ error: message })
})

app.get(
  ['/documents', '/document', '/situations', '/situation', '/history', '/favorites', '/admin', '/login'],
  (req, res) => res.sendFile(path.join(__dirname, 'public/index.html')),
)
const port = process.env.PORT || 3003
module.exports = app
if (require.main === module)
  require('./database/seed')().then(() =>
    app.listen(port, 'localhost', () => console.log('MedGuide http://localhost:' + port)),
  )
