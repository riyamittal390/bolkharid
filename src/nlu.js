import Fuse from 'fuse.js'

const DEV = { 'हज़ार': 'hazaar', 'हजार': 'hazaar', 'सौ': 'sau', 'साढ़े': 'saade', 'साढ़े': 'saade', 'सवा': 'sawa', 'ढाई': 'dhai', 'डेढ़': 'dedh', 'डेढ़': 'dedh',
  'एक': 'ek', 'दो': 'do', 'तीन': 'teen', 'चार': 'chaar', 'पांच': 'paanch', 'पाँच': 'paanch', 'छह': 'chhe', 'सात': 'saat', 'आठ': 'aath', 'नौ': 'nau', 'दस': 'das',
  'नकद': 'cash', 'कैश': 'cash', 'उधार': 'udhaar', 'कम': 'kam', 'खतम': 'khatam', 'खत्म': 'khatam', 'ख़त्म': 'khatam', 'बहुत': 'bahut', 'ज्यादा': 'zyada', 'ज़्यादा': 'zyada', 'पड़ा': 'pada', 'पड़ा': 'pada',
  'जोड़ो': 'jodo', 'जोड़ो': 'jodo', 'हटा': 'hata', 'हटाओ': 'hatao', 'भेज': 'bhej', 'भेजो': 'bhejo', 'रुको': 'ruko', 'हाँ': 'haan', 'हां': 'haan', 'ठीक': 'theek', 'सही': 'sahi', 'नहीं': 'nahi', 'रेट': 'rate', 'मंगाऊं': 'mangaun', 'मंगाऊँ': 'mangaun' }

export function normalize(text) {
  let t = ` ${text.toLowerCase().normalize('NFC')} `
  t = t.replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d))
  t = t.replace(/(\d),(?=\d)/g, '$1').replace(/[?!।,]|\.(?!\d)/g, ' ')
  return t.split(/\s+/).filter(Boolean).map(w => DEV[w] || DEV[w.normalize('NFD')] || w).join(' ')
}

const NUM = { ek: 1, do: 2, teen: 3, tin: 3, chaar: 4, char: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, che: 6, saat: 7, sat: 7, aath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, pandrah: 15, bees: 20, pachees: 25, tees: 30, chalis: 40, pachas: 50, dedh: 1.5, dhai: 2.5 }

// "saade teen hazaar paanch sau", "4k", "4000"
export function parseAmount(phrase) {
  let total = 0, cur = null, mod = 0, seen = false
  for (const w of normalize(phrase).split(' ')) {
    const k = w.match(/^(\d+(\.\d+)?)k$/)
    if (k) { total += +k[1] * 1000; seen = true; continue }
    if (/^\d+(\.\d+)?$/.test(w)) { cur = +w; seen = true }
    else if (w === 'saade' || w === 'sade') mod = 0.5
    else if (w === 'sawa') mod = 0.25
    else if (w in NUM) { cur = NUM[w] + mod; mod = 0 }
    else if (w === 'hazaar' || w === 'hazar' || w === 'hajar' || w === 'hajaar') { total += (cur ?? 1 + mod) * 1000; cur = null; mod = 0; seen = true }
    else if (w === 'sau') { total += (cur ?? 1 + mod) * 100; cur = null; mod = 0; seen = true }
  }
  if (cur != null && (seen || cur >= 100)) total += cur
  return total || null
}

export function parseBudget(t) {
  const cashAt = t.search(/\b(cash|nakad|naqad)\b/), udAt = t.search(/\b(udhaar|udhar|credit)\b/)
  // "aur" / "or" se hisse alag, taaki har amount apne shabd ke saath rahe
  let cash = null, credit = null
  for (const part of t.split(/\b(?:aur|or|and)\b/)) {
    const a = parseAmount(part)
    if (a == null) continue
    if (/\b(udhaar|udhar|credit)\b/.test(part)) credit = a
    else cash = a
  }
  if (cash == null && credit == null) return null
  if (cashAt < 0 && udAt < 0 && !/(hazaar|hazar|hajar|sau|\dk\b|\d{3,}|rupa?ye?|budget)/.test(t)) return null
  return { cash: cash || 0, credit: credit || 0 }
}

