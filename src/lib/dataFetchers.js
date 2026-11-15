// ═══════════════════════════════════════════════════════════════════════════════
// DATA FETCHERS — Real-time data engine extracted from App.jsx
// ═══════════════════════════════════════════════════════════════════════════════

const nowStr = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// ─── Question Classifier ──────────────────────────────────────────────────────
export function classifyQuestion(text) {
  const t = text.toLowerCase();
  const scores = {
    crypto:
      /\b(bitcoin|btc|ethereum|eth|crypto|coin|blockchain|defi|nft|solana|bnb|altcoin|satoshi|hodl|binance|coinbase)\b/.test(
        t
      )
        ? 3
        : 0,
    stocks:
      /\b(stock|stocks|share|shares|equity|market|nasdaq|nyse|s&p|dow|ipo|dividend|earnings|valuation|bull|bear|trade|invest|investing|portfolio|ticker|buy|sell)\b/.test(
        t
      )
        ? 3
        : 0,
    weather:
      /\b(weather|temperature|rain|snow|storm|climate|forecast|humidity|wind|flood|drought|heatwave|celsius|fahrenheit)\b/.test(
        t
      )
        ? 3
        : 0,
    news: /\b(news|today|current|recent|latest|happening|event|politics|election|war|crisis|policy|government|world|breaking)\b/.test(
      t
    )
      ? 3
      : 0,
    science:
      /\b(nasa|space|asteroid|planet|galaxy|rover|iss|moon|mars|launch|orbit|telescope|black hole|comet|satellite)\b/.test(
        t
      )
        ? 3
        : 0,
    wiki: /\b(who is|what is|explain|history|biography|define|meaning|origin|why does|how does|when did|concept|theory)\b/.test(
      t
    )
      ? 2
      : 0,
  };
  const top = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return top[0][1] > 0 ? top[0][0] : "search";
}

// ─── Data Fetchers ────────────────────────────────────────────────────────────

export async function fetchCrypto(question) {
  const sym =
    question
      .match(
        /\b(BTC|ETH|SOL|BNB|ADA|DOGE|XRP|DOT|AVAX|MATIC)\b/i
      )?.[1]
      ?.toUpperCase() || "BTC";
  const symbolMap = {
    BTC: "BTCUSDT", ETH: "ETHUSDT", SOL: "SOLUSDT", BNB: "BNBUSDT",
    ADA: "ADAUSDT", DOGE: "DOGEUSDT", XRP: "XRPUSDT", DOT: "DOTUSDT",
    AVAX: "AVAXUSDT", MATIC: "MATICUSDT",
  };
  const pair = symbolMap[sym] || "BTCUSDT";
  try {
    const [ticker, stats] = await Promise.all([
      fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${pair}`).then((r) => r.json()),
      fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`).then((r) => r.json()),
    ]);
    const price = parseFloat(ticker.price);
    const change = parseFloat(stats.priceChangePercent);
    const high = parseFloat(stats.highPrice);
    const low = parseFloat(stats.lowPrice);
    const vol = parseFloat(stats.volume);
    return {
      source: "Binance (real-time)", icon: "₿", color: "#f59e0b",
      summary: `${sym}: $${price.toLocaleString()} (${change >= 0 ? "+" : ""}${change.toFixed(2)}% 24h)`,
      detail: `24h High: $${high.toLocaleString()} · Low: $${low.toLocaleString()} · Volume: ${(vol / 1e6).toFixed(2)}M`,
      context: `LIVE CRYPTO DATA (Binance, as of ${nowStr()}):\n- ${sym}/USDT Price: $${price.toLocaleString()}\n- 24h Change: ${change >= 0 ? "+" : ""}${change.toFixed(2)}%\n- 24h High: $${high.toLocaleString()} | Low: $${low.toLocaleString()}\n- 24h Trading Volume: ${(vol / 1e6).toFixed(2)}M ${sym}`,
    };
  } catch {
    return null;
  }
}

