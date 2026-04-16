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
      /\b(stock|share|equity|market|nasdaq|s&p|dow|ipo|dividend|earnings|valuation|bull|bear|trade|invest|portfolio|ticker)\b/.test(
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

export async function fetchStocks(question) {
  const symMatch = question.match(/\b([A-Z]{1,5})\b/);
  if (!symMatch) return null;
  const sym = symMatch[1];
  try {
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const [quote, news] = await Promise.all([
      fetch(`/api/finnhub/quote?symbol=${sym}`).then((r) => r.json()),
      fetch(`/api/finnhub/company-news?symbol=${sym}&from=${yesterday}&to=${today}`).then((r) => r.json()),
    ]);
    if (!quote.c) return null;
    const change = (((quote.c - quote.pc) / quote.pc) * 100).toFixed(2);
    const topNews = Array.isArray(news) ? news.slice(0, 2).map((n) => `• ${n.headline}`).join("\n") : "";
    return {
      source: "Finnhub (real-time)", icon: "📈", color: "#10b981",
      summary: `${sym}: $${quote.c?.toFixed(2)} (${change >= 0 ? "+" : ""}${change}% today)`,
      detail: `Open: $${quote.o?.toFixed(2)} · High: $${quote.h?.toFixed(2)} · Low: $${quote.l?.toFixed(2)}`,
      context: `LIVE STOCK DATA (Finnhub, as of ${nowStr()}):\n- ${sym} Current Price: $${quote.c?.toFixed(2)}\n- Change: ${change >= 0 ? "+" : ""}${change}% from previous close $${quote.pc?.toFixed(2)}\n- Today: Open $${quote.o?.toFixed(2)} | High $${quote.h?.toFixed(2)} | Low $${quote.l?.toFixed(2)}\n${topNews ? `\nRecent headlines:\n${topNews}` : ""}`,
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

export async function fetchNews(question) {
  const q = encodeURIComponent(question.slice(0, 60));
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
