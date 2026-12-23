const express = require('express')
const session = require('express-session')
const { randomBytes } = require('node:crypto')
const path = require('node:path')
const app = express()
app.disable('x-powered-by')
app.use(express.static(path.join(__dirname, 'public')))
app.use(express.json({limit:'80kb'}))
app.use(session({
  secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
  name:'medguide.sid', resave:false, saveUninitialized:false,
  cookie:{ httpOnly:true, sameSite:'lax', maxAge: 8*3600000 }
}))

const port = process.env.PORT || 3003
require('./database/seed')().then(() => app.listen(port, 'localhost', () => console.log('MedGuide http://localhost:' + port)))
