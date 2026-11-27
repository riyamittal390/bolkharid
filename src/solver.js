
import { SUPPLIERS } from './data.js'

// Deterministic budget-based order solver
export function solve(products, budget = {}, added = [], removed = []) {
  const cashBudget = Math.max(0, Number(budget.cash) || 0)
  const creditBudget = Math.max(0, Number(budget.credit) || 0)

  // Overstocked products must never enter the order
  const wanted = products
    .filter(p =>
      p.status !== 'overstocked' &&
      !removed.includes(p.id) &&
      (added.includes(p.id) || p.status === 'low')
    )
    .map(p => ({
      ...p,
      target: Math.max(1, Number(p.target) || 1),
      price: Math.max(0, Number(p.price) || 0)
    }))
    .filter(p => p.price > 0)
    .sort((a, b) =>
      Number(added.includes(b.id)) - Number(added.includes(a.id))
    )

  const qty = {}
  const paid = {}

  let cashLeft = cashBudget
  let creditLeft = creditBudget

  function buyOne(p) {
    const supplier = SUPPLIERS[p.supplier]
    const canCredit = supplier?.credit === true

    // Credit can only be used with credit-approved suppliers
    const useCredit = canCredit
      ? Math.min(creditLeft, p.price)
      : 0

    const useCash = p.price - useCredit

    if (useCash > cashLeft) return false

    cashLeft -= useCash
    creditLeft -= useCredit

    qty[p.id] = (qty[p.id] || 0) + 1

    if (!paid[p.id]) {
      paid[p.id] = { cash: 0, credit: 0 }
    }

    paid[p.id].cash += useCash
    paid[p.id].credit += useCredit

    return true
  }

  // Give cash-only suppliers priority
  const ordered = [...wanted].sort((a, b) => {
    const aCredit = SUPPLIERS[a.supplier]?.credit === true
    const bCredit = SUPPLIERS[b.supplier]?.credit === true

    if (aCredit !== bCredit) return Number(aCredit) - Number(bCredit)

    return Number(added.includes(b.id)) -
      Number(added.includes(a.id))
  })

  // First allocate one unit to each requested product
  ordered.forEach(buyOne)

  // Then distribute remaining budget fairly
  let progress = true

  while (progress) {
    progress = false

    const next = wanted
      .filter(p => (qty[p.id] || 0) < p.target)
      .sort((a, b) => {
        const aProgress = (qty[a.id] || 0) / a.target
        const bProgress = (qty[b.id] || 0) / b.target

        if (aProgress !== bProgress) {
          return aProgress - bProgress
        }

        return Number(added.includes(b.id)) -
          Number(added.includes(a.id))
      })

    for (const p of next) {
      if (buyOne(p)) {
        progress = true
        break
      }
    }
  }

  const lines = wanted
    .filter(p => qty[p.id] > 0)
    .map(p => ({
      id: p.id,
      name: p.name,
      hi: p.hi,
      qty: qty[p.id],
      pack: p.pack,
      price: p.price,
      amount: qty[p.id] * p.price,
      cash: paid[p.id].cash,
      credit: paid[p.id].credit,
      supplier: p.supplier,
      reason: added.includes(p.id)
        ? 'aapne jodne ko bola'
        : 'khatam hone wali hai'
    }))

  const sum = key =>
    lines.reduce((total, line) => total + line[key], 0)

  return {
    lines,
    total: sum('amount'),
    cash: sum('cash'),
    credit: sum('credit'),

    short: wanted
      .filter(p => (qty[p.id] || 0) < p.target)
      .map(p => p.name),

    missed: wanted
      .filter(p => !qty[p.id])
      .map(p => p.name)
  }
}
