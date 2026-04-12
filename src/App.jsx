import { useState, useEffect, useRef, useCallback } from "react";

// ─── Agents ───────────────────────────────────────────────────────────────────
const AGENTS = {
  ALPHA: { id: "ALPHA", callsign: "Agent-Alpha", role: "Initial Responder", color: "#6366f1", glow: "#6366f188", description: "Forms the first hypothesis. Delivers a structured initial answer with a full reasoning chain.", avatar: "Α" },
  VICTOR: { id: "VICTOR", callsign: "Agent-Victor", role: "Adversarial Critic", color: "#f59e0b", glow: "#f59e0b88", description: "Challenges Alpha's answer. Identifies logical gaps, unsupported claims, and alternative interpretations.", avatar: "V" },
  TANGO: { id: "TANGO", callsign: "Agent-Tango", role: "Synthesis Refiner", color: "#10b981", glow: "#10b98188", description: "Weighs both positions. Resolves contradictions and delivers the final, most defensible answer.", avatar: "T" }
};

const uid = () => Math.random().toString(36).slice(2, 10);
const nowStr = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const datStr = () => new Date().toLocaleDateString([], { month: "short", day: "numeric" });

// ═══════════════════════════════════════════════════════════════════════════════
// REAL-TIME DATA ENGINE
// ═══════════════════════════════════════════════════════════════════════════════

// ─── 1. Question Classifier ───────────────────────────────────────────────────
// Detects the dominant topic type from the question text.
function classifyQuestion(text) {
  const t = text.toLowerCase();
  const scores = {
    crypto: /\b(bitcoin|btc|ethereum|eth|crypto|coin|blockchain|defi|nft|solana|bnb|altcoin|satoshi|hodl|binance|coinbase)\b/.test(t) ? 3 : 0,
    stocks: /\b(stock|share|equity|market|nasdaq|s&p|dow|ipo|dividend|earnings|valuation|bull|bear|trade|invest|portfolio|ticker)\b/.test(t) ? 3 : 0,
    weather: /\b(weather|temperature|rain|snow|storm|climate|forecast|humidity|wind|flood|drought|heatwave|celsius|fahrenheit)\b/.test(t) ? 3 : 0,
    news: /\b(news|today|current|recent|latest|happening|event|politics|election|war|crisis|policy|government|world|breaking)\b/.test(t) ? 3 : 0,
    science: /\b(nasa|space|asteroid|planet|galaxy|rover|iss|moon|mars|launch|orbit|telescope|black hole|comet|satellite)\b/.test(t) ? 3 : 0,
    wiki: /\b(who is|what is|explain|history|biography|define|meaning|origin|why does|how does|when did|concept|theory)\b/.test(t) ? 2 : 0,
  };
  const top = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return top[0][1] > 0 ? top[0][0] : "search";
}

// ─── 2. Data Fetchers (all zero-key or key-in-UI) ────────────────────────────

async function fetchCrypto(question) {
  const sym = question.match(/\b(BTC|ETH|SOL|BNB|ADA|DOGE|XRP|DOT|AVAX|MATIC)\b/i)?.[1]?.toUpperCase() || "BTC";
  const symbolMap = { BTC: "BTCUSDT", ETH: "ETHUSDT", SOL: "SOLUSDT", BNB: "BNBUSDT", ADA: "ADAUSDT", DOGE: "DOGEUSDT", XRP: "XRPUSDT", DOT: "DOTUSDT", AVAX: "AVAXUSDT", MATIC: "MATICUSDT" };
  const pair = symbolMap[sym] || "BTCUSDT";
  try {
    const [ticker, stats] = await Promise.all([
      fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${pair}`).then(r => r.json()),
      fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`).then(r => r.json()),
    ]);
    const price = parseFloat(ticker.price);
    const change = parseFloat(stats.priceChangePercent);
    const high = parseFloat(stats.highPrice);
    const low = parseFloat(stats.lowPrice);
    const vol = parseFloat(stats.volume);
    return {
      source: "Binance (real-time)",
      icon: "₿",
      color: "#f59e0b",
      summary: `${sym}: $${price.toLocaleString()} (${change >= 0 ? "+" : ""}${change.toFixed(2)}% 24h)`,
      detail: `24h High: $${high.toLocaleString()} · Low: $${low.toLocaleString()} · Volume: ${(vol / 1e6).toFixed(2)}M`,
      context: `LIVE CRYPTO DATA (Binance, as of ${nowStr()}):
- ${sym}/USDT Price: $${price.toLocaleString()}
- 24h Change: ${change >= 0 ? "+" : ""}${change.toFixed(2)}%
- 24h High: $${high.toLocaleString()} | Low: $${low.toLocaleString()}
- 24h Trading Volume: ${(vol / 1e6).toFixed(2)}M ${sym}`
    };
  } catch { return null; }
}

async function fetchStocks(question) {
  // Key is server-side in .env — always attempt the request
  const symMatch = question.match(/\b([A-Z]{1,5})\b/);
  if (!symMatch) return null;
  const sym = symMatch[1];
  try {
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const [quote, news] = await Promise.all([
      fetch(`/api/finnhub/quote?symbol=${sym}`).then(r => r.json()),
      fetch(`/api/finnhub/company-news?symbol=${sym}&from=${yesterday}&to=${today}`).then(r => r.json()),
    ]);
    if (!quote.c) return null;
    const change = ((quote.c - quote.pc) / quote.pc * 100).toFixed(2);
    const topNews = Array.isArray(news) ? news.slice(0, 2).map(n => `• ${n.headline}`).join("\n") : "";
    return {
      source: "Finnhub (real-time)",
      icon: "📈",
      color: "#10b981",
      summary: `${sym}: $${quote.c?.toFixed(2)} (${change >= 0 ? "+" : ""}${change}% today)`,
      detail: `Open: $${quote.o?.toFixed(2)} · High: $${quote.h?.toFixed(2)} · Low: $${quote.l?.toFixed(2)}`,
      context: `LIVE STOCK DATA (Finnhub, as of ${nowStr()}):
- ${sym} Current Price: $${quote.c?.toFixed(2)}
- Change: ${change >= 0 ? "+" : ""}${change}% from previous close $${quote.pc?.toFixed(2)}
- Today: Open $${quote.o?.toFixed(2)} | High $${quote.h?.toFixed(2)} | Low $${quote.l?.toFixed(2)}
${topNews ? `\nRecent headlines:\n${topNews}` : ""}`
    };
  } catch { return null; }
}

async function fetchWeather(question) {
  // Extract location from question or use IP geolocation
  let lat = 12.9716, lon = 77.5946, city = "Bengaluru"; // default
  try {
    // ip-api.com has open CORS — works from browser without key
    const geo = await fetch("http://ip-api.com/json/?fields=lat,lon,city").then(r => r.json());
    if (geo.city) { lat = geo.lat; lon = geo.lon; city = geo.city; }
  } catch { }
  try {
    const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weathercode&timezone=auto`).then(r => r.json());
    const c = w.current;
    const codes = { 0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Fog", 51: "Light drizzle", 61: "Light rain", 71: "Light snow", 80: "Rain showers", 95: "Thunderstorm" };
    const desc = codes[c.weathercode] || `Code ${c.weathercode}`;
    return {
      source: "Open-Meteo (real-time)",
      icon: "🌤",
      color: "#38bdf8",
      summary: `${city}: ${c.temperature_2m}°C, ${desc}`,
      detail: `Humidity: ${c.relative_humidity_2m}% · Wind: ${c.wind_speed_10m} km/h · Rain: ${c.precipitation}mm`,
      context: `LIVE WEATHER DATA (Open-Meteo, as of ${nowStr()}):
- Location: ${city} (${lat.toFixed(2)}, ${lon.toFixed(2)})
- Temperature: ${c.temperature_2m}°C
- Conditions: ${desc}
- Humidity: ${c.relative_humidity_2m}%
- Wind Speed: ${c.wind_speed_10m} km/h
- Precipitation: ${c.precipitation} mm`
    };
  } catch { return null; }
}

async function fetchNews(question) {
  // Key is server-side in .env — always attempt the request
  const q = encodeURIComponent(question.slice(0, 60));
  try {
    const data = await fetch(`/api/gnews?q=${q}&lang=en&max=5`).then(r => r.json());
    if (!data.articles?.length) return null;
    const articles = data.articles.slice(0, 4);
    return {
      source: "GNews (real-time)",
      icon: "📰",
      color: "#e879f9",
      summary: `${data.totalArticles || articles.length} articles found`,
      detail: articles[0].title.slice(0, 70) + "…",
      context: `LIVE NEWS CONTEXT (GNews, as of ${nowStr()}):
${articles.map((a, i) => `${i + 1}. ${a.title}\n   Source: ${a.source.name} | ${a.publishedAt?.slice(0, 10)}\n   ${a.description?.slice(0, 120) || ""}`).join("\n\n")}`
    };
  } catch { return null; }
}

async function fetchScience(question) {
  // NASA APOD + asteroid feed — DEMO_KEY works (50/day)
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [apod, neo] = await Promise.all([
      fetch(`/api/nasa?endpoint=planetary/apod`).then(r => r.json()),
      fetch(`/api/nasa?endpoint=neo/rest/v1/feed&start_date=${today}`).then(r => r.json()),
    ]);
    const neoCount = neo.element_count || 0;
    const hazardous = Object.values(neo.near_earth_objects || {}).flat().filter(n => n.is_potentially_hazardous_asteroid).length;
    return {
      source: "NASA Open APIs",
      icon: "🔭",
      color: "#6366f1",
      summary: `APOD: "${apod.title?.slice(0, 40)}…"`,
      detail: `${neoCount} near-earth objects today, ${hazardous} potentially hazardous`,
      context: `LIVE NASA DATA (as of ${nowStr()}):
Astronomy Picture of the Day:
- Title: ${apod.title}
- Date: ${apod.date}
- Description: ${apod.explanation?.slice(0, 300)}…

Near-Earth Objects Today:
- Total tracked: ${neoCount}
- Potentially hazardous: ${hazardous}`
    };
  } catch { return null; }
}

async function fetchWiki(question) {
  // Wikipedia trending + search
  const today = new Date();
  const dateStr = `${today.getFullYear()}/${String(today.getMonth() + 1).padStart(2, "0")}/${String(today.getDate()).padStart(2, "0")}`;
  try {
    const [trending, search] = await Promise.all([
      fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${dateStr}`).then(r => r.json()).catch(() => null),
      fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(question.slice(0, 60))}&srlimit=3&format=json&origin=*`).then(r => r.json()),
    ]);
    const top5 = trending?.items?.[0]?.articles?.slice(0, 5).map(a => a.article.replace(/_/g, " ")) || [];
    const results = search?.query?.search || [];
    return {
      source: "Wikipedia (live)",
      icon: "📖",
      color: "#a78bfa",
      summary: top5.length ? `Trending: ${top5[0]}` : "Wikipedia context loaded",
      detail: results[0]?.snippet?.replace(/<[^>]+>/g, "").slice(0, 80) + "…" || "",
      context: `LIVE WIKIPEDIA CONTEXT (as of ${nowStr()}):
