<div align="center">

# ⚡ Debate Cascade

### Multi-agent AI debate with live real-world data

Three specialized AI agents — **Alpha**, **Victor**, **Tango** — argue, critique, and synthesize answers in real time, grounded by live data from six APIs.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node-18%2B-brightgreen)](https://nodejs.org)
[![React](https://img.shields.io/badge/React-18-61dafb?logo=react)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-5-646cff?logo=vite)](https://vitejs.dev)
[![Groq](https://img.shields.io/badge/LLM-Groq%20%2F%20Llama%203.3-f97316)](https://groq.com)

</div>

---

## How it works

```
Your question
     │
     ├─ classifyQuestion()  →  crypto / stocks / weather / news / science / general
     │
     ├─ fetchLiveData()     →  Binance · Finnhub · Open-Meteo · GNews · NASA · Wikipedia
     │                         (real-time data injected as context into every prompt)
     │
     ├─ Agent-Alpha  (Α)    →  Groq llama-3.3-70b  →  initial hypothesis
     ├─ Agent-Victor (V)    →  Groq llama-3.3-70b  →  adversarial critique
     └─ Agent-Tango  (T)    →  Groq llama-3.3-70b  →  final synthesis + verdict
```

---

## Quick Start

### Prerequisites
- Node.js 18+
- A free [Groq API key](https://console.groq.com) (takes 30 seconds, no credit card)

### 1 — Clone & install

```bash
git clone https://github.com/YOUR_USERNAME/debate-cascade.git
cd debate-cascade
npm install
```

### 2 — Configure API keys

```bash
cp .env.example .env
```

Open `.env` and fill in your keys. **Only `GROQ_API_KEY` is required** — the rest unlock optional live data sources:

```env
GROQ_API_KEY=gsk_...         # required — get free at console.groq.com
FINNHUB_API_KEY=...           # optional — stocks & forex (finnhub.io)
GNEWS_API_KEY=...             # optional — news headlines (gnews.io)
NASA_API_KEY=DEMO_KEY         # optional — space data (api.nasa.gov)
```

### 3 — Run

```bash
npm run dev
```

**Frontend →** http://localhost:3000  
**API Proxy →** http://localhost:3001

The terminal shows which keys loaded successfully on startup.

---

## API Keys — Where to Get Them

| Variable | Service | Get it here | Free tier | Required? |
|----------|---------|-------------|-----------|-----------|
| `GROQ_API_KEY` | Groq (LLM) | [console.groq.com](https://console.groq.com) → API Keys → Create | 6000 tok/min, no card needed | ✅ Yes |
| `FINNHUB_API_KEY` | Finnhub | [finnhub.io](https://finnhub.io) → Get free API key | 60 req/min | ⬜ No |
| `GNEWS_API_KEY` | GNews | [gnews.io](https://gnews.io) → Get API key | 100 req/day | ⬜ No |
| `NASA_API_KEY` | NASA | [api.nasa.gov](https://api.nasa.gov) → Generate Key | 1000 req/hr | ⬜ No (DEMO_KEY works) |

These APIs need **no key at all** and are always active:

| Service | Data | Limit |
|---------|------|-------|
| **Binance** | Live crypto prices (BTC, ETH, SOL…) | Unlimited |
| **Open-Meteo** | Live weather worldwide | 10k/day |
| **Wikipedia** | Trending articles + search | Unlimited |

---

## Why keys go in `.env` and not the browser

```
Browser  →  fetch("/api/chat")           →  Express (reads GROQ_API_KEY)  →  Groq
Browser  →  fetch("/api/finnhub/quote")  →  Express (reads FINNHUB_API_KEY) →  Finnhub
Browser  →  fetch("/api/gnews")          →  Express (reads GNEWS_API_KEY)  →  GNews
Browser  →  fetch("/api/nasa")           →  Express (reads NASA_API_KEY)   →  NASA
```

Your browser only ever talks to `localhost:3001`. Keys never appear in browser code, network requests, or DevTools. They live only in `.env` on your machine.

---

## Project Structure

```
debate-cascade/
│
├── .env.example              ← template — copy to .env and fill in keys
├── .env                      ← YOUR keys (git-ignored, never committed)
├── .gitignore
├── package.json              ← npm run dev starts both server + client
├── vite.config.js            ← proxies /api/* → localhost:3001
│
├── server/
│   └── index.js              ← Express proxy (port 3001)
│                               reads .env, forwards to Groq/Finnhub/GNews/NASA
│
├── src/
│   ├── main.jsx              ← React entry point
│   └── App.jsx               ← entire frontend (agents, live data, UI)
│
├── public/
│   └── favicon.svg
│
└── .github/
    └── workflows/
        └── ci.yml            ← GitHub Actions — lint + build on every push
```

---

## Live Data Auto-detection

The app reads your question and picks the right API automatically:

| Keywords detected | API called |
|------------------|------------|
| bitcoin, eth, crypto, blockchain, BTC… | Binance live prices |
| stock, NASDAQ, earnings, shares, bull… | Finnhub quotes + headlines |
| weather, temperature, rain, forecast… | Open-Meteo + IP geolocation |
| news, today, current events, crisis… | GNews article search |
| NASA, space, asteroid, Mars, orbit… | NASA APOD + Near Earth Objects |
| everything else | Wikipedia trending + search |

---

## Changing the AI Model

Open `server/index.js` and change `model` in the `/api/chat` endpoint:

```js
// Default — best balance of speed and quality
model: "llama-3.3-70b-versatile"

// Faster, slightly less capable
model: "llama-3.1-8b-instant"

// Deepseek (also free on Groq)
model: "deepseek-r1-distill-llama-70b"
```

Full model list: [console.groq.com/docs/models](https://console.groq.com/docs/models)

---

## Deployment

Build the frontend and serve everything from Express:

```bash
npm run build
# dist/ is ready — serve as static files from Express
# Set env variables on your host (Railway, Render, Fly.io, etc.)
```

Never commit `.env`. Always set environment variables via your host's secrets manager.

**Database:** accounts and debate history live in Supabase Postgres, because free hosts like Render wipe the local disk whenever the service sleeps or redeploys. Set `DATABASE_URL` to the Supabase **Session pooler** connection string (Supabase dashboard → Connect).

**Keep it awake on Render's free tier:** the server pings its own `/api/health` every 5 minutes (using the `RENDER_EXTERNAL_URL` Render sets automatically), so the free service never hits the 15-minute idle sleep. The health check also queries the database, which keeps the Supabase free project from pausing. On other hosts, set `KEEP_ALIVE_URL` to the public URL to enable it.

---

## Troubleshooting

**`GROQ_API_KEY not set` error**  
→ You created `.env.example` but not `.env`. Run `cp .env.example .env` then add your key.

**`Failed to fetch` / `ECONNREFUSED`**  
→ The Express server on port 3001 isn't running. Make sure you're using `npm run dev` (not `npm run client` alone).

**Stocks return no data**  
→ Finnhub needs a valid ticker symbol in ALL CAPS in your question (e.g. "AAPL", "TSLA", "MSFT").

**Groq rate limit**  
→ Free tier is 6000 tokens/min. Each debate uses ~3 × 800 tokens. Wait 30 seconds and retry.

**Port 3001 already in use**  
→ Change `const PORT = 3001` in `server/index.js` and update `proxy.target` in `vite.config.js`.

---

## License

MIT © 2025

---

<div align="center">
  <sub>Built with React · Vite · Groq · Express · Binance · Open-Meteo · NASA · Wikipedia · Finnhub · GNews</sub>
</div>
