import { SUPPLIERS } from './data.js'

// Deterministic greedy solver. Priority: low items, phir user ke jode hue.
// Pehle har item ka thoda-thoda (round robin), taaki budget ek item me na chala jaye.
export function solve(products, { cash, credit }, added = [], removed = []) {
  const wanted = products
    .filter(p => !removed.includes(p.id) && (added.includes(p.id) || p.status === 'low'))
    .sort((a, b) => added.includes(b.id) - added.includes(a.id))
  const qty = {}, paid = {}
  let cashLeft = cash, creditLeft = credit
  const buyOne = p => {
    const canCredit = SUPPLIERS[p.supplier].credit
    // credit wale supplier pe pehle udhaar, cash bina-udhaar walon ke liye bachao
    const useCredit = canCredit ? Math.min(creditLeft, p.price) : 0
    const useCash = p.price - useCredit
    if (useCash > cashLeft) return false
    cashLeft -= useCash; creditLeft -= useCredit
    qty[p.id] = (qty[p.id] || 0) + 1
    paid[p.id] ||= { cash: 0, credit: 0 }
    paid[p.id].cash += useCash; paid[p.id].credit += useCredit
    return true
  }
  // bina-udhaar wale item pehle, warna cash khatam ho sakta hai
  const order = [...wanted].sort((a, b) => SUPPLIERS[a.supplier].credit - SUPPLIERS[b.supplier].credit)
  const first = [...order].sort((a, b) => added.includes(b.id) - added.includes(a.id))
  first.forEach(buyOne)
  let progress = true
  while (progress) {
    progress = false
    // jiska target sabse kam poora hua, use pehle
    const next = wanted.filter(p => (qty[p.id] || 0) < p.target)
      .sort((a, b) => (qty[a.id] || 0) / a.target - (qty[b.id] || 0) / b.target)
    for (const p of next) if (buyOne(p)) { progress = true; break }
  }
  const lines = wanted.filter(p => qty[p.id]).map(p => ({
    id: p.id, name: p.name, hi: p.hi, qty: qty[p.id], pack: p.pack, price: p.price,
    amount: qty[p.id] * p.price, ...paid[p.id], supplier: p.supplier,
    reason: added.includes(p.id) ? 'aapne jodne ko bola' : 'khatam hone wali hai',
  }))
  const sum = k => lines.reduce((s, l) => s + l[k], 0)
  return { lines, total: sum('amount'), cash: sum('cash'), credit: sum('credit'),
    short: wanted.filter(p => (qty[p.id] || 0) < p.target).map(p => p.name),
    missed: wanted.filter(p => !qty[p.id]).map(p => p.name) }
}
