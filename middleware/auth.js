function requireAdmin(req, res, next) {
  if (req.session.user?.role !== 'admin')
    return res.status(403).json({ error: 'Требуются права администратора' })
  next()
}
module.exports = { requireAdmin }
