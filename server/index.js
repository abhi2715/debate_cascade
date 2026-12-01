// ═══════════════════════════════════════════════════════════════════════════════
// DEBATE CASCADE — Express Backend
// Proxies API calls, serves RAG pipeline, SSE streaming, model management
// ═══════════════════════════════════════════════════════════════════════════════
import express from "express";
import cors from "cors";
import fetch from "node-fetch";
import dotenv from "dotenv";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import {
  processDocument,
  retrieveContext,
  clearStore,
  getStoreStatus,
} from "./ragService.js";
import {
  runModel,
  isBytezModel,
  BYTEZ_MODELS,
} from "./bytezService.js";
import {
  computeWeightedConsensus,
  addToMemory,
  getMemoryContext,
  clearMemory,
  buildFactCheckerPrompt,
  getFallbackChain,
  estimateComplexity,
  routeToModel,
} from "./orchestrator.js";
import {
  registerUser,
  loginUser,
  saveDebate,
  getDebates,
  deleteDebate,
  clearDebates,
  getUserStats,
  pingDatabase,
} from "./database.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
app.use(cors());
app.use(express.json({ limit: "50mb" }));

// ─── Serve built frontend in production ───────────────────────────────────────
const distPath = path.join(__dirname, "..", "dist");
import fs from "fs";
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
}

// ─── File Upload Config ───────────────────────────────────────────────────────
const upload = multer({
  dest: path.join(__dirname, "../uploads/"),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB max
  fileFilter: (req, file, cb) => {
    const allowed = [
      "application/pdf",
      "text/plain",
      "text/markdown",
      "text/csv",
    ];
    if (
      allowed.includes(file.mimetype) ||
      file.originalname.endsWith(".txt") ||
      file.originalname.endsWith(".md") ||
      file.originalname.endsWith(".pdf")
    ) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF and TXT files are supported"), false);
    }
  },
});

