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

app.use('/api', (req,res,next)=>{
  res.set('Cache-Control','no-store')
  if(req.method!=='GET' && req.headers['sec-fetch-site']==='cross-site') return res.sendStatus(403)
  next()
},require('./routes/auth'),require('./routes/library'))

const port = process.env.PORT || 3003
require('./database/seed')().then(() => app.listen(port, 'localhost', () => console.log('MedGuide http://localhost:' + port)))

