import { useEffect, useRef, useState } from 'react'
import { PRODUCTS, BILLS, SUPPLIERS } from './data.js'
import { parseIntent } from './nlu.js'
import { solve } from './solver.js'
import { webSpeech, speak } from './stt.js'

const KEY = 'bolkharid-v1'
const fresh = () => ({ products: PRODUCTS, budget: null, added: [], removed: [] })
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || fresh() } catch { return fresh() } }
const rs = n => `₹${n.toLocaleString('en-IN')}`
const COLOR = { ok: 'bg-white border-gray-400', low: 'bg-red-600 border-red-700 text-white', overstocked: 'bg-orange-400 border-orange-600 text-black' }
const SAMPLES = ['Maggi khatam hone wali hai', 'Biscuit abhi bahut pada hai', '4,000 cash hai aur 3,000 udhaar mil sakta hai. Kya mangaun?', 'haan', 'Tel ka rate 130 hai', 'Tel bhi jodo, biscuit hata do', 'Theek hai, bhej do', 'haan bhejo', 'ruko', 'Lux khatam hai', 'xyz khatam hai']

export default function App() {
  const [data, setData] = useState(load)
  const [stage, setStage] = useState(() => {
      const saved = load()
      return saved.budget ? 'order' : 'idle'
  })  
  const [pending, setPending] = useState(null)
  const [transcript, setTranscript] = useState('')
  const [reply, setReply] = useState('Mic dabao aur bolo.')
  const [listening, setListening] = useState(false)
  const [tapOnly, setTapOnly] = useState(!webSpeech.supported)
  const [fails, setFails] = useState(0)
  const [debug, setDebug] = useState(null)
  const [showDebug, setShowDebug] = useState(false)
  const stop = useRef(null)

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* storage band ho to bhi app chale */ } }, [data])

  const say = text => { setReply(text); speak(text) }
  const order = data.budget && ['order', 'preview', 'sent'].includes(stage) ? solve(data.products, data.budget, data.added, data.removed) : null
  const name = id => data.products.find(p => p.id === id).name

  function showOrder(d, prefix) {
    const o = solve(d.products, d.budget, d.added, d.removed)
    setData(d); setStage('order'); setPending(null)
    if (prefix) return say(`${prefix} Total ${o.total}.`)
    if (!o.lines.length) return say(o.missed.length ? 'Itne paise mein kuch nahi aa sakta. Budget dobara bolo.' : 'Koi item low nahi hai. Pehle batao kya khatam ho raha hai.')
    if (o.missed.length) return say(`Itne paise mein sirf ${o.lines.map(l => l.name).join(' aur ')} aa sakta hai. Total ${o.total}.`)
    const top = o.lines.slice(0, 5).map(l => `${l.name} ${l.qty} ${l.pack}, kyunki ${l.reason}`).join('; ')
    say(`${top}. Total ${o.total}.`)
  }

  function mark(ids, status) {
    setData(d => ({ ...d, products: d.products.map(p => ids.includes(p.id) ? { ...p, status } : p),
      removed: d.removed.filter(i => !ids.includes(i)), added: status === 'overstocked' ? d.added.filter(i => !ids.includes(i)) : d.added }))
    if (data.budget) setStage('order')
    else setStage('idle')
    say(`${ids.map(name).join(' aur ')} ${status === 'low' ? 'low' : 'zyada stock'} mark kar diya.`)
  }

  function handle(text, confidence = 0.95) {
    if (!text.trim()) return fail()
    setTranscript(text)
    const i = parseIntent(text, data.products, stage, confidence)
    setDebug(i)

    if (i.type === 'cancel') { setStage('idle'); setPending(null); return say('Rok diya. Kuch nahi bheja.') }

    if (stage === 'ask') {
      const pick = i.matches?.find(m => pending.options.includes(m.id))?.id
        || (/chhota|chota|छोटा/.test(i.text) ? pending.options[0] : /bada|bara|बड़ा/.test(i.text) ? pending.options[1] : null)
      if (pick) return resolve(pick)
      if (i.type === 'unknown' || i.type === 'unclear') return say(pending.question)
    }

    const needsItem = ['stock', 'rate', 'edit', 'unclear'].includes(i.type)
    if (needsItem && i.ambiguous) return ask(i.ambiguous, i, 'Lux chhota ya bada?')
    if (confidence < 0.7) {
      if (needsItem && i.matches.length === 1) return ask([i.matches[0].id], i, `${name(i.matches[0].id)} bola kya?`)
      return say('Awaaz saaf nahi aayi, ek baar phir bolo.')
    }
    if (needsItem && i.type !== 'edit' && i.matches[0] && i.matches[0].score < 0.7)
      return ask([i.matches[0].id], i, `${name(i.matches[0].id)} bola kya?`)

    switch (i.type) {
      case 'stock': return mark(i.matches.map(m => m.id), i.status)
      case 'rate': return setRate(i.matches[0].id, i.price)
      case 'budget':
        setPending({ cash: i.cash, credit: i.credit }); setStage('budgetConfirm')
        return say(`Cash ${i.cash}, udhaar ${i.credit}, total ${i.cash + i.credit}, sahi?`)
      case 'edit': return edit(i.add, i.remove)
      case 'yes':
        if (stage === 'budgetConfirm') return showOrder({ ...data, budget: pending, added: [], removed: [] })
        if (stage === 'billConfirm') return applyBill()
        if (stage === 'order') return approve()
        if (stage === 'preview') return say('Bhejne ke liye haan bhejo boliye.')
        return say('Theek hai.')
      case 'no':
        if (stage === 'budgetConfirm') { setStage('idle'); return say('Budget dobara boliye.') }
        if (stage === 'billConfirm') return say('Galat rate boliye, jaise tel ka rate 130 hai.')
        setStage(order ? 'order' : 'idle'); return say('Theek hai, nahi bheja.')
      case 'approve': return stage === 'preview' ? say('Bhejne ke liye haan bhejo boliye.') : approve()
      case 'send': return send()
      case 'unclear': return say(`${name(i.matches[0].id)} khatam hai ya zyada pada hai?`)
      default: return say('Yeh naam samajh nahi aaya, dobara bolo ya photo lo.')
    }
  }

  function ask(options, intent, question) {
    setPending({ options, intent, question, back: stage }); setStage('ask'); say(question)
  }
  function resolve(id) {
    const { intent, back } = pending
    setStage(back); setPending(back === 'billConfirm' ? BILLS[0] : null)
    if (intent.type === 'rate') return setRate(id, intent.price)
    if (intent.type === 'edit') return edit([...intent.add, ...(/jod|add|dal/.test(intent.text) ? [id] : [])], [...intent.remove, ...(/hata|nikal/.test(intent.text) ? [id] : [])])
    if (intent.status) return mark([id], intent.status)
    say(`${name(id)} khatam hai ya zyada pada hai?`)
  }

  function setRate(id, price) {
    if (!(price > 0)) return say('Rate dobara boliye.')
    const d = { ...data, products: data.products.map(p => p.id === id ? { ...p, price } : p) }
    if (stage === 'order' || stage === 'preview') return showOrder(d, `${name(id)} ka rate ${price} kar diya.`)
    setData(d); say(`${name(id)} ka rate ${price} kar diya.`)
  }

  function applyBill() {
    setStage('idle'); setPending(null); say('Bill ke rate save ho gaye.')
  }

  function bill() {
    // Demo: photo ko parse nahi karte, sample bill dikhate hain. Vision API yahan lagegi.
    const b = BILLS[0]
    setData(d => ({ ...d, products: d.products.map(p => { const f = b.items.find(x => x[0] === p.id); return f ? { ...p, price: f[1] } : p }) }))
    setPending(b); setStage('billConfirm')
    say(`${b.items.length} items mile, ${name(b.items[0][0])} ${b.items[0][1]} rupaye, ${name(b.items[1][0])} ${b.items[1][1]} rupaye. Sahi hai?`)
  }

  function edit(add, remove) {
    if (!data.budget) return say('Pehle budget boliye.')
    if (!add.length && !remove.length) return say('Yeh naam samajh nahi aaya, dobara bolo ya photo lo.')
    const d = { ...data,
      added: [...new Set([...data.added.filter(i => !remove.includes(i)), ...add])],
      removed: [...new Set([...data.removed.filter(i => !add.includes(i)), ...remove])] }
    const o = solve(d.products, d.budget, d.added, d.removed)
    const msg = [...add.map(i => o.lines.some(l => l.id === i) ? `${name(i)} jod diya` : `${name(i)} budget mein nahi aaya`), ...remove.map(i => `${name(i)} hata diya`)].join(', ')
    showOrder(d, `${msg}.`)
  }

  function approve() {
    if (!order?.lines.length) return say('Abhi order nahi bana. Pehle budget boliye.')
    setStage('preview'); say(`Order total ${order.total}. Bhejna hai to haan bhejo boliye.`)
  }
  function send() {
    if (stage !== 'preview') return
    setStage('sent'); say('Order draft WhatsApp ke liye taiyar hai.')
  }

  function fail() {
    const n = fails + 1; setFails(n)
    say(n >= 2 ? 'Neeche ke button dabaiye.' : 'Awaaz saaf nahi aayi, ek baar phir bolo.')
  }

  const latest = useRef({})
  latest.current = { handle, fail }

  function mic() {
    if (listening) { stop.current?.(); return setListening(false) }
    window.speechSynthesis?.cancel()
    setListening(true); setTranscript('')
    try {
      stop.current = webSpeech.listen({
        onInterim: setTranscript,
        onFinal: (t, c) => { setFails(0); latest.current.handle(t, c) },
        onError: e => {
          if (e === 'silence') return latest.current.fail()
          setTapOnly(true)
          say(e === 'denied' ? 'Mic band hai. Button dabakar kaam kijiye.' : 'Internet dikkat hai. Button dabakar kaam kijiye.')
        },
        onEnd: () => setListening(false),
      })
    } catch { setListening(false); setTapOnly(true) }
  }

  const message = order ? ['Namaste, order:', ...Object.keys(SUPPLIERS).flatMap(s => {
    const l = order.lines.filter(x => x.supplier === s)
    return l.length ? [`\n*${SUPPLIERS[s].name}*`, ...l.map(x => `• ${x.name}: ${x.qty} ${x.pack}`)] : []
  }), `\nTotal: ${rs(order.total)} (cash ${rs(order.cash)}, udhaar ${rs(order.credit)})`].join('\n') : ''

  const big = 'rounded-2xl px-4 py-4 text-xl font-bold border-2 border-black active:scale-95'
  const showTap = tapOnly || fails >= 2

  return (
    <main className="mx-auto max-w-md min-h-screen bg-yellow-50 text-black p-4 space-y-4">
      <header className="text-center">
        <h1 className="text-3xl font-black">BolKharid <span className="text-2xl">बोलखरीद</span></h1>
      </header>

      {tapOnly && <p className="rounded-xl bg-black text-white p-3 text-lg">माइक नहीं चल रहा। Mic nahi chal raha, button dabaiye.</p>}

      <div className="flex flex-col items-center gap-2">
        <button onClick={mic} disabled={tapOnly} aria-label="Bolo"
          className={`h-36 w-36 rounded-full text-6xl border-4 border-black disabled:opacity-40 ${listening ? 'bg-red-600 animate-pulse' : 'bg-green-600'}`}>🎤</button>
        <p className="text-xl font-bold">{listening ? 'सुन रहा हूँ… Sun raha hoon' : 'बोलिए · Bolo'}</p>
      </div>

      {transcript && <p className="ml-8 rounded-2xl rounded-br-none bg-blue-700 text-white p-3 text-xl">“{transcript}”</p>}
      <div className="rounded-2xl rounded-bl-none bg-white border-2 border-black p-3 flex gap-3 items-start" aria-live="polite">
        <p className="flex-1 text-xl font-semibold">{reply}</p>
        <button onClick={() => speak(reply)} className="rounded-xl border-2 border-black px-3 py-2 text-xl" aria-label="Phir sunao">🔁</button>
      </div>

      {stage === 'ask' && <div className="grid grid-cols-2 gap-3">
        {pending.options.map(id => <button key={id} onClick={() => resolve(id)} className={`${big} bg-white`}>{name(id)}</button>)}
        {pending.options.length === 1 && <button onClick={() => { setStage(pending.back); setPending(null); say('Dobara boliye.') }} className={`${big} bg-white`}>Nahi</button>}
      </div>}
      {(stage === 'budgetConfirm' || stage === 'billConfirm') && <div className="space-y-3">
        {stage === 'billConfirm' && <ul className="rounded-2xl bg-white border-2 border-black p-3 text-lg">
          <li className="font-bold">Sample bill (demo)</li>
          {pending.items.map(([id]) => <li key={id} className="flex justify-between"><span>{name(id)}</span><span>{rs(data.products.find(p => p.id === id).price)}</span></li>)}
        </ul>}
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => handle('haan')} className={`${big} bg-green-600 text-white`}>हाँ · Haan</button>
          <button onClick={() => handle('nahi')} className={`${big} bg-white`}>नहीं · Nahi</button>
        </div>
      </div>}

      {order && <section className="rounded-2xl bg-white border-2 border-black p-3 space-y-2">
        <h2 className="text-2xl font-black">ऑर्डर · Order</h2>
        {order.lines.map(l => <div key={l.id} className="flex justify-between border-b pb-1">
          <div><p className="text-xl font-bold">{l.hi} {l.name} × {l.qty} {l.pack}</p><p className="text-base">{l.reason}</p></div>
          <p className="text-xl font-bold">{rs(l.amount)}</p>
        </div>)}
        {order.missed.length > 0 && <p className="text-lg text-red-700">Nahi aaya: {order.missed.join(', ')}</p>}
        <p className="text-2xl font-black">Total {rs(order.total)}</p>
        <p className="text-lg">Cash {rs(order.cash)} · Udhaar {rs(order.credit)}</p>
        {stage === 'order' && order.lines.length > 0 && <button onClick={approve} className={`${big} w-full bg-yellow-300`}>ठीक है · Theek hai</button>}
      </section>}

      {order && stage !== 'order' && <section className="rounded-2xl bg-green-100 border-2 border-green-800 p-3 space-y-3">
        <h2 className="text-xl font-black">WhatsApp draft</h2>
        <pre className="whitespace-pre-wrap font-sans text-lg bg-white rounded-xl p-3">{message}</pre>
        {stage === 'preview' ? <>
          <button onClick={send} className={`${big} w-full bg-green-600 text-white`}>✔ हाँ भेजो · Haan bhejo</button>
          <button onClick={() => handle('ruko')} className={`${big} w-full bg-white`}>रुको · Ruko</button>
        </> : <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={`${big} block text-center bg-green-600 text-white`}>WhatsApp kholo</a>}
      </section>}

      <label className={`${big} block text-center bg-white cursor-pointer`}>📷 बिल की फोटो · Bill photo
        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { if (e.target.files[0]) bill(); e.target.value = '' }} />
      </label>

      {showTap && <section className="space-y-2">
        <p className="text-lg font-bold">सामान दबाइए: ek baar = low, do baar = zyada</p>
        <div className="grid grid-cols-2 gap-2">
          {[[4000, 3000], [2000, 1000]].map(([c, u]) => <button key={c} className={`${big} bg-white`} onClick={() => handle(`${c} cash aur ${u} udhaar`)}>{rs(c)} + {rs(u)}</button>)}
        </div>
      </section>}

      <div className="flex flex-wrap gap-2">
        {data.products.map(p => <button key={p.id} disabled={!showTap}
          onClick={() => mark([p.id], p.status === 'low' ? 'overstocked' : 'low')}
          className={`rounded-full border-2 px-3 py-2 text-lg font-semibold ${COLOR[p.status]}`}>
          {p.hi} {p.name}{p.status === 'low' ? ' · कम' : p.status === 'overstocked' ? ' · ज़्यादा' : ''}</button>)}
      </div>

      <button onClick={() => setShowDebug(s => !s)} className="underline text-base">Debug panel</button>
      {showDebug && <section className="rounded-xl bg-gray-900 text-green-300 p-3 space-y-2 text-sm">
        <p>stage: {stage} | confidence: {debug?.confidence ?? '-'} | transcript: {transcript || '-'}</p>
        <pre className="overflow-x-auto">{JSON.stringify(debug, null, 2)}</pre>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map(s => <button key={s} onClick={() => handle(s)} className="rounded bg-gray-700 text-white px-2 py-1">{s}</button>)}
          <button onClick={() => handle('Maggi khatam hai', 0.4)} className="rounded bg-gray-700 text-white px-2 py-1">Low confidence</button>
          <button onClick={fail} className="rounded bg-gray-700 text-white px-2 py-1">Silence</button>
          <button onClick={bill} className="rounded bg-gray-700 text-white px-2 py-1">Sample bill</button>
          <button onClick={() => handle('500 cash hai')} className="rounded bg-gray-700 text-white px-2 py-1">Chhota budget</button>
          <button onClick={() => { setData(fresh()); setStage('idle'); setPending(null); setFails(0); setTranscript(''); setDebug(null); setReply('Reset ho gaya.') }} className="rounded bg-red-700 text-white px-2 py-1">Reset</button>
        </div>
      </section>}
    </main>
  )
}
