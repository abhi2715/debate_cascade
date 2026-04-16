// ═══════════════════════════════════════════════════════════════════════════════
// ORCHESTRATOR — Advanced LLM Orchestration Layer
// MoE routing, role-based agents, weighted voting, conversation memory
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Role Weights for Weighted Voting ─────────────────────────────────────────
// Each agent role has a weight that influences the final consensus
const ROLE_WEIGHTS = {
  ALPHA: 0.3,   // Initial responder — baseline contribution
  VICTOR: 0.25, // Adversarial critic — challenges but may overcorrect
  TANGO: 0.45,  // Synthesis refiner — highest weight as final arbiter
};

// ─── Agent Memory (per-agent context window) ──────────────────────────────────
// Stores last N exchanges per agent for context continuity
const agentMemory = {
  ALPHA: [],
  VICTOR: [],
  TANGO: [],
};
const MAX_MEMORY = 3; // Keep last 3 exchanges per agent

// ─── MoE Router ───────────────────────────────────────────────────────────────
// Routes questions to optimal model based on question type and complexity
export function routeToModel(questionType, complexity, availableModels) {
  // Default Groq models by question complexity
  const groqModels = availableModels.filter((m) => m.provider === "groq");
  const bytezModels = availableModels.filter((m) => m.provider === "bytez");

  // Prefer larger models for complex questions
  if (complexity === "high" && groqModels.length > 0) {
    // Find the largest/most capable Groq model
    const preferred = groqModels.find(
      (m) =>
        m.id.includes("70b") ||
        m.id.includes("llama-3.3") ||
        m.id.includes("mixtral")
    );
    return preferred || groqModels[0];
  }

  // For simpler questions, smaller models work fine
  if (complexity === "low" && bytezModels.length > 0) {
    return bytezModels[0];
  }

  // Default: best available Groq model
  return groqModels[0] || bytezModels[0] || { id: "llama-3.3-70b-versatile", provider: "groq" };
}

// ─── Question Complexity Estimator ────────────────────────────────────────────
export function estimateComplexity(question) {
  const q = question.toLowerCase();
  const wordCount = q.split(/\s+/).length;

  let score = 0;

  // Length-based
  if (wordCount > 50) score += 2;
  else if (wordCount > 20) score += 1;

  // Complexity indicators
  if (/\b(compare|contrast|analyze|evaluate|implications|consequences)\b/.test(q)) score += 2;
  if (/\b(explain|why|how|mechanism|process)\b/.test(q)) score += 1;
  if (/\b(simple|what is|define|who is|when)\b/.test(q)) score -= 1;

  // Multi-part questions
  const questionMarks = (q.match(/\?/g) || []).length;
  if (questionMarks > 1) score += 1;

  if (score >= 3) return "high";
  if (score >= 1) return "medium";
  return "low";
}

// ─── Weighted Voting ──────────────────────────────────────────────────────────
// Computes weighted consensus score from all agent responses
export function computeWeightedConsensus(agentResults) {
  if (!agentResults || agentResults.length === 0) return null;

  let totalWeight = 0;
  let weightedConfidence = 0;
  const claims = new Map(); // Track claim frequency

  for (const result of agentResults) {
    const weight = ROLE_WEIGHTS[result.agent] || 0.33;
    const confidence = result.confidence || 0.5;

    weightedConfidence += confidence * weight;
    totalWeight += weight;

    // Aggregate key claims for consensus tracking
    const agentClaims = result.key_claims || [];
    for (const claim of agentClaims) {
      const normalized = claim.toLowerCase().trim();
      if (!claims.has(normalized)) {
        claims.set(normalized, { text: claim, supportCount: 0, totalWeight: 0 });
      }
      const entry = claims.get(normalized);
      entry.supportCount++;
      entry.totalWeight += weight;
    }
  }

  const consensusConfidence = totalWeight > 0 ? weightedConfidence / totalWeight : 0.5;

  // Find consensus claims (supported by 2+ agents)
  const consensusClaims = [...claims.values()]
    .filter((c) => c.supportCount >= 2)
    .sort((a, b) => b.totalWeight - a.totalWeight)
    .map((c) => c.text);

  return {
    confidence: +consensusConfidence.toFixed(4),
    consensusClaims,
    agentWeights: agentResults.map((r) => ({
      agent: r.agent,
      weight: ROLE_WEIGHTS[r.agent] || 0.33,
      confidence: r.confidence || 0.5,
      weightedScore: +((r.confidence || 0.5) * (ROLE_WEIGHTS[r.agent] || 0.33)).toFixed(4),
    })),
  };
}

// ─── Agent Memory Management ──────────────────────────────────────────────────
export function addToMemory(agentId, exchange) {
  if (!agentMemory[agentId]) agentMemory[agentId] = [];
  agentMemory[agentId].push({
    question: exchange.question,
    answerSummary: (exchange.answer || "").slice(0, 300),
    confidence: exchange.confidence,
    timestamp: Date.now(),
  });
  // Keep only last N exchanges
  if (agentMemory[agentId].length > MAX_MEMORY) {
    agentMemory[agentId] = agentMemory[agentId].slice(-MAX_MEMORY);
  }
}

export function getMemoryContext(agentId) {
  const mem = agentMemory[agentId] || [];
  if (mem.length === 0) return "";
  return `\n\n--- YOUR PREVIOUS EXCHANGES (memory) ---\n${mem
    .map(
      (m, i) =>
        `[${i + 1}] Q: ${m.question.slice(0, 100)}… → A: ${m.answerSummary.slice(0, 150)}… (conf: ${((m.confidence || 0.5) * 100).toFixed(0)}%)`
    )
    .join("\n")}\n---\nUse this memory context to maintain consistency and build on previous insights.\n`;
}

export function clearMemory() {
  for (const key of Object.keys(agentMemory)) {
    agentMemory[key] = [];
  }
}

// ─── Fact-Checker Role Enhancement ────────────────────────────────────────────
// Adds fact-checking instructions to agent prompts when RAG context is available
export function buildFactCheckerPrompt(ragContext, agentId) {
  if (!ragContext) return "";
  return `\n\n--- FACT-CHECKER DIRECTIVE (STRICT GROUNDING) ---
You have been provided with retrieved document context below. You MUST:
1. ONLY make claims that are directly supported by the retrieved context
2. Quote or paraphrase specific passages when making factual claims
3. If the context doesn't contain relevant information, explicitly state "The provided documents do not contain information about this"
4. DO NOT hallucinate or invent facts beyond what the documents state

RETRIEVED CONTEXT:
${ragContext}
--- END RETRIEVED CONTEXT ---\n`;
}

// ─── Fallback Chain ───────────────────────────────────────────────────────────
// Returns ordered list of models to try if primary fails
export function getFallbackChain(primaryModel) {
  const chain = [];

  // Primary model first
  chain.push(primaryModel);

  // Groq fallbacks
  if (primaryModel.provider === "groq") {
    if (!primaryModel.id.includes("llama-3.3-70b")) {
      chain.push({ id: "llama-3.3-70b-versatile", provider: "groq" });
    }
    if (!primaryModel.id.includes("llama-3.1-8b")) {
      chain.push({ id: "llama-3.1-8b-instant", provider: "groq" });
    }
    if (!primaryModel.id.includes("gemma2")) {
      chain.push({ id: "gemma2-9b-it", provider: "groq" });
    }
  }

  // Bytez as last resort
  chain.push({ id: "openai-community/gpt2", provider: "bytez" });

  return chain;
}
