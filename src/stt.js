// Speech-to-text adapter. Sarvam/Whisper ke liye isi shape ka object banao:
// { supported, listen({ onInterim, onFinal, onError, onEnd }) -> stop() }
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

export const webSpeech = {
  supported: !!SR,
  listen({ onInterim, onFinal, onError, onEnd }) {
    const r = new SR()
    r.lang = 'hi-IN'; r.interimResults = true
    let done = false
    const timer = setTimeout(() => r.stop(), 5000)
    r.onresult = e => {
      clearTimeout(timer)
      const res = [...e.results]
      const text = res.map(x => x[0].transcript).join(' ')
      if (res.at(-1).isFinal) { done = true; onFinal(text, res.at(-1)[0].confidence || 0.8) }
      else onInterim(text)
    }
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { done = true; onError('denied') }
      else if (e.error === 'network') { done = true; onError('network') }
    }
    r.onend = () => { clearTimeout(timer); if (!done) onError('silence'); onEnd() }
    r.start()
    return () => { done = true; r.abort() }
  },
}

export function speak(text) {
  if (!window.speechSynthesis) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'hi-IN'; u.rate = 0.85
  const v = speechSynthesis.getVoices().find(v => v.lang.startsWith('hi'))
  if (v) u.voice = v
  speechSynthesis.speak(u)
}