${top5.length ? `Today's top trending articles:\n${top5.map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\n` : ""}Search results for "${question.slice(0, 50)}":
${results.map((r, i) => `${i + 1}. ${r.title}\n   ${r.snippet?.replace(/<[^>]+>/g, "").slice(0, 200)}`).join("\n\n")}`
    };
  } catch { return null; }
}

async function fetchSerper(question) {
  try {
    const r = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: question, num: 3 })
    }).then(r => r.json());
    if (!r.organic || !r.organic.length) return await fetchWiki(question);
    const results = r.organic.slice(0, 3);
    return {
      source: "Google Search (Serper)",
      icon: "🌐",
      color: "#3b82f6",
      summary: results[0].title.slice(0, 80) + "…",
      detail: results[0].snippet.slice(0, 80) + "…",
      context: `LIVE GOOGLE SEARCH RESULTS (as of ${nowStr()}):
${results.map((res, i) => `${i + 1}. [${res.title}](${res.link})
   ${res.snippet}`).join("\n\n")}`
    };
  } catch { return await fetchWiki(question); }
}

// ─── 3. Master data fetcher — routes by question type ────────────────────────
async function fetchLiveData(question, apiKeys) {
  const type = classifyQuestion(question);
  let result = null;
  switch (type) {
    case "crypto": result = await fetchCrypto(question); break;
    case "stocks": result = await fetchStocks(question); break;
    case "weather": result = await fetchWeather(question); break;
    case "news": result = await fetchNews(question); break;
    case "science": result = await fetchScience(question); break;
    case "search": result = await fetchSerper(question); break;
    default: result = await fetchWiki(question); break;
  }
  return result ? { ...result, type } : null;
}

// ─── JSON Parser ──────────────────────────────────────────────────────────────
function safeParseAgentJSON(raw) {
  const sanitize = (obj) => {
    if (!obj || typeof obj !== "object") return null;
    return {
      reasoning: typeof obj.reasoning === "string" ? obj.reasoning : (obj.reasoning ? JSON.stringify(obj.reasoning) : raw.slice(0, 400)),
      answer: typeof obj.answer === "string" ? obj.answer : (obj.answer ? JSON.stringify(obj.answer) : raw.slice(0, 400)),
      confidence: typeof obj.confidence === "number" ? obj.confidence : parseFloat(obj.confidence) || 0.6,
      recommendation: typeof obj.recommendation === "string" ? obj.recommendation : "CONTINUE",
      key_claims: Array.isArray(obj.key_claims) ? obj.key_claims.map(e => typeof e === "string" ? e : JSON.stringify(e)) : [],
      critiques_of_alpha: Array.isArray(obj.critiques_of_alpha) ? obj.critiques_of_alpha.map(e => typeof e === "string" ? e : JSON.stringify(e)) : [],
      agreements_with_alpha: Array.isArray(obj.agreements_with_alpha) ? obj.agreements_with_alpha.map(e => typeof e === "string" ? e : JSON.stringify(e)) : [],
      synthesis_notes: typeof obj.synthesis_notes === "string" ? obj.synthesis_notes : (obj.synthesis_notes ? JSON.stringify(obj.synthesis_notes) : undefined)
    };
  };

  try { const p = JSON.parse(raw); if (p) return sanitize(p); } catch { }
  const start = raw.indexOf("{");
  if (start !== -1) {
    let depth = 0, inStr = false, escape = false;
    for (let i = start; i < raw.length; i++) {
      const ch = raw[i];
      if (escape) { escape = false; continue; }
      if (ch === "\\" && inStr) { escape = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === "{") depth++;
      if (ch === "}") { depth--; if (depth === 0) { try { const p = JSON.parse(raw.slice(start, i + 1)); if (p) return sanitize(p); } catch { } break; } }
    }
  }
  const get = (k) => { const m = raw.match(new RegExp(`"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`)); return m?.[1] || ""; };
  const getN = (k, d) => { const m = raw.match(new RegExp(`"${k}"\\s*:\\s*([0-9.]+)`)); return m ? parseFloat(m[1]) : d; };
  const getA = (k) => { const m = raw.match(new RegExp(`"${k}"\\s*:\\s*\\[(.*?)\\]`, "s")); if (!m) return []; return [...m[1].matchAll(/"((?:[^"\\\\]|\\\\.)*)"/g)].map(x => x[1]); };
  return sanitize({ reasoning: get("reasoning"), answer: get("answer"), confidence: getN("confidence", 0.6), recommendation: get("recommendation"), key_claims: getA("key_claims"), critiques_of_alpha: getA("critiques_of_alpha"), agreements_with_alpha: getA("agreements_with_alpha"), synthesis_notes: get("synthesis_notes") });
}

// ─── Prompts (live-data-aware) ────────────────────────────────────────────────
function buildPrompt(agentId, q, results, liveData) {
  const alpha = results[0], victor = results[1];
  const dataBlock = liveData ? `\n\n--- LIVE REAL-TIME DATA (${liveData.source}) ---\n${liveData.context}\n---\nUse this live data to ground your answer with current facts.\n` : "";

  if (agentId === "ALPHA") return `You are Agent-Alpha — the Initial Responder in a three-agent debate system.

Your mission: Provide a thorough, meticulously detailed, and highly specific initial answer to the user's question. Leave no loopholes. Use deep domain expertise and unassailable logic. Think step by step. Be exhaustive and precise. Your answer will be ruthlessly critiqued by Agent-Victor, then synthesized by Agent-Tango.
${dataBlock}
QUESTION: ${q}

CRITICAL: Respond ONLY with a single valid JSON object. No markdown fences, no backticks outside the JSON string, and NO nested JSON objects whatsoever. The "answer" field MUST be a pure Markdown string containing your response text.
{
  "reasoning": "Your hyper-detailed step-by-step chain of thought — completely eliminating logical loopholes",
  "answer": "Your brilliantly clear, detailed, and completely factual markdown string response.",
  "confidence": <float between 0.0 and 1.0 reflecting your TRUE dynamic certainty based on available facts>,
  "key_claims": ["claim 1", "claim 2", "claim 3"],
  "recommendation": "ACCEPT"
}`;

  if (agentId === "VICTOR") return `You are Agent-Victor — the Adversarial Critic in a three-agent debate system.

Your mission: Rigorously critique Agent-Alpha's answer. Identify absolutely every weakness, gap, loophole, unsupported claim, and missed nuance. Provide a vastly stronger, corrected answer with hyper-specific details.
${dataBlock}
ORIGINAL QUESTION: ${q}

AGENT-ALPHA'S ANSWER:
${alpha?.answer}

AGENT-ALPHA'S REASONING:
${alpha?.reasoning}

CRITICAL: Respond ONLY with a single valid JSON object. No markdown fences, no backticks outside the JSON string, and NO nested JSON objects whatsoever. The "answer" field MUST be a pure Markdown string.
{
  "reasoning": "Your devastating critique of Alpha plus your rigorously sound improved reasoning chain",
  "answer": "Your greatly improved answer addressing Alpha's shortcomings with deep specifics",
  "confidence": <float between 0.0 and 1.0 reflecting your TRUE dynamic certainty>,
  "critiques_of_alpha": ["specific flaw 1", "specific flaw 2", "specific flaw 3"],
  "agreements_with_alpha": ["point Alpha got right 1"],
  "recommendation": "CONTINUE"
}`;

  return `You are Agent-Tango — the Synthesis Refiner in a three-agent debate system.

Your mission: Synthesize the full debate between Agent-Alpha and Agent-Victor into the most accurate, uncompromisingly detailed, loophole-free, and defensible final answer.
${dataBlock}
ORIGINAL QUESTION: ${q}

AGENT-ALPHA'S POSITION:
${alpha?.answer}

AGENT-VICTOR'S CRITIQUE AND COUNTER:
${victor?.answer}

CRITICAL: Respond ONLY with a single valid JSON object. No markdown fences, no backticks outside the JSON string, and NO nested JSON objects whatsoever. The "answer" field MUST be a pure Markdown string.
{
  "reasoning": "Your meticulous synthesis — exactly how you weighed both positions and resolved all contradictions",
  "answer": "The definitive, loophole-free final answer incorporating the best of both agents with immense detail",
  "confidence": <float between 0.0 and 1.0 reflecting your TRUE dynamic certainty based on the final synthesized facts>,
  "synthesis_notes": "What Alpha got right, what Victor corrected, what you dynamically added",
  "recommendation": "ACCEPT"
}`;
}

// ─── LLM Backend (Groq via /api/chat proxy) ─────────────────────────────────

// ── Local: calls Express proxy → Groq ────────────────────────────────────────
async function callAgent(prompt) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      max_tokens: 2000,
      temperature: 0.7,
      messages: [{ role: "user", content: prompt }]
    })
  });
  const rawText = await res.text();
  if (!res.ok) {
    try {
      const err = JSON.parse(rawText);
      if (res.status === 429) throw new Error("⏳ Groq rate limit hit. Wait a moment.");
      if (res.status === 401) throw new Error("🔑 Invalid Groq key — check GROQ_API_KEY in .env");
      throw new Error(err?.error?.message || `Server error ${res.status}`);
    } catch (e) {
      if (e.message.startsWith("⏳") || e.message.startsWith("🔑")) throw e;
      throw new Error(`Server error ${res.status}`);
    }
  }
  const data = JSON.parse(rawText);
  const text = data.choices?.[0]?.message?.content || "{}";
  const parsed = safeParseAgentJSON(text);
  if (!parsed) return { reasoning: text, answer: text.slice(0, 300), confidence: 0.4, recommendation: "CONTINUE", _raw: text, _backend: "groq" };
  return { ...parsed, _raw: text, _backend: "groq" };
}


// ─── Uncertainty ──────────────────────────────────────────────────────────────
function computeUncertainty(confs) {
  const avg = confs.reduce((a, b) => a + b, 0) / confs.length;
  const variance = confs.reduce((s, c) => s + (c - avg) ** 2, 0) / confs.length;
  return +(0.4 * Math.min(variance * 4, 1) + 0.6 * (1 - avg)).toFixed(4);
}
function computeDecision(u, confs) {
  if (u < 0.25 && Math.min(...confs) > 0.65) return "ACCEPT";
  if (u > 0.55 || Math.min(...confs) < 0.35) return "ABSTAIN";
  return "CONTINUE";
}

