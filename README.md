# BolKharid

Voice-first buying assistant for small kirana owners (Hindi / Hinglish).

## Run
    npm install
    npm run dev
    npm test

Chrome mein kholiye. Bina mic test karne ke liye neeche **Debug panel** use kijiye.

## Deploy (Vercel)
GitHub repo import karein, framework "Vite", Deploy.

## Kaise kaam karta hai
- Speech: Web Speech API (`src/stt.js`; Sarvam/Whisper ke liye adapter badlein)
- Samajh: rules + Fuse.js fuzzy match (`src/nlu.js`)
- Order: deterministic greedy solver, LLM nahi (`src/solver.js`)
- Data: browser localStorage mein mock data

## Demo ki seemaayein
- Bill photo parse nahi hoti; sample bill dikhaya jata hai.
- Order sirf WhatsApp draft banata hai; user khud bhejta hai.
- Stock aur bill data mock hai.
