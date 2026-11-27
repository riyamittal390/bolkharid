import assert from 'node:assert/strict'
import { PRODUCTS } from './src/data.js'
import { parseAmount, parseIntent } from './src/nlu.js'
import { solve } from './src/solver.js'

for (const [s, n] of [['chaar hazaar', 4000], ['saade teen hazaar', 3500], ['4k', 4000], ['4,000', 4000], ['चार हज़ार', 4000], ['dhai hazaar', 2500], ['teen hazaar paanch sau', 3500]])
  assert.equal(parseAmount(s), n, s)
const p = (s, stage) => parseIntent(s, PRODUCTS, stage)
assert.equal(p('Maggi khatam hone wali hai').status, 'low')
assert.equal(p('मैगी खत्म होने वाली है').matches[0].id, 'maggi')
assert.equal(p('Biscuit abhi bahut pada hai').status, 'overstocked')
const b = p('4,000 cash hai aur 3,000 udhaar mil sakta hai. Kya mangaun?')
assert.deepEqual([b.type, b.cash, b.credit], ['budget', 4000, 3000])
const w = p('chaar hazaar cash hai aur saade teen hazaar udhaar')
assert.deepEqual([w.cash, w.credit], [4000, 3500])
const e = p('Tel bhi jodo, biscuit hata do')
assert.deepEqual([e.type, e.add, e.remove], ['edit', ['tel'], ['biscuit']])
assert.deepEqual([p('Tel ka rate 130 hai').type, p('Tel ka rate 130 hai').price], ['rate', 130])
assert.equal(p('Theek hai, bhej do', 'order').type, 'approve')
assert.equal(p('Theek hai, bhej do', 'preview').type, 'approve')
assert.equal(p('haan bhejo', 'preview').type, 'send')
assert.equal(p('haan', 'order').type, 'yes')
assert.equal(p('ruko', 'preview').type, 'cancel')
assert.deepEqual(p('Lux khatam hai').ambiguous, ['lux_s', 'lux_b'])
assert.equal(p('xyz khatam hai').type, 'unknown')

const products = PRODUCTS.map(x => x.id === 'maggi' ? { ...x, status: 'low' } : x.id === 'biscuit' ? { ...x, status: 'overstocked' } : x)
for (const [cash, credit] of [[4000, 3000], [500, 0], [0, 3000], [1500, 100], [0, 0]]) {
  const o = solve(products, { cash, credit })
  assert.ok(o.cash <= cash && o.credit <= credit, 'budget')
  assert.ok(o.lines.every(l => l.id !== 'biscuit' && (l.supplier !== 'gupta' || l.credit === 0)))
  console.log(cash, credit, '->', o.total, o.lines.map(l => `${l.name}x${l.qty}`).join(', '))
}
assert.equal(p('haan mat bhejo', 'preview').type, 'cancel')
console.log('ALL TESTS PASSED')