// ─── Markdown ─────────────────────────────────────────────────────────────────
function MD({ text, size = "0.82rem" }) {
  if (!text) return null;
  const html = text
    .replace(/\*\*(.+?)\*\*/g, "<strong style='color:#0f172a'>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code style="background:#f1f5f9;padding:2px 7px;border-radius:4px;font-size:0.8em;color:#a78bfa;font-family:monospace">$1</code>')
    .replace(/\n/g, "<br/>");
  return <span style={{ fontSize: size, lineHeight: 1.85 }} dangerouslySetInnerHTML={{ __html: html }} />;
}

// ─── Cursor ───────────────────────────────────────────────────────────────────
function CursorGlow() {
  const dotRef = useRef(null), auraRef = useRef(null), trailRef = useRef(null);
  const mouse = useRef({ x: -400, y: -400 }), smooth = useRef({ x: -400, y: -400 }), trail = useRef({ x: -400, y: -400 });
  const raf = useRef();
  const [clicking, setClicking] = useState(false);
  const [hovering, setHovering] = useState(false);
  useEffect(() => {
    const onMove = (e) => { mouse.current = { x: e.clientX, y: e.clientY }; const el = document.elementFromPoint(e.clientX, e.clientY); setHovering(!!(el && (el.tagName === "BUTTON" || el.closest("button") || el.tagName === "TEXTAREA" || el.closest("[data-h]")))); };
    const onDown = () => setClicking(true), onUp = () => setClicking(false);
    window.addEventListener("mousemove", onMove); window.addEventListener("mousedown", onDown); window.addEventListener("mouseup", onUp);
    const tick = () => { smooth.current.x += (mouse.current.x - smooth.current.x) * 0.1; smooth.current.y += (mouse.current.y - smooth.current.y) * 0.1; trail.current.x += (mouse.current.x - trail.current.x) * 0.045; trail.current.y += (mouse.current.y - trail.current.y) * 0.045; const t = (x, y) => `translate(${x}px,${y}px) translate(-50%,-50%)`; if (dotRef.current) dotRef.current.style.transform = t(mouse.current.x, mouse.current.y); if (auraRef.current) auraRef.current.style.transform = t(smooth.current.x, smooth.current.y); if (trailRef.current) trailRef.current.style.transform = t(trail.current.x, trail.current.y); raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mousedown", onDown); window.removeEventListener("mouseup", onUp); cancelAnimationFrame(raf.current); };
  }, []);
  return (<><div ref={trailRef} style={{ position: "fixed", top: 0, left: 0, pointerEvents: "none", zIndex: 9988, width: 500, height: 500, borderRadius: "50%", background: "radial-gradient(circle,rgba(99,102,241,0.07) 0%,transparent 65%)", willChange: "transform" }} /><div ref={auraRef} style={{ position: "fixed", top: 0, left: 0, pointerEvents: "none", zIndex: 9994, width: hovering ? 54 : 34, height: hovering ? 54 : 34, borderRadius: "50%", background: clicking ? "rgba(99,102,241,0.22)" : "rgba(99,102,241,0.09)", border: `1px solid rgba(99,102,241,${hovering ? 0.65 : 0.28})`, willChange: "transform", transition: "width 0.22s ease,height 0.22s ease,background 0.12s,border-color 0.22s", boxShadow: hovering ? "0 0 22px rgba(99,102,241,0.4)" : "none" }} /><div ref={dotRef} style={{ position: "fixed", top: 0, left: 0, pointerEvents: "none", zIndex: 9999, width: clicking ? 4 : 7, height: clicking ? 4 : 7, borderRadius: "50%", background: "#818cf8", willChange: "transform", boxShadow: "0 0 10px #6366f1,0 0 24px #6366f188", transition: "width 0.1s,height 0.1s", mixBlendMode: "screen" }} /></>);
}

// ─── Badge ────────────────────────────────────────────────────────────────────
function Badge({ d, size = "md" }) {
  const C = { ACCEPT: { bg: "#040f08", bd: "#00e87a", tx: "#00e87a", lbl: "✓ ACCEPT" }, ABSTAIN: { bg: "#0f0804", bd: "#ff9500", tx: "#ff9500", lbl: "⊘ ABSTAIN" }, CONTINUE: { bg: "#04080f", bd: "#38bdf8", tx: "#38bdf8", lbl: "↻ CONTINUE" } }[d] || { bg: "#111", bd: "#64748b", tx: "#94a3b8", lbl: d || "—" };
  return <span style={{ background: C.bg, border: `1px solid ${C.bd}`, color: C.tx, padding: size === "sm" ? "2px 8px" : "4px 12px", borderRadius: 5, fontSize: size === "sm" ? "0.58rem" : "0.68rem", fontWeight: 700, letterSpacing: "0.07em", fontFamily: "monospace", boxShadow: `0 0 10px ${C.bd}33`, whiteSpace: "nowrap" }}>{C.lbl}</span>;
}

// ─── Bar ──────────────────────────────────────────────────────────────────────
function Bar({ v, color, delay = 0 }) {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(v * 100), delay + 150); return () => clearTimeout(t); }, [v, delay]);
  return <div style={{ background: "#e2e8f0", borderRadius: 3, height: 4, overflow: "hidden" }}><div style={{ width: `${w}%`, height: "100%", background: color, borderRadius: 3, transition: "width 1s cubic-bezier(0.4,0,0.2,1)", boxShadow: `0 0 8px ${color}88` }} /></div>;
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────
function Sidebar({ open, width, side, children }) {
  return <div style={{ width: open ? width : 0, minWidth: 0, flexShrink: 0, overflow: "hidden", transition: "width 0.5s cubic-bezier(0.4,0,0.2,1)", background: "#f1f5f9", ...(side === "left" ? { borderRight: "1px solid #e2e8f0" } : { borderLeft: "1px solid #e2e8f0" }) }}><div style={{ width, height: "100%", overflowY: "auto", overflowX: "hidden", opacity: open ? 1 : 0, transform: open ? "none" : side === "left" ? "translateX(-20px)" : "translateX(20px)", transition: `opacity 0.3s ease ${open ? "0.18s" : "0s"},transform 0.4s cubic-bezier(0.4,0,0.2,1) ${open ? "0.12s" : "0s"}` }}>{children}</div></div>;
}

function TBtn({ active, onClick, label, title }) {
  return <button data-h onClick={onClick} title={title} style={{ background: active ? "#e0e7ff" : "#f8fafc", border: `1px solid ${active ? "#6366f144" : "#cbd5e1"}`, color: active ? "#818cf8" : "#64748b", borderRadius: 8, width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, transition: "all 0.25s cubic-bezier(0.4,0,0.2,1)", boxShadow: active ? "0 0 14px #6366f133" : "none" }}>{label}</button>;
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ msg, ok, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 3200); return () => clearTimeout(t); }, []);
  const col = ok ? "#00e87a" : "#ff4466";
  return <div style={{ position: "fixed", bottom: 28, right: 28, zIndex: 9997, background: ok ? "#dcfce7" : "#fee2e2", border: `1px solid ${col}`, color: col, padding: "11px 20px", borderRadius: 10, fontSize: "0.73rem", fontFamily: "monospace", boxShadow: `0 8px 40px ${col}22`, animation: "toastIn 0.4s cubic-bezier(0.34,1.56,0.64,1)", maxWidth: 380 }}>{msg}</div>;
}

