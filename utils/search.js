function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replaceAll('ё', 'е')
}
function rank(rows, query) {
  const words = [...new Set(normalize(query).split(/\s+/).filter(Boolean))]
  if (!words.length) return rows
  const weights = {
    title: 10,
    keywords: 5,
    category: 4,
    description: 3,
    original_title: 2,
    indexed_text: 1,
  }
  return rows
    .map((row) => {
      const scores = words.map(() => 0)
      for (const [field, weight] of Object.entries(weights)) {
        const text = normalize(row[field])
        words.forEach((word, index) => {
          if (text.includes(word)) scores[index] += weight
        })
      }
      return { ...row, score: scores.every(Boolean) ? scores.reduce((a, b) => a + b, 0) : 0 }
    })
    .filter((row) => row.score)
    .sort((a, b) => b.score - a.score)
}
module.exports = { rank }