// Company names → US-listed tickers. Finnhub's free plan only covers US
// listings, so foreign companies map to their US ADR / OTC symbol.
const COMPANY_TICKERS = {
  apple: "AAPL", microsoft: "MSFT", google: "GOOGL", alphabet: "GOOGL",
  amazon: "AMZN", meta: "META", facebook: "META", nvidia: "NVDA",
  tesla: "TSLA", netflix: "NFLX", amd: "AMD", intel: "INTC", ibm: "IBM",
  oracle: "ORCL", salesforce: "CRM", adobe: "ADBE", paypal: "PYPL",
  uber: "UBER", disney: "DIS", "coca-cola": "KO", coke: "KO", pepsi: "PEP",
  walmart: "WMT", costco: "COST", nike: "NKE", mcdonalds: "MCD",
  "mcdonald's": "MCD", starbucks: "SBUX", boeing: "BA", ford: "F",
  gm: "GM", "general motors": "GM", jpmorgan: "JPM", visa: "V",
  mastercard: "MA", berkshire: "BRK.B", exxon: "XOM", chevron: "CVX",
  pfizer: "PFE", moderna: "MRNA", "johnson & johnson": "JNJ",
  // Foreign companies via US ADRs / OTC
  bmw: "BMWKY", mercedes: "MBGYY", "mercedes-benz": "MBGYY", daimler: "MBGYY",
  volkswagen: "VWAGY", vw: "VWAGY", porsche: "POAHY", toyota: "TM",
  honda: "HMC", sony: "SONY", samsung: "SSNLF", tsmc: "TSM", alibaba: "BABA",
  baidu: "BIDU", tencent: "TCEHY", nio: "NIO", byd: "BYDDY", sap: "SAP",
  siemens: "SIEGY", asml: "ASML", nestle: "NSRGY", shell: "SHEL", bp: "BP",
  infosys: "INFY", wipro: "WIT", "hdfc bank": "HDB", icici: "IBN",
  tata: "TTM", "tata motors": "TTM", reliance: "RELIANCE.NS",
};

// Common all-caps words that are not tickers.
const NOT_TICKERS = new Set([
  "I", "A", "AN", "THE", "AND", "OR", "IS", "IT", "TO", "OF", "IN", "ON",
  "US", "USA", "UK", "EU", "AI", "CEO", "IPO", "ETF", "EV", "EVS", "GDP",
  "PE", "EPS", "ROI", "YOY", "Q1", "Q2", "Q3", "Q4", "FY", "VS", "NOW",
]);

