import Fuse from 'fuse.js'

const DEV = {
  'हज़ार': 'hazaar', 'हजार': 'hazaar',
  'सौ': 'sau', 'साढ़े': 'saade', 'सवा': 'sawa',
  'ढाई': 'dhai', 'डेढ़': 'dedh',
  'एक': 'ek', 'दो': 'do', 'तीन': 'teen',
  'चार': 'chaar', 'पांच': 'paanch', 'पाँच': 'paanch',
  'छह': 'chhe', 'सात': 'saat', 'आठ': 'aath',
  'नौ': 'nau', 'दस': 'das',
  'नकद': 'cash', 'कैश': 'cash', 'उधार': 'udhaar',
  'और': 'aur', 'या': 'or', 'उधर': 'udhaar',
  'कम': 'kam', 'खतम': 'khatam', 'खत्म': 'khatam',
  'ख़त्म': 'khatam', 'बहुत': 'bahut',
  'ज्यादा': 'zyada', 'ज़्यादा': 'zyada',
  'पड़ा': 'pada', 'जोड़ो': 'jodo', 'जोड़': 'jod',
  'हटा': 'hata', 'हटाओ': 'hatao',
  'भेज': 'bhej', 'भेजो': 'bhejo',
  'रुको': 'ruko', 'हाँ': 'haan', 'हां': 'haan',
  'ठीक': 'theek', 'सही': 'sahi', 'नहीं': 'nahi',
  'रेट': 'rate', 'भाव': 'bhav',
  'मंगाऊं': 'mangaun', 'मंगाऊँ': 'mangaun'
  'और': 'aur',
  'उधर': 'udhaar',
}

export function normalize(text = '') {
  let t = String(text).toLowerCase().normalize('NFC')

  t = t.replace(/[०-९]/g, d =>
    '०१२३४५६७८९'.indexOf(d)
  )

  t = t
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/[?!।,]|[.](?!\d)/g, ' ')

  return t
    .split(/\s+/)
    .filter(Boolean)
    .map(w => DEV[w] || w)
    .join(' ')
}

const NUM = {
  ek: 1, do: 2, teen: 3, tin: 3,
  chaar: 4, char: 4, paanch: 5, panch: 5,
  chhe: 6, chhah: 6, che: 6,
  saat: 7, sat: 7, aath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, pandrah: 15,
  bees: 20, pachees: 25, tees: 30,
  chalis: 40, pachas: 50,
  dedh: 1.5, dhai: 2.5
}

export function parseAmount(phrase) {
  const words = normalize(phrase).split(' ')
  let total = 0
  let current = null
  let modifier = 0
  let seen = false

  for (const word of words) {
    const k = word.match(/^(\d+(?:\.\d+)?)k$/)

    if (k) {
      total += Number(k[1]) * 1000
      seen = true
      continue
    }

    if (/^\d+(?:\.\d+)?$/.test(word)) {
      current = Number(word)
      seen = true
    } else if (word === 'saade' || word === 'sade') {
      modifier = 0.5
    } else if (word === 'sawa') {
      modifier = 0.25
    } else if (word in NUM) {
      current = NUM[word] + modifier
      modifier = 0
    } else if (
      ['hazaar', 'hazar', 'hajar', 'hajaar'].includes(word)
    ) {
      total += (current ?? (1 + modifier)) * 1000
      current = null
      modifier = 0
      seen = true
    } else if (word === 'sau') {
      total += (current ?? (1 + modifier)) * 100
      current = null
      modifier = 0
      seen = true
    }
  }

  if (current !== null && seen) {
    total += current
  }

  return total > 0 ? total : null
}

export function parseBudget(text) {
  const t = normalize(text)

  const parts = t.split(/\b(?:aur|or|and)\b/)

  let cash = null
  let credit = null

  for (const part of parts) {
    const amount = parseAmount(part)
    if (amount === null) continue

    if (/\b(udhaar|udhar|credit)\b/.test(part)) {
      credit = amount
    } else if (/\b(cash|nakad|naqad)\b/.test(part)) {
      cash = amount
    } else if (cash === null) {
      cash = amount
    }
  }

  if (cash === null && credit === null) {
    return null
  }

  return {
    cash: cash ?? 0,
    credit: credit ?? 0
  }
}

