import express from "express";
import cors from "cors";
import fetch from "node-fetch";
import dotenv from "dotenv";
dotenv.config();

const app = express();
const PORT = 3001;
app.use(cors({ origin: "http://localhost:3000" }));
app.use(express.json());

// Tells frontend which keys are configured
app.get("/api/keys", (req, res) => {
  res.json({
    groq: !!process.env.GROQ_API_KEY,
    finnhub: !!process.env.FINNHUB_API_KEY,
    gnews: !!process.env.GNEWS_API_KEY,
    nasa: !!process.env.NASA_API_KEY,
    serper: !!process.env.SERPER_API_KEY,
  });
});

// Groq — LLM backbone for all debate agents
app.post("/api/chat", async (req, res) => {
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(500).json({ error: "GROQ_API_KEY not set in .env" });
  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
      body: JSON.stringify(req.body),
    });
    res.status(r.status).json(await r.json());
  } catch (e) { res.status(502).json({ error: e.message }); }
});

// Finnhub — stocks & forex
app.get("/api/finnhub/*", async (req, res) => {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return res.status(500).json({ error: "FINNHUB_API_KEY not set in .env" });
  const path = req.path.replace("/api/finnhub", "");
  const qs = new URLSearchParams(req.query).toString();
  try {
    const r = await fetch(`https://finnhub.io/api/v1${path}?${qs}&token=${key}`);
    res.status(r.status).json(await r.json());
  } catch (e) { res.status(502).json({ error: e.message }); }
});

// GNews — live news headlines
app.get("/api/gnews", async (req, res) => {
  const key = process.env.GNEWS_API_KEY;
  if (!key) return res.status(500).json({ error: "GNEWS_API_KEY not set in .env" });
  const qs = new URLSearchParams(req.query).toString();
  try {
    const r = await fetch(`https://gnews.io/api/v4/search?${qs}&apikey=${key}`);
    res.status(r.status).json(await r.json());
  } catch (e) { res.status(502).json({ error: e.message }); }
});

// NASA — APOD + Near Earth Objects
app.get("/api/nasa", async (req, res) => {
  const key = process.env.NASA_API_KEY || "DEMO_KEY";
  const { endpoint, ...rest } = req.query;
  const qs = new URLSearchParams({ ...rest, api_key: key }).toString();
  try {
    const r = await fetch(`https://api.nasa.gov/${endpoint}?${qs}`);
    res.status(r.status).json(await r.json());
  } catch (e) { res.status(502).json({ error: e.message }); }
});

// Serper — General Web Search
app.post("/api/search", async (req, res) => {
  const key = process.env.SERPER_API_KEY;
  if (!key) return res.status(500).json({ error: "SERPER_API_KEY not set in .env" });
  try {
    const r = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify(req.body)
    });
    res.status(r.status).json(await r.json());
  } catch (e) { res.status(502).json({ error: e.message }); }
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`\n🚀 Debate Cascade proxy  →  http://localhost:${PORT}`);
    console.log(`   Groq:    ${process.env.GROQ_API_KEY ? "✅ ready" : "❌ missing — add GROQ_API_KEY to .env"}`);
    console.log(`   Finnhub: ${process.env.FINNHUB_API_KEY ? "✅ ready" : "⚠️  not set (stocks disabled)"}`);
    console.log(`   GNews:   ${process.env.GNEWS_API_KEY ? "✅ ready" : "⚠️  not set (news disabled)"}`);
    console.log(`   NASA:    ${process.env.NASA_API_KEY ? "✅ ready" : "ℹ️  using DEMO_KEY"}`);
    console.log(`   Serper:  ${process.env.SERPER_API_KEY ? "✅ ready" : "⚠️  not set (web search disabled)"}`);
    console.log(`\n   Frontend → http://localhost:3000\n`);
  });
}

export default app;