export function extractTickers(question) {
  const found = [];
  const lower = question.toLowerCase();
  // Longest names first so "mercedes-benz" wins over "mercedes".
  for (const name of Object.keys(COMPANY_TICKERS).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\&]/g, "\\$&")}([^a-z]|$)`);
    if (re.test(lower)) found.push(COMPANY_TICKERS[name]);
  }
  for (const m of question.matchAll(/\$?\b([A-Z]{2,5})\b/g)) {
    if (!NOT_TICKERS.has(m[1]) && !COMPANY_TICKERS[m[1].toLowerCase()]) found.push(m[1]);
  }
  return [...new Set(found)].filter((s) => !s.includes(".")).slice(0, 3);
}

async function fetchQuote(sym) {
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const [quote, news] = await Promise.all([
    fetch(`/api/finnhub/quote?symbol=${encodeURIComponent(sym)}`).then((r) => r.json()).catch(() => ({})),
    fetch(`/api/finnhub/company-news?symbol=${encodeURIComponent(sym)}&from=${weekAgo}&to=${today}`).then((r) => r.json()).catch(() => []),
  ]);
  if (!quote?.c) return null;
  const change = quote.pc ? (((quote.c - quote.pc) / quote.pc) * 100).toFixed(2) : "0.00";
  const headlines = Array.isArray(news) ? news.slice(0, 3).map((n) => n.headline).filter(Boolean) : [];
  return { sym, quote, change, headlines };
}

export async function fetchStocks(question) {
  const tickers = extractTickers(question);
  if (!tickers.length) return null;
  try {
    const quotes = (await Promise.all(tickers.map(fetchQuote))).filter(Boolean);
    if (!quotes.length) return null;
    const fmt = (n) => (typeof n === "number" ? n.toFixed(2) : "n/a");
    const sign = (c) => (c >= 0 ? "+" : "");
    return {
      source: "Finnhub (real-time)", icon: "📈", color: "#10b981",
      summary: quotes.map((q) => `${q.sym}: $${fmt(q.quote.c)} (${sign(q.change)}${q.change}%)`).join(" · "),
      detail: quotes.map((q) => `${q.sym} H $${fmt(q.quote.h)} / L $${fmt(q.quote.l)}`).join(" · "),
      context:
        `LIVE STOCK DATA (Finnhub, US listings, prices in USD, as of ${nowStr()}):\n` +
        quotes.map((q) =>
          `\n${q.sym}:\n- Current Price: $${fmt(q.quote.c)}\n- Change: ${sign(q.change)}${q.change}% from previous close $${fmt(q.quote.pc)}\n- Today: Open $${fmt(q.quote.o)} | High $${fmt(q.quote.h)} | Low $${fmt(q.quote.l)}` +
          (q.headlines.length ? `\n- Recent headlines:\n${q.headlines.map((h) => `  • ${h}`).join("\n")}` : "")
        ).join("\n") +
        "\n\nNote: foreign companies are quoted via their US ADR/OTC symbol (e.g. BMWKY for BMW, MBGYY for Mercedes-Benz); ADR prices differ from home-exchange prices by the ADR ratio and FX rate.",
    };
  } catch {
    return null;
  }
}

export async function fetchWeather(question) {
  let lat = 12.9716, lon = 77.5946, city = "Bengaluru";
  try {
    const geo = await fetch("http://ip-api.com/json/?fields=lat,lon,city").then((r) => r.json());
    if (geo.city) { lat = geo.lat; lon = geo.lon; city = geo.city; }
  } catch {}
  try {
    const w = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weathercode&timezone=auto`).then((r) => r.json());
    const c = w.current;
    const codes = { 0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Fog", 51: "Light drizzle", 61: "Light rain", 71: "Light snow", 80: "Rain showers", 95: "Thunderstorm" };
    const desc = codes[c.weathercode] || `Code ${c.weathercode}`;
    return {
      source: "Open-Meteo (real-time)", icon: "🌤", color: "#38bdf8",
      summary: `${city}: ${c.temperature_2m}°C, ${desc}`,
      detail: `Humidity: ${c.relative_humidity_2m}% · Wind: ${c.wind_speed_10m} km/h · Rain: ${c.precipitation}mm`,
      context: `LIVE WEATHER DATA (Open-Meteo, as of ${nowStr()}):\n- Location: ${city} (${lat.toFixed(2)}, ${lon.toFixed(2)})\n- Temperature: ${c.temperature_2m}°C\n- Conditions: ${desc}\n- Humidity: ${c.relative_humidity_2m}%\n- Wind Speed: ${c.wind_speed_10m} km/h\n- Precipitation: ${c.precipitation} mm`,
    };
  } catch {
    return null;
  }
}

const STOPWORDS = new Set(("a an the and or but if of to in on at for from by with about into over " +
  "is are was were be been being am do does did done have has had will would should could can may might must " +
  "what which who whom whose when where why how this that these those it its i me my we our you your he she they them their " +
  "better best good bad more most less vs versus than then there here any some all tell explain give show please " +
  "latest current recent today now news stock stocks share shares price prices compare comparison between should buy sell invest").split(" "));