// ─── Confirm Modal ────────────────────────────────────────────────────────────
function ConfirmModal({ message, onConfirm, onCancel }) {
  return <div style={{ position: "fixed", inset: 0, background: "rgba(255,255,255,0.7)", zIndex: 9000, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeUp 0.2s ease" }}><div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 14, padding: "24px 28px", maxWidth: 360, width: "90%", boxShadow: "0 24px 80px rgba(0,0,0,0.1)" }}><div style={{ fontSize: "0.75rem", color: "#334155", lineHeight: 1.7, marginBottom: 20, fontFamily: "monospace" }}>{message}</div><div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}><button data-h onClick={onCancel} style={{ background: "none", border: "1px solid #cbd5e1", color: "#334155", borderRadius: 7, padding: "7px 16px", fontSize: "0.65rem", fontFamily: "monospace", transition: "all 0.2s" }} onMouseEnter={e => e.currentTarget.style.borderColor = "#334155"} onMouseLeave={e => e.currentTarget.style.borderColor = "#cbd5e1"}>CANCEL</button><button data-h onClick={onConfirm} style={{ background: "#2a0808", border: "1px solid #ff446655", color: "#ff4466", borderRadius: 7, padding: "7px 16px", fontSize: "0.65rem", fontFamily: "monospace", fontWeight: 700, transition: "all 0.2s" }} onMouseEnter={e => e.currentTarget.style.background = "#3a0a0a"} onMouseLeave={e => e.currentTarget.style.background = "#2a0808"}>DELETE</button></div></div></div>;
}

// ─── History Item ─────────────────────────────────────────────────────────────
function HistItem({ item, active, onClick, onDelete }) {
  const [hov, setHov] = useState(false);
  return <div onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{ position: "relative", padding: "10px 11px", borderRadius: 9, marginBottom: 5, background: active ? "#e0f2fe" : hov ? "#f8fafc" : "transparent", border: active ? "1px solid #38bdf828" : "1px solid transparent", transition: "all 0.22s cubic-bezier(0.4,0,0.2,1)" }}><div data-h onClick={onClick} style={{ cursor: "pointer" }}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, alignItems: "center", gap: 4 }}><span style={{ fontSize: "0.55rem", color: "#94a3b8", fontFamily: "monospace" }}>{item.date} {item.timestamp}</span><div style={{ display: "flex", gap: 4, alignItems: "center" }}>{item.liveType && <span style={{ fontSize: "0.48rem", background: "#e2e8f0", border: "1px solid #cbd5e1", color: "#475569", padding: "1px 5px", borderRadius: 3, fontFamily: "monospace", letterSpacing: "0.08em" }}>{item.liveType.toUpperCase()}</span>}<Badge d={item.decision} size="sm" /></div></div><p style={{ margin: 0, fontSize: "0.7rem", color: active ? "#334155" : "#475569", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", paddingRight: 20 }}>{item.question}</p></div>{hov && <button data-h onClick={e => { e.stopPropagation(); onDelete(); }} style={{ position: "absolute", top: 8, right: 8, background: "#1a0808", border: "1px solid #ff446633", color: "#ff4466", borderRadius: 5, width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, transition: "all 0.2s" }} onMouseEnter={e => e.currentTarget.style.background = "#2a0a0a"} onMouseLeave={e => e.currentTarget.style.background = "#1a0808"}>✕</button>}</div>;
}

// ─── Live Data Badge (shown in input area) ────────────────────────────────────
function LiveDataBadge({ data, loading }) {
  if (loading) return <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, animation: "fadeUp 0.3s ease" }}><div style={{ width: 10, height: 10, border: "2px solid #6366f133", borderTopColor: "#6366f1", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /><span style={{ fontSize: "0.58rem", color: "#475569", fontFamily: "monospace" }}>Fetching live data…</span></div>;
  if (!data) return null;
  return <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", background: "#f8fafc", border: `1px solid ${data.color}33`, borderRadius: 10, animation: "fadeUp 0.3s ease", maxWidth: "100%", overflow: "hidden" }}><span style={{ fontSize: "0.85rem", flexShrink: 0 }}>{data.icon}</span><div style={{ flex: 1, minWidth: 0 }}><div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2, flexWrap: "wrap" }}><span style={{ fontSize: "0.52rem", color: data.color, fontFamily: "monospace", fontWeight: 700, letterSpacing: "0.12em" }}>{data.source.toUpperCase()}</span><span style={{ fontSize: "0.52rem", color: data.color, fontFamily: "monospace", background: `${data.color}18`, padding: "1px 6px", borderRadius: 3 }}>{data.type?.toUpperCase()}</span></div><div style={{ fontSize: "0.65rem", color: "#475569", fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.summary}</div><div style={{ fontSize: "0.58rem", color: "#334155", fontFamily: "monospace", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.detail}</div></div><div style={{ width: 6, height: 6, borderRadius: "50%", background: data.color, boxShadow: `0 0 8px ${data.color}`, animation: "glow 1.5s ease infinite", flexShrink: 0 }} /></div>;
}

// ─── API Keys Panel ───────────────────────────────────────────────────────────
function ApiKeysPanel({ keys, onChange, onClose }) {
  const paidFields = [
    { id: "finnhub", label: "Finnhub", desc: "Stocks & forex live data", placeholder: "Enter Finnhub key", link: "https://finnhub.io", color: "#10b981", icon: "📈", badge: "STOCKS" },
    { id: "gnews", label: "GNews", desc: "News headlines live data", placeholder: "Enter GNews key", link: "https://gnews.io", color: "#e879f9", icon: "📰", badge: "NEWS" },
    { id: "serper", label: "Serper", desc: "Google Web Search capabilities", placeholder: "Enter Serper key", link: "https://serper.dev", color: "#3b82f6", icon: "🌐", badge: "SEARCH" },
  ];
  return <div style={{ position: "fixed", inset: 0, background: "rgba(255,255,255,0.8)", zIndex: 8000, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeUp 0.2s ease" }}><div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 16, padding: "24px 28px", maxWidth: 500, width: "90%", boxShadow: "0 24px 80px rgba(0,0,0,0.1)", maxHeight: "90vh", overflowY: "auto" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
      <div><div style={{ fontSize: "0.88rem", fontFamily: "'Syne',sans-serif", fontWeight: 800, color: "#0f172a" }}>API Keys & Routing</div><div style={{ fontSize: "0.58rem", color: "#475569", fontFamily: "monospace", marginTop: 3 }}>Keys live in memory only — never stored or sent anywhere except the respective APIs</div></div>
      <button data-h onClick={onClose} style={{ background: "none", border: "1px solid #cbd5e1", color: "#334155", borderRadius: 7, width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0 }}>✕</button>
    </div>

    {/* How it works */}
    <div style={{ background: "#f1f5f9", border: "1px solid #38bdf822", borderRadius: 10, padding: "12px 14px", marginBottom: 18 }}>
      <div style={{ fontSize: "0.52rem", color: "#38bdf888", letterSpacing: "0.12em", fontFamily: "monospace", marginBottom: 8 }}>HOW IT WORKS</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.75rem" }}>⚡</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.6rem", color: "#f97316", fontFamily: "monospace", fontWeight: 700 }}>Groq</span><span style={{ fontSize: "0.58rem", color: "#475569", fontFamily: "monospace" }}> → philosophy, ethics, history, science, general questions</span></div><span style={{ fontSize: "0.5rem", color: "#f97316", fontFamily: "monospace", background: "#f9731618", padding: "2px 6px", borderRadius: 3 }}>~300 tok/s</span></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.75rem" }}>⚡</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.6rem", color: "#f97316", fontFamily: "monospace", fontWeight: 700 }}>Groq</span><span style={{ fontSize: "0.58rem", color: "#475569", fontFamily: "monospace" }}> → ALL questions. Live data from APIs is injected as context into prompts.</span></div><span style={{ fontSize: "0.5rem", color: "#f97316", fontFamily: "monospace", background: "#f9731618", padding: "2px 6px", borderRadius: 3 }}>always</span></div>
      </div>
    </div>

    {/* Zero-key APIs */}
    <div style={{ background: "#f1f5f9", border: "1px solid #10b98122", borderRadius: 10, padding: "10px 14px", marginBottom: 16 }}>
      <div style={{ fontSize: "0.52rem", color: "#10b98188", letterSpacing: "0.12em", fontFamily: "monospace", marginBottom: 6 }}>ZERO-KEY APIS (always active)</div>
      {[{ icon: "₿", label: "Binance", desc: "Live crypto prices" }, { icon: "🌤", label: "Open-Meteo", desc: "Live weather" }, { icon: "📖", label: "Wikipedia", desc: "Trending & search" }, { icon: "🔭", label: "NASA", desc: "APOD & near-earth objects" }].map(a => <div key={a.label} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}><span style={{ fontSize: "0.75rem" }}>{a.icon}</span><span style={{ fontSize: "0.62rem", color: "#475569", fontFamily: "monospace" }}>{a.label}</span><span style={{ fontSize: "0.55rem", color: "#64748b", fontFamily: "monospace" }}>— {a.desc}</span><span style={{ marginLeft: "auto", fontSize: "0.5rem", color: "#10b981", fontFamily: "monospace" }}>✓ active</span></div>)}
    </div>

    {/* Key input fields */}
    {paidFields.map(f => <div key={f.id} style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span>{f.icon}</span>
          <span style={{ fontSize: "0.65rem", color: f.color, fontFamily: "monospace", fontWeight: 700 }}>{f.label}</span>
          <span style={{ fontSize: "0.5rem", background: `${f.color}18`, border: `1px solid ${f.color}33`, color: f.color, padding: "1px 6px", borderRadius: 3, fontFamily: "monospace" }}>{f.badge}</span>
          <span style={{ fontSize: "0.55rem", color: "#64748b", fontFamily: "monospace" }}>— {f.desc}</span>
        </div>
        <a href={f.link} target="_blank" rel="noreferrer" style={{ fontSize: "0.5rem", color: "#334155", fontFamily: "monospace", textDecoration: "none" }}>free key ↗</a>
      </div>
      <div style={{ position: "relative" }}>
        <input type="password" value={keys[f.id] || ""} onChange={e => onChange(f.id, e.target.value)} placeholder={f.placeholder}
          style={{ width: "100%", background: "#f8fafc", border: `1px solid ${keys[f.id] ? f.color + "44" : "#cbd5e1"}`, borderRadius: 8, padding: "8px 36px 8px 12px", fontSize: "0.65rem", color: "#334155", fontFamily: "monospace", outline: "none", transition: "border 0.2s" }}
          onFocus={e => e.currentTarget.style.borderColor = f.color + "66"} onBlur={e => e.currentTarget.style.borderColor = keys[f.id] ? f.color + "44" : "#cbd5e1"} />
        {keys[f.id] && <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", fontSize: "0.55rem", color: f.color }}>✓</span>}
      </div>
    </div>)}

    <button data-h onClick={onClose} style={{ width: "100%", background: "linear-gradient(135deg,#5254cc,#6366f1)", color: "#ffffff", border: "none", borderRadius: 10, padding: "10px", fontSize: "0.72rem", fontWeight: 700, fontFamily: "monospace", marginTop: 4 }}>Save & Close</button>
  </div></div>;
}

// ─── Voice Input ──────────────────────────────────────────────────────────────
function useVoiceInput(onResult) {
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState(null);
  const recRef = useRef(null);
  const supported = typeof window !== "undefined" && (typeof window.SpeechRecognition !== "undefined" || typeof window.webkitSpeechRecognition !== "undefined");
  const start = useCallback(() => {
    if (!supported) { setVoiceError("Speech recognition not supported. Use Chrome or Edge."); return; }
    setVoiceError(null);
    try { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; const rec = new SR(); recRef.current = rec; rec.lang = "en-US"; rec.continuous = false; rec.interimResults = false; rec.maxAlternatives = 1; rec.onstart = () => setListening(true); rec.onresult = (e) => { const t = e.results?.[0]?.[0]?.transcript || ""; if (t.trim()) onResult(t.trim()); setListening(false); }; rec.onerror = (e) => { setListening(false); if (e.error === "not-allowed" || e.error === "permission-denied") setVoiceError("Microphone access denied. Allow mic in browser settings."); else if (e.error === "no-speech") setVoiceError("No speech detected. Try again."); else if (e.error !== "aborted") setVoiceError(`Voice error: ${e.error}`); }; rec.onend = () => setListening(false); rec.start(); } catch (err) { setListening(false); setVoiceError("Could not start voice: " + err.message); }
  }, [supported, onResult]);
  const stop = useCallback(() => { try { recRef.current?.stop(); } catch { } setListening(false); }, []);
  return { listening, supported, voiceError, start, stop };
}

