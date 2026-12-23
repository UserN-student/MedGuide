const router = require('express').Router()
const bcrypt = require('bcryptjs')
const { db } = require('../database/db')
router.get('/me', (req, res) => res.json(req.session.user || null))
router.post('/login', async (req, res, next) => {
  const { username, password } = req.body || {}
  if (typeof username !== 'string' || typeof password !== 'string') return res.sendStatus(400)
  const row = db.prepare("SELECT * FROM users WHERE username=? AND role='admin'").get(username.trim())
  if (!row || !(await bcrypt.compare(password, row.password_hash)))
    return res.status(401).json({ error: 'Неверный логин или пароль' })
  req.session.regenerate((error) => {
    if (error) return next(error)
    req.session.user = { id: row.id, name: row.full_name, role: row.role }
    res.json(req.session.user)
  })
})
router.post('/logout', (req, res) => req.session.destroy(() => res.json(null)))
module.exports = router