// GNews matches every word in the query, so a full sentence usually returns
// nothing. Keep the meaningful words and join them with OR.
export function newsKeywords(question) {
  const words = question
    .replace(/[^\p{L}\p{N}\s&.-]/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((w) => w.length > 1 && !STOPWORDS.has(w.toLowerCase()));
  const unique = [...new Set(words.map((w) => w.toLowerCase()))].slice(0, 5);
  return unique.length ? unique.join(" OR ") : question.slice(0, 60);
}

export async function fetchNews(question) {
  const q = encodeURIComponent(newsKeywords(question));
  try {
    const data = await fetch(`/api/gnews?q=${q}&lang=en&max=5`).then((r) => r.json());
    if (!data.articles?.length) return null;
    const articles = data.articles.slice(0, 4);
    return {
      source: "GNews (real-time)", icon: "📰", color: "#e879f9",
      summary: `${data.totalArticles || articles.length} articles found`,
      detail: articles[0].title.slice(0, 70) + "…",
      context: `LIVE NEWS CONTEXT (GNews, as of ${nowStr()}):\n${articles.map((a, i) => `${i + 1}. ${a.title}\n   Source: ${a.source.name} | ${a.publishedAt?.slice(0, 10)}\n   ${a.description?.slice(0, 120) || ""}`).join("\n\n")}`,
    };
  } catch {
    return null;
  }
}

export async function fetchScience(question) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [apod, neo] = await Promise.all([
      fetch(`/api/nasa?endpoint=planetary/apod`).then((r) => r.json()),
      fetch(`/api/nasa?endpoint=neo/rest/v1/feed&start_date=${today}`).then((r) => r.json()),
    ]);
    const neoCount = neo.element_count || 0;
    const hazardous = Object.values(neo.near_earth_objects || {}).flat().filter((n) => n.is_potentially_hazardous_asteroid).length;
    return {
      source: "NASA Open APIs", icon: "🔭", color: "#6366f1",
      summary: `APOD: "${apod.title?.slice(0, 40)}…"`,
      detail: `${neoCount} near-earth objects today, ${hazardous} potentially hazardous`,
      context: `LIVE NASA DATA (as of ${nowStr()}):\nAstronomy Picture of the Day:\n- Title: ${apod.title}\n- Date: ${apod.date}\n- Description: ${apod.explanation?.slice(0, 300)}…\n\nNear-Earth Objects Today:\n- Total tracked: ${neoCount}\n- Potentially hazardous: ${hazardous}`,
    };
  } catch {
    return null;
  }
}

export async function fetchWiki(question) {
  const today = new Date();
  const dateStr = `${today.getFullYear()}/${String(today.getMonth() + 1).padStart(2, "0")}/${String(today.getDate()).padStart(2, "0")}`;
  try {
    const [trending, search] = await Promise.all([
      fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${dateStr}`).then((r) => r.json()).catch(() => null),
      fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(question.slice(0, 60))}&srlimit=3&format=json&origin=*`).then((r) => r.json()),
    ]);
    const top5 = trending?.items?.[0]?.articles?.slice(0, 5).map((a) => a.article.replace(/_/g, " ")) || [];
    const results = search?.query?.search || [];
    return {
      source: "Wikipedia (live)", icon: "📖", color: "#a78bfa",
      summary: top5.length ? `Trending: ${top5[0]}` : "Wikipedia context loaded",
      detail: results[0]?.snippet?.replace(/<[^>]+>/g, "").slice(0, 80) + "…" || "",
      context: `LIVE WIKIPEDIA CONTEXT (as of ${nowStr()}):\n${top5.length ? `Today's top trending articles:\n${top5.map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\n` : ""}Search results for "${question.slice(0, 50)}":\n${results.map((r, i) => `${i + 1}. ${r.title}\n   ${r.snippet?.replace(/<[^>]+>/g, "").slice(0, 200)}`).join("\n\n")}`,
    };
  } catch {
    return null;
  }
}

export async function fetchSerper(question) {
  try {
    const r = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: question, num: 3 }),
    }).then((r) => r.json());
    if (!r.organic || !r.organic.length) return await fetchWiki(question);
    const results = r.organic.slice(0, 3);
    return {
      source: "Google Search (Serper)", icon: "🌐", color: "#3b82f6",
      summary: results[0].title.slice(0, 80) + "…",
      detail: results[0].snippet.slice(0, 80) + "…",
      context: `LIVE GOOGLE SEARCH RESULTS (as of ${nowStr()}):\n${results.map((res, i) => `${i + 1}. [${res.title}](${res.link})\n   ${res.snippet}`).join("\n\n")}`,
    };
  } catch {
    return await fetchWiki(question);
  }
}

// ─── Master Fetcher ───────────────────────────────────────────────────────────
export async function fetchLiveData(question) {
  let type = classifyQuestion(question);
  // A recognised company name or ticker means it's a stock question even
  // without words like "stock" (e.g. "Should I go with AAPL or MSFT?").
  if ((type === "search" || type === "wiki") && extractTickers(question).length) type = "stocks";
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
  if (result) return { ...result, type };

  // Primary source had nothing usable — fall back to news, then web search
  // (which itself falls back to Wikipedia).
  if (type !== "news") result = await fetchNews(question);
  if (result) return { ...result, type: "news" };
  if (type !== "search") result = await fetchSerper(question);
  return result ? { ...result, type: "search" } : null;
}