export function findProducts(text, products) {
  const t = ` ${normalize(text)} `

  const entries = products.flatMap(p =>
    (p.aliases || []).map(alias => ({
      id: p.id,
      a: normalize(alias)
    }))
  )

  const found = new Map()
  let rest = t

  // Exact alias matching: longer names first
  for (const entry of [...entries].sort(
    (a, b) => b.a.length - a.a.length
  )) {
    if (rest.includes(` ${entry.a} `)) {
      found.set(entry.id, 0.95)
      rest = rest.replace(` ${entry.a} `, ' | ')
    }
  }

  // Lux alone is ambiguous: small or big?
  if (/ (lux|लक्स) /.test(rest)) {
    return {
      matches: [...found].map(([id, score]) => ({ id, score })),
      ambiguous: ['lux_s', 'lux_b']
    }
  }

  const fuse = new Fuse(entries, {
    keys: ['a'],
    includeScore: true,
    threshold: 0.35
  })

  const STOP = new Set(
    'khatam hone wali wala hai hain bahut abhi pada kam zyada jodo jod add hata do hatao hata nikalo bhi aur or rate bhav daam ka ki ke mangao mat nahi stock low cash udhaar credit'.split(' ')
  )

  for (const word of rest.split(' ')) {
    if (word.length < 4 || STOP.has(word)) continue

    const result = fuse.search(word)[0]

    if (
      result &&
      Math.abs(result.item.a.length - word.length) <= 2 &&
      !found.has(result.item.id)
    ) {
      found.set(
        result.item.id,
        Number((1 - result.score).toFixed(2))
      )
    }
  }

  return {
    matches: [...found].map(([id, score]) => ({ id, score })),
    ambiguous: null
  }
}

const has = (text, regex) => regex.test(` ${text} `)

export function parseIntent(
  raw,
  products,
  stage = 'idle',
  confidence = 1
) {
  const t = normalize(raw)
  const base = { text: t, confidence }

  if (has(t, /\b(ruko|cancel|rehne do|band karo)\b/)) {
    return { ...base, type: 'cancel' }
  }

  const { matches, ambiguous } = findProducts(t, products)
  const withItems = { ...base, matches, ambiguous }

  const rate = t.match(
    /\b(?:rate|bhav|daam)\D*(\d+(?:\.\d+)?)/ 
  )

  if (rate && (matches.length || ambiguous)) {
    return {
      ...withItems,
      type: 'rate',
      price: Number(rate[1])
    }
  }

  // Handle separate add/remove commands
  const add = []
  const remove = []

  const verbs =
    /\b(jodo|jod|add|dalo|daal do|hata do|hatao|hata|nikalo|nikal do)\b/g

  let last = 0
  let match

  while ((match = verbs.exec(t))) {
    const ids = findProducts(
      t.slice(last, match.index),
      products
    ).matches.map(x => x.id)

    if (/^(jodo|jod|add|dalo|daal do)$/.test(match[1])) {
      add.push(...ids)
    } else {
      remove.push(...ids)
    }

    last = verbs.lastIndex
  }

  if (last) {
    return {
      ...withItems,
      type: 'edit',
      add: [...new Set(add)],
      remove: [...new Set(remove)]
    }
  }

  const budget = parseBudget(t)

  if (budget && !matches.length) {
    return { ...base, type: 'budget', ...budget }
  }

  if (matches.length || ambiguous) {
    if (has(t, /\b(khatam|kam|nahi hai|low|khali)\b/)) {
      return { ...withItems, type: 'stock', status: 'low' }
    }

    if (has(t, /\b(bahut|zyada|jyada|overstock)\b/)) {
      return {
        ...withItems,
        type: 'stock',
        status: 'overstocked'
      }
    }
  }

  if (
    has(t, /\b(mat|nahi)\s+(bhej|bhejo)\b/) ||
    has(t, /\b(bhej|bhejo)\s+mat\b/)
  ) {
    return { ...base, type: 'cancel' }
  }

  if (
    stage === 'preview' &&
    has(t, /\b(haan|han)\b.*\b(bhejo|bhej)\b/)
  ) {
    return { ...base, type: 'send' }
  }

  if (has(t, /\b(bhej|bhejo)\b/)) {
    return { ...base, type: 'approve' }
  }

  if (has(t, /\b(nahi|galat)\b/)) {
    return { ...base, type: 'no' }
  }

  if (has(t, /\b(haan|han|sahi|theek|thik|ok)\b/)) {
    return { ...base, type: 'yes' }
  }

  if (budget) {
    return { ...base, type: 'budget', ...budget }
  }

  if (matches.length || ambiguous) {
    return { ...withItems, type: 'unclear' }
  }

  return { ...base, type: 'unknown' }
}