export function findProducts(text, products) {
  const t = ` ${normalize(text)} `
  const entries = products.flatMap(p => p.aliases.map(a => ({ id: p.id, a: normalize(a) })))
  const found = new Map()
  let rest = t
  // pehle exact alias, lambe wale sabse pehle
  for (const e of [...entries].sort((x, y) => y.a.length - x.a.length)) {
    if (rest.includes(` ${e.a} `)) { found.set(e.id, Math.max(found.get(e.id) || 0, 0.95)); rest = rest.replace(` ${e.a} `, ' | ') }
  }
  // "lux" akela: dono me se kaunsa?
  if (/ (lux|लक्स) /.test(rest)) return { matches: [...found].map(([id, score]) => ({ id, score })), ambiguous: ['lux_s', 'lux_b'] }
  const fuse = new Fuse(entries, { keys: ['a'], includeScore: true, threshold: 0.4 })
  const STOP = new Set('khatam hone wali wala hai hain bahut abhi pada kam zyada jodo hata do bhi aur rate ka ki ke mangao mat nahi stock low'.split(' '))
  for (const w of rest.split(' ')) {
    if (w.length < 4 || STOP.has(w)) continue
    const r = fuse.search(w)[0]
    if (r && Math.abs(r.item.a.length - w.length) <= 2 && !found.has(r.item.id)) found.set(r.item.id, +(1 - r.score).toFixed(2))
  }
  return { matches: [...found].map(([id, score]) => ({ id, score })), ambiguous: null }
}

const has = (t, re) => re.test(` ${t} `)

export function parseIntent(raw, products, stage = 'idle', confidence = 1) {
  const t = normalize(raw)
  const base = { text: t, confidence }
  if (has(t, / (ruko|cancel|rehne do|band karo) /)) return { ...base, type: 'cancel' }
  const { matches, ambiguous } = findProducts(t, products)
  const withItems = { ...base, matches, ambiguous }

  const rate = t.match(/ ?(?:rate|bhav|daam)\D*?(\d+(?:\.\d+)?)/)
  if (rate && (matches.length || ambiguous)) return { ...withItems, type: 'rate', price: +rate[1] }

  // edit: har hisse ka apna verb ("tel bhi jodo, biscuit hata do")
  const add = [], remove = []
  const verbs = /\b(jodo|jod|add|dalo|daal do|hata do|hatao|hata|nikalo|nikal do)\b/g
  let last = 0, m
  while ((m = verbs.exec(t))) {
    const ids = findProducts(t.slice(last, m.index), products).matches.map(x => x.id)
    ;(/jod|add|dal|daal/.test(m[1]) ? add : remove).push(...ids)
    last = verbs.lastIndex
  }
  if (last) return { ...withItems, type: 'edit', add, remove }

  const budget = parseBudget(t)
  if (budget && !matches.length) return { ...base, type: 'budget', ...budget }

  if (matches.length || ambiguous) {
    if (has(t, / (khatam|kam|nahi hai|low|khali) /)) return { ...withItems, type: 'stock', status: 'low' }
    if (has(t, / (bahut|zyada|jyada|overstock) /)) return { ...withItems, type: 'stock', status: 'overstocked' }
  }
  if (has(t, / (mat|nahi) (bhej|bhejo) /) || has(t, / (bhej|bhejo) mat /)) return { ...base, type: 'cancel' }
  // "bhej do" sirf order dikhne par; asli bhejna sirf "haan bhejo" se
  if (stage === 'preview' && has(t, / (haan|han) .*(bhejo|bhej) /)) return { ...base, type: 'send' }
  if (has(t, / (bhej|bhejo) /)) return { ...base, type: 'approve' }
  if (has(t, / (nahi|galat) /)) return { ...base, type: 'no' }
  if (has(t, / (haan|han|sahi|theek|thik|ok) /)) return { ...base, type: 'yes' }
  if (budget) return { ...base, type: 'budget', ...budget }
  if (matches.length || ambiguous) return { ...withItems, type: 'unclear' }
  return { ...base, type: 'unknown' }
}