// ─── Debate Card ──────────────────────────────────────────────────────────────
function DebateCard({ step, idx }) {
  const [tab, setTab] = useState("answer");
  const ag = AGENTS[step.agent];
  const c = ag.color;
  const prevAg = ["ALPHA", "VICTOR", "TANGO"][idx - 1];
  const tabs = [{ key: "answer", label: "ANSWER" }, { key: "reasoning", label: "REASONING" }, { key: "prompt", label: "PROMPT SENT" }, ...(step.key_claims?.length ? [{ key: "claims", label: "KEY CLAIMS" }] : []), ...(step.critiques_of_alpha?.length ? [{ key: "critique", label: "CRITIQUE" }] : []), ...(step.synthesis_notes ? [{ key: "synthesis", label: "SYNTHESIS" }] : [])];
  return <div style={{ animation: "debateIn 0.5s cubic-bezier(0.34,1.2,0.64,1) both", marginBottom: 0 }}>{idx > 0 && <div style={{ display: "flex", justifyContent: "center" }}><div style={{ width: 2, height: 28, background: `linear-gradient(to bottom,${AGENTS[prevAg]?.color}55,${c}55)` }} /></div>}
    <div style={{ background: "#ffffff", border: `1px solid ${c}33`, borderRadius: 16, overflow: "hidden", boxShadow: `0 4px 40px ${c}0d` }}>
      <div style={{ background: `linear-gradient(135deg,${c}14,${c}06)`, borderBottom: `1px solid ${c}22`, padding: "16px 20px", display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ width: 46, height: 46, borderRadius: 13, background: `${c}18`, border: `2px solid ${c}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.2rem", color: c, fontWeight: 900, fontFamily: "monospace", boxShadow: `0 0 20px ${c}55`, flexShrink: 0 }}>{ag.avatar}</div>
        <div style={{ flex: 1 }}><div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}><span style={{ fontFamily: "'Syne',sans-serif", fontSize: "0.95rem", fontWeight: 900, color: c, letterSpacing: "0.06em" }}>{ag.callsign}</span><Badge d={step.recommendation} size="sm" /><span style={{ fontSize: "0.55rem", color: "#64748b", fontFamily: "monospace", background: "#e2e8f0", padding: "2px 7px", borderRadius: 4 }}>{ag.role}</span></div><div style={{ fontSize: "0.6rem", color: "#475569", fontFamily: "monospace" }}>{ag.description}</div></div>
        <div style={{ textAlign: "right", flexShrink: 0 }}><div style={{ fontSize: "0.5rem", color: "#64748b", marginBottom: 3, fontFamily: "monospace" }}>CONFIDENCE</div><div style={{ fontSize: "1.2rem", fontWeight: 800, color: c, fontFamily: "monospace" }}>{((step.confidence || 0) * 100).toFixed(0)}<span style={{ fontSize: "0.6rem" }}>%</span></div></div>
      </div>
      <div style={{ display: "flex", borderBottom: "1px solid #e2e8f0", paddingLeft: 8, gap: 2, overflowX: "auto" }}>{tabs.map(t => <button data-h key={t.key} onClick={() => setTab(t.key)} style={{ background: "none", border: "none", borderBottom: `2px solid ${tab === t.key ? c : "transparent"}`, color: tab === t.key ? c : "#64748b", padding: "10px 14px", fontSize: "0.57rem", fontFamily: "monospace", fontWeight: 700, letterSpacing: "0.1em", transition: "all 0.18s", whiteSpace: "nowrap" }} onMouseEnter={e => { if (tab !== t.key) e.currentTarget.style.color = "#94a3b8"; }} onMouseLeave={e => { if (tab !== t.key) e.currentTarget.style.color = "#64748b"; }}>{t.label}</button>)}</div>
      <div style={{ padding: "18px 20px" }}>
        {tab === "answer" && <div><p style={{ color: "#0f172a", lineHeight: 1.9, margin: 0 }}><MD text={step.answer} size="0.88rem" /></p><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 18, paddingTop: 16, borderTop: "1px solid #e2e8f0" }}>{[["CONFIDENCE", step.confidence || 0, c, 0], ["UNCERTAINTY", step.uncertainty || 0, "#ff4466", 200]].map(([lbl, val, col, dly]) => <div key={lbl}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}><span style={{ fontSize: "0.52rem", color: "#64748b", fontFamily: "monospace" }}>{lbl}</span><span style={{ fontSize: "0.58rem", color: col, fontFamily: "monospace", fontWeight: 700 }}>{(val * 100).toFixed(1)}%</span></div><Bar v={val} color={col} delay={dly} /></div>)}</div></div>}
        {tab === "reasoning" && <div style={{ background: "#f1f5f9", border: `1px solid ${c}18`, borderRadius: 10, padding: 16 }}><div style={{ fontSize: "0.52rem", color: c, letterSpacing: "0.15em", marginBottom: 12, fontFamily: "monospace", opacity: 0.7 }}>CHAIN OF THOUGHT — {ag.callsign}</div><p style={{ color: "#475569", lineHeight: 1.9, margin: 0 }}><MD text={step.reasoning} size="0.78rem" /></p></div>}
        {tab === "prompt" && <div><div style={{ fontSize: "0.52rem", color: "#475569", letterSpacing: "0.15em", marginBottom: 12, fontFamily: "monospace" }}>EXACT PROMPT DELIVERED TO {ag.callsign.toUpperCase()}</div><pre style={{ background: "#f1f5f9", border: `1px solid ${c}18`, borderRadius: 10, padding: 16, fontSize: "0.65rem", color: "#334155", lineHeight: 1.8, whiteSpace: "pre-wrap", fontFamily: "monospace", margin: 0, wordBreak: "break-word", maxHeight: 360, overflowY: "auto" }}>{step.prompt}</pre></div>}
        {tab === "claims" && step.key_claims?.length > 0 && <div><div style={{ fontSize: "0.52rem", color: c, letterSpacing: "0.15em", marginBottom: 12, fontFamily: "monospace", opacity: 0.7 }}>KEY CLAIMS — {ag.callsign}</div>{step.key_claims.map((cl, i) => <div key={i} style={{ display: "flex", gap: 10, marginBottom: 9, padding: "10px 14px", background: "#f1f5f9", border: `1px solid ${c}18`, borderRadius: 8 }}><span style={{ color: c, fontFamily: "monospace", fontSize: "0.68rem", fontWeight: 700, flexShrink: 0 }}>{String(i + 1).padStart(2, "0")}</span><span style={{ fontSize: "0.77rem", color: "#334155", lineHeight: 1.6 }}>{cl}</span></div>)}</div>}
        {tab === "critique" && step.critiques_of_alpha?.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}><div><div style={{ fontSize: "0.52rem", color: "#ff4466", letterSpacing: "0.12em", marginBottom: 10, fontFamily: "monospace" }}>FLAWS IN Agent-Alpha</div>{step.critiques_of_alpha.map((cr, i) => <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8, padding: "8px 12px", background: "#0f060a", border: "1px solid #ff446622", borderRadius: 8 }}><span style={{ color: "#ff4466", fontSize: "0.65rem", fontWeight: 700, flexShrink: 0 }}>✗</span><span style={{ fontSize: "0.73rem", color: "#cc8888", lineHeight: 1.6 }}>{cr}</span></div>)}</div><div><div style={{ fontSize: "0.52rem", color: "#00e87a", letterSpacing: "0.12em", marginBottom: 10, fontFamily: "monospace" }}>AGREEMENTS WITH Agent-Alpha</div>{(step.agreements_with_alpha || []).map((a, i) => <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8, padding: "8px 12px", background: "#060f0a", border: "1px solid #00e87a22", borderRadius: 8 }}><span style={{ color: "#00e87a", fontSize: "0.65rem", fontWeight: 700, flexShrink: 0 }}>✓</span><span style={{ fontSize: "0.73rem", color: "#88cc99", lineHeight: 1.6 }}>{a}</span></div>)}</div></div>}
        {tab === "synthesis" && step.synthesis_notes && <div style={{ background: "#f1f5f9", border: `1px solid ${c}22`, borderRadius: 10, padding: 16 }}><div style={{ fontSize: "0.52rem", color: c, letterSpacing: "0.15em", marginBottom: 12, fontFamily: "monospace", opacity: 0.7 }}>SYNTHESIS RATIONALE — {ag.callsign}</div><p style={{ color: "#475569", lineHeight: 1.9, fontSize: "0.78rem", margin: 0 }}>{step.synthesis_notes}</p></div>}
      </div>
    </div>
  </div>;
}

// ─── Mini Agent Card ──────────────────────────────────────────────────────────
function MiniAgentCard({ step, loading }) {
  const ag = AGENTS[step?.agent]; if (!ag) return null; const c = ag.color;
  if (loading) return <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, padding: 12, marginBottom: 8 }}><div style={{ display: "flex", gap: 9, alignItems: "center" }}><div style={{ width: 28, height: 28, borderRadius: "50%", border: `2px solid ${c}`, background: `${c}15`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: c, fontWeight: 800, fontFamily: "monospace" }}>{ag.avatar}</div><div style={{ flex: 1 }}><div style={{ height: 8, width: "50%", background: "#cbd5e1", borderRadius: 3, marginBottom: 6, animation: "skp 1.4s ease infinite" }} /><div style={{ height: 6, width: "72%", background: "#cbd5e1", borderRadius: 3, animation: "skp 1.4s ease infinite 0.2s" }} /></div><div style={{ width: 12, height: 12, border: `2px solid ${c}33`, borderTopColor: c, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /></div></div>;
  return <div style={{ background: "#f8fafc", border: `1px solid ${c}33`, borderRadius: 10, padding: 12, marginBottom: 8, boxShadow: `0 0 16px ${c}0a` }}><div style={{ display: "flex", gap: 9, alignItems: "center", marginBottom: 9 }}><div style={{ width: 28, height: 28, borderRadius: "50%", border: `2px solid ${c}`, background: `${c}18`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: c, fontWeight: 800, fontFamily: "monospace", boxShadow: `0 0 10px ${c}55` }}>{ag.avatar}</div><div style={{ flex: 1 }}><div style={{ fontSize: "0.6rem", color: c, fontWeight: 700, letterSpacing: "0.08em", fontFamily: "monospace" }}>{ag.callsign}</div><div style={{ fontSize: "0.55rem", color: "#475569", fontFamily: "monospace" }}>{ag.role}</div></div><Badge d={step.recommendation} size="sm" /></div><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>{[["CONF", step.confidence || 0, c, 0], ["UNCERT", step.uncertainty || 0, "#ff4466", 150]].map(([l, v, col, d]) => <div key={l}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}><span style={{ fontSize: "0.5rem", color: "#64748b", fontFamily: "monospace" }}>{l}</span><span style={{ fontSize: "0.55rem", color: col, fontFamily: "monospace" }}>{(v * 100).toFixed(0)}%</span></div><Bar v={v} color={col} delay={d} /></div>)}</div></div>;
}

// ─── Export ───────────────────────────────────────────────────────────────────
function exportDebate(item) {
  const sep = "=".repeat(60);
  const lines = [`DEBATE TRANSCRIPT — ${item.date} ${item.timestamp}`, sep, `QUESTION: ${item.question}`, `DATA SOURCE: ${item.liveType || "none"}`, "",
  ...(item.trace || []).flatMap(step => { const ag = AGENTS[step.agent]; return [`--- ${ag.callsign} (${ag.role}) ---`, `Confidence: ${((step.confidence || 0) * 100).toFixed(0)}%`, `Recommendation: ${step.recommendation}`, "", "ANSWER:", step.answer || "", "", "REASONING:", step.reasoning || "", ""]; }),
    sep, `FINAL DECISION: ${item.decision}`, `UNCERTAINTY: ${((item.uncertainty || 0) * 100).toFixed(1)}%`, "", "FINAL ANSWER:", item.answer || ""];
  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `debate-${item.id}.txt`; a.style.display = "none";
  document.body.appendChild(a); a.click(); setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
}

// ═══════════════════════════════════════════════════════════════════════════════
// APP
// ═══════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [q, setQ] = useState("");
  const [history, setHistory] = useState([]);
  const [active, setActive] = useState(null);
  const [running, setRunning] = useState(false);
  const [runningAgent, setRunningAgent] = useState(null);
  const [trace, setTrace] = useState([]);
  const [answer, setAnswer] = useState(null);
  const [decision, setDecision] = useState(null);
  const [unc, setUnc] = useState(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [toast, setToast] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [searchQ, setSearchQ] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  // Live data state
  const [liveData, setLiveData] = useState(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [showApiKeys, setShowApiKeys] = useState(false);
  // API keys are in .env — loaded server-side, no client state needed

  const mainRef = useRef();
  const bottomRef = useRef();
  const showToast = (msg, ok = true) => setToast({ msg, ok });

  // Auto-scroll
  useEffect(() => { if (autoScroll && running && bottomRef.current) bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" }); }, [trace, running, autoScroll]);

  // Voice
  const { listening, supported: voiceSupported, voiceError, start: startVoice, stop: stopVoice } = useVoiceInput(useCallback((text) => { setQ(prev => prev ? prev + " " + text : text); showToast(`🎙 "${text.slice(0, 40)}${text.length > 40 ? "…" : ""}"`); }, []));
  useEffect(() => { if (voiceError) showToast(voiceError, false); }, [voiceError]);

  // Fetch live data whenever question changes (debounced)
  useEffect(() => {
    if (!liveEnabled || !q.trim() || q.trim().length < 8) return;
    const timer = setTimeout(async () => {
      setLiveLoading(true); setLiveData(null);
      const d = await fetchLiveData(q, {});
      setLiveData(d); setLiveLoading(false);
    }, 800);
    return () => { clearTimeout(timer); };
  }, [q, liveEnabled]);

  const runDebate = useCallback(async (overrideQ) => {
    const question = overrideQ || q;
    if (!question.trim() || running) return;
    setRunning(true); setTrace([]); setAnswer(null); setDecision(null); setUnc(null); setActive(null); setRightOpen(true);
    const results = [];
    // Fetch fresh live data at debate start
    let freshData = liveData;
    if (liveEnabled && (!freshData || freshData._q !== question)) {
      try { freshData = await fetchLiveData(question, {}); if (freshData) freshData._q = question; } catch { }
    }
    const questionType = classifyQuestion(question);
    try {
      for (const agentId of ["ALPHA", "VICTOR", "TANGO"]) {
        setRunningAgent(agentId);
        const prompt = buildPrompt(agentId, question, results, liveEnabled ? freshData : null);
        const r = await callAgent(prompt);
        results.push({ agent: agentId, ...r, prompt, uncertainty: 1 - (r.confidence || 0.5) });
        setTrace([...results]);
      }
      setRunningAgent(null);
      const confs = results.map(r => r.confidence || 0.5);
      const u = computeUncertainty(confs);
      const d = computeDecision(u, confs);
      setUnc(u); setDecision(d); setAnswer(results[2].answer);
      const item = { id: uid(), question, decision: d, uncertainty: u, timestamp: nowStr(), date: datStr(), trace: results, answer: results[2].answer, liveType: freshData?.type };
      setHistory(prev => [item, ...prev]); setActive(item);
      showToast("Debate complete ✓");
      setTimeout(() => mainRef.current?.scrollTo({ top: 0, behavior: "smooth" }), 200);
    } catch (e) { showToast(e.message, false); setRunningAgent(null); }
    setRunning(false);
  }, [q, running, liveData, liveEnabled]);

  const loadItem = (item) => { setActive(item); setAnswer(item.answer); setDecision(item.decision); setUnc(item.uncertainty); setTrace(item.trace || []); setQ(item.question); setRightOpen(true); setTimeout(() => mainRef.current?.scrollTo({ top: 0, behavior: "smooth" }), 100); };
  const deleteItem = (id) => { setHistory(prev => prev.filter(i => i.id !== id)); if (active?.id === id) { setActive(null); setAnswer(null); setDecision(null); setUnc(null); setTrace([]); } setConfirmDel(null); showToast("Debate deleted"); };
  const copyAnswer = () => { if (answer) { navigator.clipboard.writeText(answer); showToast("Copied ✓"); } };
  const clearAll = () => { setHistory([]); setActive(null); setAnswer(null); setDecision(null); setUnc(null); setTrace([]); setConfirmDel(null); showToast("All history cleared"); };

  const filteredHistory = history.filter(i => i.question.toLowerCase().includes(searchQ.toLowerCase()));
  const wordCount = q.trim() ? q.trim().split(/\s+/).length : 0;
  const detectedType = q.trim().length > 6 ? classifyQuestion(q) : null;

  const SUGG = ["Is Bitcoin a good store of value right now?", "What's causing the current weather extremes?", "Should AI systems have legal personhood?", "What are the ethics of genetic engineering?", "Is the current stock market overvalued?"];

  const TYPE_COLORS = { crypto: "#f59e0b", stocks: "#10b981", weather: "#38bdf8", news: "#e879f9", science: "#6366f1", wiki: "#a78bfa" };
  const TYPE_ICONS = { crypto: "₿", stocks: "📈", weather: "🌤", news: "📰", science: "🔭", wiki: "📖" };

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", color: "#1e293b", display: "flex", flexDirection: "column", fontFamily: "'IBM Plex Mono',monospace" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,500;0,700&family=Syne:wght@700;800;900&display=swap');
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
        html,body{cursor:none!important;}
        button,textarea,input,a,[data-h]{cursor:none!important;}
        ::-webkit-scrollbar{width:3px;}::-webkit-scrollbar-track{background:transparent;}::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:9px;}
        @keyframes skp{0%,100%{opacity:.2}50%{opacity:.65}}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes toastIn{from{opacity:0;transform:translateY(14px)scale(.95)}to{opacity:1;transform:none}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
        @keyframes debateIn{from{opacity:0;transform:scale(.97)translateY(12px)}to{opacity:1;transform:none}}
        @keyframes glow{0%,100%{box-shadow:0 0 8px #6366f155}50%{box-shadow:0 0 22px #6366f1aa}}
        @keyframes voicePulse{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}
        @keyframes livePulse{0%,100%{opacity:.6}50%{opacity:1}}
        input[type=text]::placeholder,textarea::placeholder{color:#94a3b8;}
        input[type=password]{cursor:none!important;}
      `}</style>
      <CursorGlow />

      {/* Header */}
      <div style={{ padding: "11px 18px", borderBottom: "1px solid #e2e8f0", display: "flex", alignItems: "center", gap: 12, background: "#f8fafc", position: "sticky", top: 0, zIndex: 200 }}>
        <TBtn active={leftOpen} onClick={() => setLeftOpen(v => !v)} label={leftOpen ? "◂" : "▸"} title="Toggle history" />
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", gap: 3 }}>{["Α", "V", "T"].map((l, i) => { const c = [AGENTS.ALPHA.color, AGENTS.VICTOR.color, AGENTS.TANGO.color][i]; return <div key={l} style={{ width: 22, height: 22, borderRadius: 6, background: `${c}18`, border: `1px solid ${c}55`, color: c, fontSize: "0.7rem", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "monospace", boxShadow: `0 0 8px ${c}44` }}>{l}</div>; })}
          </div>
          <span style={{ fontFamily: "'Syne',sans-serif", fontSize: "0.98rem", fontWeight: 900, color: "#0f172a", letterSpacing: "0.04em" }}>DEBATE CASCADE</span>
          <span style={{ fontSize: "0.49rem", color: "#64748b", letterSpacing: "0.2em", fontFamily: "monospace" }}>Agent-Alpha · Agent-Victor · Agent-Tango</span>
        </div>
        <div style={{ flex: 1 }} />
        {/* Live data toggle */}
        <button data-h onClick={() => setLiveEnabled(v => !v)} title="Toggle live data"
          style={{ background: liveEnabled ? "#e2e8f0" : "#f8fafc", border: `1px solid ${liveEnabled ? "#6366f144" : "#cbd5e1"}`, color: liveEnabled ? "#818cf8" : "#64748b", borderRadius: 8, padding: "0 10px", height: 34, fontSize: "0.55rem", fontFamily: "monospace", fontWeight: 700, letterSpacing: "0.08em", transition: "all 0.2s", display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ width: 6, height: 6, borderRadius: "50%", background: liveEnabled ? "#6366f1" : "#64748b", boxShadow: liveEnabled ? "0 0 8px #6366f1" : "none", animation: liveEnabled ? "livePulse 1.5s ease infinite" : "none" }} />
          LIVE DATA
        </button>
        {/* API Keys button */}
        <button data-h onClick={() => setShowApiKeys(true)} title="API Keys"
          style={{ background: "#f8fafc", border: "1px solid #cbd5e1", color: "#475569", borderRadius: 8, padding: "0 10px", height: 34, fontSize: "0.7rem", transition: "all 0.2s" }}>
          🔑
        </button>
        <button data-h onClick={() => setAutoScroll(v => !v)} style={{ background: autoScroll ? "#f1f5f9" : "#f8fafc", border: `1px solid ${autoScroll ? "#6366f144" : "#cbd5e1"}`, color: autoScroll ? "#818cf8" : "#64748b", borderRadius: 8, padding: "0 10px", height: 34, fontSize: "0.55rem", fontFamily: "monospace", fontWeight: 700, letterSpacing: "0.08em", transition: "all 0.2s" }}>↓ AUTO</button>
        {/* Agent pills */}
        <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
          {Object.values(AGENTS).map(ag => { const done = trace.find(t => t.agent === ag.id), cur = runningAgent === ag.id; return <div key={ag.id} title={ag.callsign} style={{ width: 28, height: 28, borderRadius: "50%", background: cur ? ag.color : done ? `${ag.color}20` : "#f8fafc", border: `1px solid ${cur ? ag.color : done ? ag.color + "66" : "#cbd5e1"}`, color: cur ? "#fff" : done ? ag.color : "#94a3b8", fontSize: "0.55rem", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)", boxShadow: cur ? `0 0 18px ${ag.color}` : done ? `0 0 8px ${ag.color}44` : "none", fontFamily: "monospace", animation: cur ? "glow 0.9s ease infinite" : "none" }}>{cur ? <div style={{ width: 10, height: 10, border: "2px solid #fff3", borderTopcolor: "#ffffff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /> : ag.avatar}</div>; })}
        </div>
        {(trace.length > 0 || running) && <TBtn active={rightOpen} onClick={() => setRightOpen(v => !v)} label={rightOpen ? "▸" : "◂"} title="Toggle agent status" />}
      </div>

      {/* Body */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden", height: "calc(100vh - 57px)" }}>

        {/* Left Sidebar */}
        <Sidebar open={leftOpen} width={258} side="left">
          <div style={{ padding: "14px 12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <span style={{ fontSize: "0.5rem", color: "#64748b", letterSpacing: "0.2em", fontFamily: "monospace" }}>DEBATE HISTORY</span>
              {history.length > 0 && <button data-h onClick={() => setConfirmDel("__ALL__")} style={{ background: "none", border: "1px solid #ff446622", color: "#ff446677", borderRadius: 5, padding: "2px 7px", fontSize: "0.52rem", fontFamily: "monospace", transition: "all 0.2s" }} onMouseEnter={e => e.currentTarget.style.color = "#ff4466"} onMouseLeave={e => e.currentTarget.style.color = "#ff446677"}>CLEAR ALL</button>}
            </div>
            {history.length > 0 && <div style={{ position: "relative", marginBottom: 12 }}><input type="text" placeholder="Search…" value={searchQ} onChange={e => setSearchQ(e.target.value)} style={{ width: "100%", background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 7, padding: "6px 10px 6px 28px", fontSize: "0.63rem", color: "#334155", fontFamily: "monospace", outline: "none", transition: "border 0.2s" }} onFocus={e => e.currentTarget.style.borderColor = "#6366f144"} onBlur={e => e.currentTarget.style.borderColor = "#cbd5e1"} /><span style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: "#64748b", fontSize: "0.65rem" }}>⌕</span>{searchQ && <button data-h onClick={() => setSearchQ("")} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "#334155", fontSize: 10 }}>✕</button>}</div>}
            {history.length === 0 ? <div style={{ textAlign: "center", padding: "40px 10px" }}><div style={{ fontSize: "2rem", opacity: 0.08, marginBottom: 10 }}>⊘</div><div style={{ fontSize: "0.6rem", color: "#64748b", fontFamily: "monospace" }}>No debates yet</div></div>
              : filteredHistory.length === 0 ? <div style={{ textAlign: "center", padding: "20px 10px", fontSize: "0.6rem", color: "#94a3b8", fontFamily: "monospace" }}>No results</div>
                : filteredHistory.map(item => <HistItem key={item.id} item={item} active={active?.id === item.id} onClick={() => loadItem(item)} onDelete={() => setConfirmDel(item.id)} />)}
          </div>
        </Sidebar>

        {/* Main */}
        <div ref={mainRef} style={{ flex: 1, overflow: "hidden auto", padding: "24px 30px", scrollBehavior: "smooth" }}>

          {/* Input card */}
          <div style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: 14, padding: 20, marginBottom: 24, boxShadow: running ? "0 0 60px #6366f10e,inset 0 0 40px #6366f106" : "none", transition: "box-shadow 0.7s ease" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "0.5rem", color: "#94a3b8", letterSpacing: "0.2em", fontFamily: "monospace" }}>QUESTION INPUT</span>
                {/* Auto-detected type pill */}
                {detectedType && liveEnabled && <span style={{ fontSize: "0.5rem", background: `${TYPE_COLORS[detectedType]}18`, border: `1px solid ${TYPE_COLORS[detectedType]}44`, color: TYPE_COLORS[detectedType], padding: "2px 7px", borderRadius: 4, fontFamily: "monospace", letterSpacing: "0.1em", display: "flex", alignItems: "center", gap: 4 }}><span>{TYPE_ICONS[detectedType]}</span>{detectedType.toUpperCase()}</span>}
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <span style={{ fontSize: "0.52rem", color: wordCount > 500 ? "#ff4466" : wordCount > 200 ? "#f59e0b" : "#94a3b8", fontFamily: "monospace", transition: "color 0.3s" }}>{wordCount}w · {q.length}c</span>
                {q && !running && <button data-h onClick={() => setQ("")} style={{ background: "none", border: "1px solid #cbd5e1", color: "#64748b", borderRadius: 5, padding: "2px 8px", fontSize: "0.55rem", fontFamily: "monospace", transition: "all 0.2s" }} onMouseEnter={e => e.currentTarget.style.color = "#64748b"} onMouseLeave={e => e.currentTarget.style.color = "#64748b"}>CLEAR</button>}
              </div>
            </div>
            <textarea value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) runDebate(); }} disabled={running} placeholder="Ask anything — crypto, stocks, weather, news, science, or any topic. Live data is fetched automatically." style={{ width: "100%", minHeight: 88, background: "transparent", border: "none", color: "#1e293b", fontSize: "0.9rem", resize: "vertical", lineHeight: 1.7, fontFamily: "inherit", opacity: running ? 0.45 : 1, transition: "opacity 0.3s", outline: "none" }} />

            {/* Live data badge */}
            {liveEnabled && (liveLoading || (liveData && q.trim().length > 8)) && (
              <div style={{ marginTop: 12, marginBottom: 4 }}><LiveDataBadge data={liveData} loading={liveLoading} /></div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontSize: "0.52rem", color: "#64748b", fontFamily: "monospace" }}>⌘+Enter</span>
                {voiceSupported && <button data-h onClick={listening ? stopVoice : startVoice} disabled={running} style={{ background: listening ? "#3a0a2e" : "#f8fafc", border: `1px solid ${listening ? "#e879f9" : "#cbd5e1"}`, color: listening ? "#e879f9" : "#334155", borderRadius: 8, padding: "6px 12px", fontSize: "0.6rem", fontFamily: "monospace", fontWeight: 700, display: "flex", alignItems: "center", gap: 6, transition: "all 0.25s", boxShadow: listening ? "0 0 16px #e879f944" : "none", animation: listening ? "voicePulse 1s ease infinite" : "none" }}><span style={{ fontSize: "0.8rem" }}>{listening ? "⏹" : "🎙"}</span>{listening ? "STOP" : "VOICE"}</button>}
                {active && !running && <button data-h onClick={() => runDebate(active.question)} style={{ background: "#f8fafc", border: "1px solid #cbd5e1", color: "#334155", borderRadius: 8, padding: "6px 12px", fontSize: "0.6rem", fontFamily: "monospace", display: "flex", alignItems: "center", gap: 6, transition: "all 0.2s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = "#6366f144"; e.currentTarget.style.color = "#818cf8"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = "#cbd5e1"; e.currentTarget.style.color = "#334155"; }}>↺ RE-RUN</button>}
                {active && answer && <button data-h onClick={() => exportDebate(active)} style={{ background: "#f8fafc", border: "1px solid #cbd5e1", color: "#334155", borderRadius: 8, padding: "6px 12px", fontSize: "0.6rem", fontFamily: "monospace", display: "flex", alignItems: "center", gap: 6, transition: "all 0.2s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = "#10b98144"; e.currentTarget.style.color = "#10b981"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = "#cbd5e1"; e.currentTarget.style.color = "#334155"; }}>↧ EXPORT</button>}
              </div>
              <button data-h onClick={() => runDebate()} disabled={running || !q.trim()} style={{ background: running ? "#e2e8f0" : "linear-gradient(135deg,#5254cc,#6366f1,#818cf8)", color: running ? "#64748b" : "#ffffff", border: "none", borderRadius: 10, padding: "10px 24px", fontSize: "0.72rem", fontWeight: 700, fontFamily: "monospace", letterSpacing: "0.07em", opacity: !q.trim() && !running ? 0.3 : 1, transition: "all 0.3s cubic-bezier(0.4,0,0.2,1)", boxShadow: running || !q.trim() ? "none" : "0 4px 24px #6366f155,0 1px 0 #ffffff22 inset", display: "flex", alignItems: "center", gap: 9 }}
                onMouseEnter={e => { if (!running && q.trim()) e.currentTarget.style.boxShadow = "0 6px 32px #6366f188,0 1px 0 #ffffff22 inset"; }}
                onMouseLeave={e => { if (!running && q.trim()) e.currentTarget.style.boxShadow = "0 4px 24px #6366f155,0 1px 0 #ffffff22 inset"; }}>
                {running && <div style={{ width: 12, height: 12, border: "2px solid #ffffff22", borderTopcolor: "#ffffff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />}
                {running ? "DEBATING…" : "INITIATE DEBATE"}
              </button>
            </div>
          </div>

          {/* Debate Timeline */}
          {(trace.length > 0 || running) && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: "0.5rem", color: "#94a3b8", letterSpacing: "0.2em", fontFamily: "monospace" }}>LIVE DEBATE TRANSCRIPT</span>
                  {active?.liveType && <span style={{ fontSize: "0.5rem", background: `${TYPE_COLORS[active.liveType] || "#6366f1"}18`, border: `1px solid ${TYPE_COLORS[active.liveType] || "#6366f1"}33`, color: TYPE_COLORS[active.liveType] || "#6366f1", padding: "2px 7px", borderRadius: 4, fontFamily: "monospace" }}>{TYPE_ICONS[active.liveType] || "📡"} {active.liveType?.toUpperCase()} DATA INJECTED</span>}
                </div>
                {running && <span style={{ fontSize: "0.55rem", color: "#6366f1", fontFamily: "monospace", animation: "skp 1.5s ease infinite" }}>● DEBATING IN PROGRESS…</span>}
              </div>
              {trace.map((step, i) => <DebateCard key={step.agent} step={step} idx={i} />)}
              {running && runningAgent && !trace.find(t => t.agent === runningAgent) && (
                <div>{trace.length > 0 && <div style={{ display: "flex", justifyContent: "center" }}><div style={{ width: 2, height: 28, background: `linear-gradient(to bottom,${trace[trace.length - 1] ? AGENTS[trace[trace.length - 1].agent]?.color + "55" : "#cbd5e1"},${AGENTS[runningAgent]?.color}55)` }} /></div>}
                  <div style={{ background: "#ffffff", border: `1px solid ${AGENTS[runningAgent]?.color}33`, borderRadius: 16, overflow: "hidden", animation: "debateIn 0.4s ease" }}>
                    <div style={{ background: `linear-gradient(135deg,${AGENTS[runningAgent]?.color}14,${AGENTS[runningAgent]?.color}06)`, padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", gap: 14, alignItems: "center" }}>
                      <div style={{ width: 46, height: 46, borderRadius: 13, border: `2px solid ${AGENTS[runningAgent]?.color}`, background: `${AGENTS[runningAgent]?.color}10`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.2rem", color: AGENTS[runningAgent]?.color, fontWeight: 900, fontFamily: "monospace", boxShadow: `0 0 20px ${AGENTS[runningAgent]?.color}44` }}>{AGENTS[runningAgent]?.avatar}</div>
                      <div style={{ flex: 1 }}><div style={{ fontSize: "0.88rem", fontFamily: "'Syne',sans-serif", fontWeight: 900, color: AGENTS[runningAgent]?.color, marginBottom: 6 }}>{AGENTS[runningAgent]?.callsign}</div><div style={{ height: 8, width: 200, background: "#cbd5e1", borderRadius: 3, animation: "skp 1.4s ease infinite" }} /></div>
                      <div style={{ width: 16, height: 16, border: `2px solid ${AGENTS[runningAgent]?.color}44`, borderTopColor: AGENTS[runningAgent]?.color, borderRadius: "50%", animation: "spin 0.9s linear infinite" }} />
                    </div>
                    <div style={{ padding: "18px 20px" }}>{[1, 0.75, 0.5, 0.3].map((op, i) => <div key={i} style={{ height: 10, borderRadius: 4, marginBottom: 10, width: `${72 + i * 7}%`, opacity: op, background: "linear-gradient(90deg,#cbd5e1,#cbd5e1,#cbd5e1)", backgroundSize: "200% 100%", animation: `skp 1.6s ease infinite ${i * 0.15}s` }} />)}</div>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}

          {/* Final Answer */}
          {answer && (
            <div style={{ background: "#ffffff", border: "1px solid #10b98133", borderRadius: 14, padding: 22, marginBottom: 22, animation: "fadeUp 0.5s cubic-bezier(0.4,0,0.2,1)", boxShadow: "0 4px 40px #10b98108" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981", boxShadow: "0 0 10px #10b981", animation: "glow 2s ease infinite" }} />
                  <span style={{ fontSize: "0.52rem", color: "#10b98188", letterSpacing: "0.2em", fontFamily: "monospace", fontWeight: 700 }}>Agent-Tango · FINAL VERDICT</span>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {decision && <Badge d={decision} />}
                  <button data-h onClick={copyAnswer} style={{ background: "none", border: "1px solid #cbd5e1", color: "#64748b", borderRadius: 6, padding: "3px 10px", fontSize: "0.6rem", fontFamily: "monospace", transition: "all 0.2s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = "#10b981"; e.currentTarget.style.color = "#10b981"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = "#cbd5e1"; e.currentTarget.style.color = "#64748b"; }}>⎘ COPY</button>
                  {active && <button data-h onClick={() => exportDebate(active)} style={{ background: "none", border: "1px solid #cbd5e1", color: "#64748b", borderRadius: 6, padding: "3px 10px", fontSize: "0.6rem", fontFamily: "monospace", transition: "all 0.2s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = "#10b981"; e.currentTarget.style.color = "#10b981"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = "#cbd5e1"; e.currentTarget.style.color = "#64748b"; }}>↧ EXPORT</button>}
                </div>
              </div>
              <p style={{ fontSize: "0.93rem", color: "#0f172a", lineHeight: 1.9 }}><MD text={answer} size="0.93rem" /></p>
              {unc !== null && (
                <div style={{ marginTop: 20, paddingTop: 18, borderTop: "1px solid #e2e8f0", display: "grid", gridTemplateColumns: "1fr auto", gap: 20, alignItems: "center" }}>
                  <div><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}><span style={{ fontSize: "0.52rem", color: "#64748b", fontFamily: "monospace" }}>AGGREGATE UNCERTAINTY</span><span style={{ fontSize: "0.6rem", fontWeight: 700, fontFamily: "monospace", color: unc > 0.5 ? "#ff4466" : unc > 0.25 ? "#f59e0b" : "#00e87a" }}>{(unc * 100).toFixed(1)}%</span></div><Bar v={unc} color={unc > 0.5 ? "#ff4466" : unc > 0.25 ? "#f59e0b" : "#00e87a"} /><div style={{ fontSize: "0.5rem", color: "#64748b", marginTop: 5, fontFamily: "monospace" }}>U = 0.4·entropy + 0.6·(1−avg_confidence)</div></div>
                  <div style={{ textAlign: "center", padding: "10px 18px", background: unc > 0.5 ? "#0f0804" : unc > 0.25 ? "#0a0802" : "#040f08", borderRadius: 10, border: `1px solid ${unc > 0.5 ? "#ff4466" : unc > 0.25 ? "#f59e0b" : "#00e87a"}33` }}><div style={{ fontSize: "0.5rem", color: "#475569", fontFamily: "monospace", marginBottom: 4 }}>VERDICT</div><Badge d={decision} /></div>
                </div>
              )}
            </div>
          )}

          {/* Empty state */}
          {!answer && !running && (
            <div style={{ textAlign: "center", padding: "44px 20px", animation: "fadeUp 0.7s ease" }}>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 20 }}>{Object.values(AGENTS).map(ag => <div key={ag.id} style={{ width: 52, height: 52, borderRadius: 15, background: `${ag.color}12`, border: `2px solid ${ag.color}33`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.4rem", color: `${ag.color}88`, fontWeight: 900, fontFamily: "monospace" }}>{ag.avatar}</div>)}</div>
              <div style={{ fontSize: "0.88rem", color: "#1e293b", fontFamily: "'Syne',sans-serif", fontWeight: 800, marginBottom: 6 }}>No more hallucinated answers</div>
              <div style={{ fontSize: "0.62rem", color: "#64748b", lineHeight: 2, fontFamily: "monospace", marginBottom: 10 }}>Agent-Alpha forms a hypothesis · Agent-Victor challenges it · Agent-Tango synthesizes the truth</div>
              {/* Live data sources grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, maxWidth: 520, margin: "0 auto 22px", padding: "14px", background: "#ffffff", borderRadius: 12, border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: "0.5rem", color: "#94a3b8", fontFamily: "monospace", letterSpacing: "0.15em", gridColumn: "1/-1", marginBottom: 6, textAlign: "left" }}>LIVE DATA SOURCES (auto-detected)</div>
                {[{ icon: "₿", label: "Crypto", sub: "Binance", color: "#f59e0b", key: false }, { icon: "📈", label: "Stocks", sub: "Finnhub", color: "#10b981", key: true }, { icon: "🌤", label: "Weather", sub: "Open-Meteo", color: "#38bdf8", key: false }, { icon: "📰", label: "News", sub: "GNews", color: "#e879f9", key: true }, { icon: "🔭", label: "Science", sub: "NASA", color: "#6366f1", key: false }, { icon: "📖", label: "General", sub: "Wikipedia", color: "#a78bfa", key: false }].map(s => (
                  <div key={s.label} style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: 8, border: `1px solid ${s.color}22`, textAlign: "left" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}><span style={{ fontSize: "0.75rem" }}>{s.icon}</span><span style={{ fontSize: "0.58rem", color: s.color, fontFamily: "monospace", fontWeight: 700 }}>{s.label}</span>{s.key && <span style={{ fontSize: "0.45rem", color: "#475569", fontFamily: "monospace", marginLeft: "auto" }}>key req.</span>}</div>
                    <div style={{ fontSize: "0.52rem", color: "#64748b", fontFamily: "monospace" }}>{s.sub}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
                {SUGG.map(s => <button data-h key={s} onClick={() => setQ(s)} style={{ background: "#ffffff", border: "1px solid #cbd5e1", color: "#64748b", padding: "8px 15px", borderRadius: 22, fontSize: "0.62rem", fontFamily: "monospace", transition: "all 0.22s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = "#6366f133"; e.currentTarget.style.color = "#475569"; e.currentTarget.style.background = "#e2e8f0"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = "#cbd5e1"; e.currentTarget.style.color = "#64748b"; e.currentTarget.style.background = "#ffffff"; }}>{s}</button>)}
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        {(trace.length > 0 || running) && (
          <Sidebar open={rightOpen} width={290} side="right">
            <div style={{ padding: "16px 12px" }}>
              <div style={{ fontSize: "0.5rem", color: "#64748b", letterSpacing: "0.2em", marginBottom: 16, paddingLeft: 4, fontFamily: "monospace" }}>AGENT STATUS</div>
              <div style={{ display: "flex", flexDirection: "column", marginBottom: 18 }}>
                {Object.values(AGENTS).map((ag, i) => {
                  const done = trace.find(t => t.agent === ag.id), cur = runningAgent === ag.id; return (
                    <div key={ag.id} style={{ display: "flex", alignItems: "flex-start", gap: 0 }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginRight: 10, width: 24, flexShrink: 0 }}>
                        <div style={{ width: 24, height: 24, borderRadius: "50%", background: cur ? ag.color : done ? `${ag.color}22` : "#f8fafc", border: `2px solid ${cur ? ag.color : done ? ag.color + "66" : "#cbd5e1"}`, color: cur ? "#fff" : done ? ag.color : "#94a3b8", fontSize: "0.65rem", fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "monospace", transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)", boxShadow: cur ? `0 0 16px ${ag.color}` : done ? `0 0 8px ${ag.color}44` : "none", animation: cur ? "glow 0.9s ease infinite" : "none" }}>
                          {cur ? <div style={{ width: 8, height: 8, border: "2px solid #fff3", borderTopcolor: "#ffffff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /> : ag.avatar}
                        </div>
                        {i < 2 && <div style={{ width: 2, height: 20, background: done ? `${ag.color}44` : "#cbd5e1", transition: "background 0.5s", marginTop: 1 }} />}
                      </div>
                      <div style={{ flex: 1, paddingBottom: i < 2 ? 20 : 0 }}>
                        <div style={{ fontSize: "0.6rem", color: cur ? ag.color : done ? ag.color : "#64748b", fontWeight: 700, fontFamily: "monospace", transition: "color 0.3s" }}>{ag.callsign}</div>
                        <div style={{ fontSize: "0.53rem", color: "#64748b", fontFamily: "monospace" }}>{ag.role}</div>
                        {done && <div style={{ fontSize: "0.52rem", color: "#475569", fontFamily: "monospace", marginTop: 2 }}>conf: {((done.confidence || 0) * 100).toFixed(0)}%</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ height: "1px", background: "#e2e8f0", marginBottom: 14 }} />
              {trace.map(step => <MiniAgentCard key={step.agent} step={step} loading={false} />)}
              {running && runningAgent && !trace.find(t => t.agent === runningAgent) && <MiniAgentCard step={{ agent: runningAgent }} loading={true} />}
              {decision && !running && (
                <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 11, padding: 14, marginTop: 8, animation: "debateIn 0.45s cubic-bezier(0.34,1.56,0.64,1) both" }}>
                  <div style={{ fontSize: "0.5rem", color: "#94a3b8", letterSpacing: "0.15em", marginBottom: 10, fontFamily: "monospace" }}>FINAL CONSENSUS</div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}><Badge d={decision} /><span style={{ fontSize: "0.57rem", color: "#475569", fontFamily: "monospace" }}>U={((unc || 0) * 100).toFixed(1)}%</span></div>
                  <p style={{ fontSize: "0.62rem", color: "#334155", lineHeight: 1.7, margin: 0 }}>
                    {decision === "ACCEPT" && "All three agents converged. High confidence answer."}
                    {decision === "ABSTAIN" && "Significant divergence detected. Treat with caution."}
                    {decision === "CONTINUE" && "Moderate consensus. Consider deeper analysis."}
                  </p>
                </div>
              )}
            </div>
          </Sidebar>
        )}
      </div>

      {confirmDel && <ConfirmModal message={confirmDel === "__ALL__" ? "Delete ALL debate history? This cannot be undone." : "Delete this debate from history?"} onConfirm={() => confirmDel === "__ALL__" ? clearAll() : deleteItem(confirmDel)} onCancel={() => setConfirmDel(null)} />}
      {showApiKeys && <ApiKeysPanel keys={{}} onChange={() => { }} onClose={() => setShowApiKeys(false)} />}
      {toast && <Toast msg={toast.msg} ok={toast.ok} onDone={() => setToast(null)} />}
    </div>
  );
}
