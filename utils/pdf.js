const { PDFParse } = require('pdf-parse')
const fs = require('node:fs')
const path = require('node:path')
const { storage } = require('../database/db')

function location(relative) {
  if (!relative || !/^(documents|demo-documents)\/[a-z0-9-]+\.pdf$/.test(relative)) return null
  return path.join(
    relative.startsWith('demo-') ? path.join(__dirname, '../database') : storage,
    relative,
  )
}
async function extract(file) {
  const parser = new PDFParse({ data: fs.readFileSync(file), isEvalSupported: false })
  try {
    const result = await parser.getText({ pageJoiner: '' })
    return (
      result.pages
        .map((page) => page.text.trim())
        .join(' ')
        .trim() || null
    )
  } catch (error) {
    if (error.name === 'InvalidPDFException') {
      throw Object.assign(new Error('Файл повреждён или не является PDF'), { status: 400 })
    }
    return null
  } finally {
    await parser.destroy()
  }
}
module.exports = { location, extract }