// ─── Health check (for uptime pingers — keeps Render + Supabase awake) ────────
app.get("/api/health", async (req, res) => {
  try {
    const db = await pingDatabase();
    res.json({ ok: true, db });
  } catch (e) {
    res.status(503).json({ ok: false, db: false, error: e.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// AUTH & DATABASE ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// Register a new user
app.post("/api/auth/register", async (req, res) => {
  try {
    const { email, name, password } = req.body;
    if (!email || !name || !password) {
      return res.status(400).json({ error: "All fields are required." });
    }
    const user = await registerUser(email.trim().toLowerCase(), name.trim(), password);
    res.json({ success: true, user });
  } catch (e) {
    res.status(409).json({ error: e.message });
  }
});

// Login
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }
    const user = await loginUser(email.trim().toLowerCase(), password);
    res.json({ success: true, user });
  } catch (e) {
    res.status(401).json({ error: e.message });
  }
});

// Get all debates for a user
app.get("/api/debates", async (req, res) => {
  const userId = parseInt(req.query.userId);
  if (!userId) return res.status(400).json({ error: "userId is required" });
  try {
    const debates = await getDebates(userId);
    res.json({ debates });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Save a new debate
app.post("/api/debates", async (req, res) => {
  const { userId, debate } = req.body;
  if (!userId || !debate) return res.status(400).json({ error: "userId and debate are required" });
  try {
    await saveDebate(userId, debate);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Clear all debates for a user
app.delete("/api/debates/clear", async (req, res) => {
  const userId = parseInt(req.query.userId);
  if (!userId) return res.status(400).json({ error: "userId is required" });
  try {
    const count = await clearDebates(userId);
    res.json({ success: true, cleared: count });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Delete a single debate
app.delete("/api/debates/:id", async (req, res) => {
  const userId = parseInt(req.query.userId);
  if (!userId) return res.status(400).json({ error: "userId is required" });
  try {
    const deleted = await deleteDebate(userId, req.params.id);
    res.json({ success: deleted });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Get user stats
app.get("/api/stats", async (req, res) => {
  const userId = parseInt(req.query.userId);
  if (!userId) return res.status(400).json({ error: "userId is required" });
  try {
    const stats = await getUserStats(userId);
    res.json(stats);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// EXISTING ROUTES (preserved)
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Vision / Image Analysis (Groq Vision LLM) ──────────────────────────────
app.post("/api/vision", async (req, res) => {
  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(500).json({ error: "GROQ_API_KEY not set" });

  const { image, prompt } = req.body;
  if (!image) return res.status(400).json({ error: "image (base64) is required" });

  const userPrompt = prompt || "Describe this image in detail. What is happening? What objects, people, text, or data are visible? Provide a comprehensive description.";

  // Use the currently available Groq vision model
  const VISION_MODELS = [process.env.GROQ_VISION_MODEL, "qwen/qwen3.8-27b"].filter(Boolean);

  for (const model of VISION_MODELS) {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 4000, // reasoning models spend hidden thinking tokens from this budget
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: userPrompt },
                {
                  type: "image_url",
                  image_url: { url: image },
                },
              ],
            },
          ],
        }),
      });

      if (!r.ok) {
        const errBody = await r.json().catch(() => ({}));
        console.error(`Vision model ${model} error:`, r.status, errBody);
        if (r.status === 429) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          continue;
        }
        continue;
      }

      const data = await r.json();
      const description = data.choices?.[0]?.message?.content || "";
      console.log(`🖼 Vision analysis complete via ${model} (${description.length} chars)`);
      return res.json({ success: true, description, model });
    } catch (e) {
      console.error(`Vision model ${model} exception:`, e.message);
      continue;
    }
  }

  res.status(502).json({ error: "Vision analysis failed. Please try again." });
});

// Tells frontend which keys are configured
app.get("/api/keys", (req, res) => {
  res.json({
    groq: !!process.env.GROQ_API_KEY,
    finnhub: !!process.env.FINNHUB_API_KEY,
    gnews: !!process.env.GNEWS_API_KEY,
    nasa: !!process.env.NASA_API_KEY,
    serper: !!process.env.SERPER_API_KEY,
    bytez: !!process.env.BYTEZ_API_KEY,
    nvidia: !!process.env.NVIDIA_API_KEY,
  });
});

// Groq — LLM backbone for all debate agents
// Groq retires models over time; if the requested one is gone, fall back to a current one
const GROQ_FALLBACK_MODELS = [
  process.env.GROQ_MODEL,
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
].filter(Boolean);

const modelGone = (status, body) =>
  (status === 404 || status === 400) &&
  /model_not_found|model_decommissioned|does not exist|decommissioned/i.test(JSON.stringify(body || {}));

app.post("/api/chat", async (req, res) => {
  const key = process.env.GROQ_API_KEY;
  if (!key)
    return res.status(500).json({ error: "GROQ_API_KEY not set in .env" });
  // Reasoning models (gpt-oss, qwen3) spend hidden "thinking" tokens out of
  // max_tokens. With a small budget they can use it all up and return empty
  // content, so give them headroom and keep gpt-oss thinking short.
  const buildBody = (model) => {
    const body = { ...req.body, model };
    if (/gpt-oss|qwen3/.test(model)) {
      body.max_tokens = Math.max(body.max_tokens || 0, 8000);
      if (/gpt-oss/.test(model) && !body.reasoning_effort) body.reasoning_effort = "low";
    }
    return body;
  };
  const callGroq = async (model) => {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(buildBody(model)),
    });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  try {
    const candidates = [...new Set([req.body?.model, ...GROQ_FALLBACK_MODELS].filter(Boolean))];
    let last = null;
    for (const model of candidates) {
      last = await callGroq(model);
      if (!modelGone(last.status, last.data)) break;
      console.warn(`Groq model unavailable: ${model}, trying next`);
    }
    res.status(last.status).json(last.data);
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// Finnhub — stocks & forex
app.get("/api/finnhub/*", async (req, res) => {
  const key = process.env.FINNHUB_API_KEY;
  if (!key)
    return res.status(500).json({ error: "FINNHUB_API_KEY not set in .env" });
  const p = req.path.replace("/api/finnhub", "");
  const qs = new URLSearchParams(req.query).toString();
  try {
    const r = await fetch(
      `https://finnhub.io/api/v1${p}?${qs}&token=${key}`
    );
    res.status(r.status).json(await r.json());
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// GNews — live news headlines
app.get("/api/gnews", async (req, res) => {
  const key = process.env.GNEWS_API_KEY;
  if (!key)
    return res.status(500).json({ error: "GNEWS_API_KEY not set in .env" });
  const qs = new URLSearchParams(req.query).toString();
  try {
    const r = await fetch(
      `https://gnews.io/api/v4/search?${qs}&apikey=${key}`
    );
    res.status(r.status).json(await r.json());
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// NASA — APOD + Near Earth Objects
app.get("/api/nasa", async (req, res) => {
  const key = process.env.NASA_API_KEY || "DEMO_KEY";
  const { endpoint, ...rest } = req.query;
  const qs = new URLSearchParams({ ...rest, api_key: key }).toString();
  try {
    const r = await fetch(`https://api.nasa.gov/${endpoint}?${qs}`);
    res.status(r.status).json(await r.json());
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// Serper — General Web Search
app.post("/api/search", async (req, res) => {
  const key = process.env.SERPER_API_KEY;
  if (!key)
    return res.status(500).json({ error: "SERPER_API_KEY not set in .env" });
  try {
    const r = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify(req.body),
    });
    res.status(r.status).json(await r.json());
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// NEW ROUTES — Model Management
// ═══════════════════════════════════════════════════════════════════════════════

// Fetch available Groq models dynamically
app.get("/api/models", async (req, res) => {
  const key = process.env.GROQ_API_KEY;
  const models = [];

  // Fetch Groq models
  if (key) {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${key}` },
      });
      const data = await r.json();
      if (data.data) {
        const groqModels = data.data
          .filter(
            (m) =>
              m.id &&
              !m.id.includes("whisper") &&
              !m.id.includes("guard") &&
              !m.id.includes("tool") &&
              !m.id.includes("tts") &&
              !m.id.includes("vision") &&
              !m.id.includes("moderation") &&
              !m.id.includes("orpheus") &&
              !m.id.includes("safeguard") &&
              !m.id.includes("allam")
          )
          .map((m) => ({
            id: m.id,
            label: m.id,
            provider: "groq",
            owned_by: m.owned_by || "groq",
            context_window: m.context_window || null,
          }))
          .sort((a, b) => a.id.localeCompare(b.id));
        models.push(...groqModels);
      }
    } catch (e) {
      console.error("Failed to fetch Groq models:", e.message);
    }
  }

  // Add Bytez models
  if (process.env.BYTEZ_API_KEY) {
    models.push(...BYTEZ_MODELS);
  }

  res.json({ models, providers: {
    groq: !!key,
    bytez: !!process.env.BYTEZ_API_KEY,
  }});
});

// Bytez model inference
app.post("/api/bytez", async (req, res) => {
  const key = process.env.BYTEZ_API_KEY;
  if (!key)
    return res.status(500).json({ error: "BYTEZ_API_KEY not set in .env" });
  try {
    const { model, messages, prompt } = req.body;
    // Convert chat messages to a single prompt string for Bytez
    let input;
    if (messages && Array.isArray(messages)) {
      input = messages.map((m) => `${m.role}: ${m.content}`).join("\n");
    } else {
      input = prompt || "";
    }
    const result = await runModel(model, input, key);
    res.json(result);
  } catch (e) {
    const status = e.message.includes("rate") ? 429 : e.message.includes("auth") || e.message.includes("Invalid") ? 401 : 502;
    res.status(status).json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// NEW ROUTES — RAG Pipeline
// ═══════════════════════════════════════════════════════════════════════════════

// Upload and index a document
app.post("/api/rag/upload", upload.single("file"), async (req, res) => {
  if (!process.env.NVIDIA_API_KEY) {
    return res.status(500).json({
      error: "NVIDIA_API_KEY not set. Required for document embeddings.",
    });
  }
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }
  console.log(`\n📄 RAG Upload: ${req.file.originalname} (${req.file.mimetype}, ${(req.file.size / 1024).toFixed(1)}KB)`);
  console.log(`   Path: ${req.file.path}`);
  try {
    const result = await processDocument(
      req.file.path,
      req.file.mimetype,
      req.file.originalname
    );
    res.json({
      success: true,
      ...result,
      message: `Indexed ${result.chunks} chunks from "${result.fileName}"`,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Check RAG status
app.get("/api/rag/status", (req, res) => {
  res.json(getStoreStatus());
});

// Query RAG for relevant context
app.post("/api/rag/query", async (req, res) => {
  if (!process.env.NVIDIA_API_KEY) {
    return res.status(500).json({ error: "NVIDIA_API_KEY not set" });
  }
  try {
    const { query, topK } = req.body;
    if (!query) return res.status(400).json({ error: "Query is required" });
    const result = await retrieveContext(query, topK || 3);
    res.json(result || { context: null, sources: [], message: "No relevant context found" });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Clear RAG store
app.delete("/api/rag/clear", (req, res) => {
  clearStore();
  res.json({ success: true, message: "Document store cleared" });
});

// ═══════════════════════════════════════════════════════════════════════════════
// NEW ROUTES — Orchestration
// ═══════════════════════════════════════════════════════════════════════════════

// Get orchestration metadata (complexity, routing suggestion)
app.post("/api/orchestrate", (req, res) => {
  const { question, availableModels } = req.body;
  if (!question) return res.status(400).json({ error: "Question required" });

  const complexity = estimateComplexity(question);
  const recommended = routeToModel(
    null,
    complexity,
    availableModels || [{ id: "openai/gpt-oss-120b", provider: "groq" }]
  );

  res.json({ complexity, recommended });
});

// Compute weighted consensus from agent results
app.post("/api/consensus", (req, res) => {
  const { agentResults } = req.body;
  if (!agentResults)
    return res.status(400).json({ error: "agentResults required" });
  const consensus = computeWeightedConsensus(agentResults);
  res.json(consensus);
});

// ═══════════════════════════════════════════════════════════════════════════════
// SSE Streaming Endpoint for Debate Progress
// ═══════════════════════════════════════════════════════════════════════════════
app.get("/api/debate/stream", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
  });

  // Send keepalive every 15s
  const keepalive = setInterval(() => {
    res.write(": keepalive\n\n");
  }, 15000);

  req.on("close", () => {
    clearInterval(keepalive);
  });

  // Store the response object for external pushing
  // In practice, the client will use EventSource and the debate
  // controller will push events through this connection
  res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);
});

// ═══════════════════════════════════════════════════════════════════════════════
// CATCH-ALL — Serve frontend for any non-API route (SPA support)
// ═══════════════════════════════════════════════════════════════════════════════
if (fs.existsSync(distPath)) {
  app.get("*", (req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════════════════════════════════════════════
app.listen(PORT, "0.0.0.0", () => {
  console.log(`\n🚀 Debate Cascade  →  http://0.0.0.0:${PORT}`);
  console.log(`   Groq:    ${process.env.GROQ_API_KEY ? "✅ ready" : "❌ MISSING"}`);
  console.log(`   Bytez:   ${process.env.BYTEZ_API_KEY ? "✅ ready" : "❌ MISSING"}`);
  console.log(`   NVIDIA:  ${process.env.NVIDIA_API_KEY ? "✅ ready" : "❌ MISSING"}`);
  console.log(`   Finnhub: ${process.env.FINNHUB_API_KEY ? "✅ ready" : "❌ MISSING"}`);
  console.log(`   GNews:   ${process.env.GNEWS_API_KEY ? "✅ ready" : "❌ MISSING"}`);
  console.log(`   NASA:    ${process.env.NASA_API_KEY ? "✅ ready" : "❌ MISSING"}`);
  console.log(`   Serper:  ${process.env.SERPER_API_KEY ? "✅ ready" : "❌ MISSING"}`);
  console.log(``);
  startKeepAlive();
});

// ═══════════════════════════════════════════════════════════════════════════════
// KEEP-ALIVE — Render's free tier sleeps after 15 idle minutes (~50s cold start).
// Ping our own public URL every 5 minutes so it never goes idle. The request goes
// out through Render's proxy, so it counts as real traffic. /api/health also
// queries the database, which keeps the Supabase free project from pausing.
// Render sets RENDER_EXTERNAL_URL automatically; locally this does nothing.
// ═══════════════════════════════════════════════════════════════════════════════
function startKeepAlive() {
  const baseUrl = process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL;
  if (!baseUrl) return;

  const url = `${baseUrl.replace(/\/$/, "")}/api/health`;
  const INTERVAL_MS = 5 * 60 * 1000;

  const ping = async () => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) console.warn(`⏰ Keep-alive ping got HTTP ${r.status}`);
    } catch (e) {
      console.warn("⏰ Keep-alive ping failed:", e.message);
    }
  };

  setInterval(ping, INTERVAL_MS).unref();
  console.log(`   ⏰ Keep-alive: pinging ${url} every 5 min`);
}

export default app;
