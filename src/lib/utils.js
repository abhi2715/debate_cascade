// ═══════════════════════════════════════════════════════════════════════════════
// UTILITIES — Shared helper functions extracted from App.jsx
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ID Generation ────────────────────────────────────────────────────────────
export const uid = () => Math.random().toString(36).slice(2, 10);

// ─── Time Formatting ──────────────────────────────────────────────────────────
export const nowStr = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const datStr = () =>
  new Date().toLocaleDateString([], { month: "short", day: "numeric" });

// ─── JSON Parser (robust) ─────────────────────────────────────────────────────
// Handles malformed JSON from LLM outputs gracefully
export function safeParseAgentJSON(raw) {
  const sanitize = (obj) => {
    if (!obj || typeof obj !== "object") return null;
    return {
      reasoning:
        typeof obj.reasoning === "string"
          ? obj.reasoning
          : obj.reasoning
            ? JSON.stringify(obj.reasoning)
            : raw.slice(0, 400),
      answer:
        typeof obj.answer === "string"
          ? obj.answer
          : obj.answer
            ? JSON.stringify(obj.answer)
            : raw.slice(0, 400),
      confidence:
        typeof obj.confidence === "number"
          ? obj.confidence
          : parseFloat(obj.confidence) || 0.6,
      recommendation:
        typeof obj.recommendation === "string"
          ? obj.recommendation
          : "CONTINUE",
      key_claims: Array.isArray(obj.key_claims)
        ? obj.key_claims.map((e) =>
            typeof e === "string" ? e : JSON.stringify(e)
          )
        : [],
      critiques_of_alpha: Array.isArray(obj.critiques_of_alpha)
        ? obj.critiques_of_alpha.map((e) =>
            typeof e === "string" ? e : JSON.stringify(e)
          )
        : [],
      agreements_with_alpha: Array.isArray(obj.agreements_with_alpha)
        ? obj.agreements_with_alpha.map((e) =>
            typeof e === "string" ? e : JSON.stringify(e)
          )
        : [],
      synthesis_notes:
        typeof obj.synthesis_notes === "string"
          ? obj.synthesis_notes
          : obj.synthesis_notes
            ? JSON.stringify(obj.synthesis_notes)
            : undefined,
    };
  };

  // Try direct parse
  try {
    const p = JSON.parse(raw);
    if (p) return sanitize(p);
  } catch {}

  // Try extracting JSON object
  const start = raw.indexOf("{");
  if (start !== -1) {
    let depth = 0,
      inStr = false,
      escape = false;
    for (let i = start; i < raw.length; i++) {
      const ch = raw[i];
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === "\\" && inStr) {
        escape = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;
      if (ch === "{") depth++;
      if (ch === "}") {
        depth--;
        if (depth === 0) {
          try {
            const p = JSON.parse(raw.slice(start, i + 1));
            if (p) return sanitize(p);
          } catch {}
          break;
        }
      }
    }
  }

  // Fallback: regex extraction
  const get = (k) => {
    const m = raw.match(new RegExp(`"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
    return m?.[1] || "";
  };
  const getN = (k, d) => {
    const m = raw.match(new RegExp(`"${k}"\\s*:\\s*([0-9.]+)`));
    return m ? parseFloat(m[1]) : d;
  };
  const getA = (k) => {
    const m = raw.match(new RegExp(`"${k}"\\s*:\\s*\\[(.*?)\\]`, "s"));
    if (!m) return [];
    return [...m[1].matchAll(/"((?:[^"\\\\]|\\\\.)*)"/g)].map((x) => x[1]);
  };

  return sanitize({
    reasoning: get("reasoning"),
    answer: get("answer"),
    confidence: getN("confidence", 0.6),
    recommendation: get("recommendation"),
    key_claims: getA("key_claims"),
    critiques_of_alpha: getA("critiques_of_alpha"),
    agreements_with_alpha: getA("agreements_with_alpha"),
    synthesis_notes: get("synthesis_notes"),
  });
}

// ─── Uncertainty Computation ──────────────────────────────────────────────────
export function computeUncertainty(confs) {
  const avg = confs.reduce((a, b) => a + b, 0) / confs.length;
  const variance = confs.reduce((s, c) => s + (c - avg) ** 2, 0) / confs.length;
  return +(0.4 * Math.min(variance * 4, 1) + 0.6 * (1 - avg)).toFixed(4);
}

export function computeDecision(u, confs) {
  if (u < 0.25 && Math.min(...confs) > 0.65) return "ACCEPT";
  if (u > 0.55 || Math.min(...confs) < 0.35) return "ABSTAIN";
  return "CONTINUE";
}

// ─── Export Debate Transcript ─────────────────────────────────────────────────
export function exportDebate(item, AGENTS) {
  const sep = "=".repeat(60);
  const lines = [
    `DEBATE TRANSCRIPT — ${item.date} ${item.timestamp}`,
    sep,
    `QUESTION: ${item.question}`,
    `DATA SOURCE: ${item.liveType || "none"}`,
    `MODEL: ${item.model || "default"}`,
    "",
    ...(item.trace || []).flatMap((step) => {
      const ag = AGENTS[step.agent];
      return [
        `--- ${ag.callsign} (${ag.role}) ---`,
        `Confidence: ${((step.confidence || 0) * 100).toFixed(0)}%`,
        `Recommendation: ${step.recommendation}`,
        "",
        "ANSWER:",
        step.answer || "",
        "",
        "REASONING:",
        step.reasoning || "",
        "",
      ];
    }),
    sep,
    `FINAL DECISION: ${item.decision}`,
    `UNCERTAINTY: ${((item.uncertainty || 0) * 100).toFixed(1)}%`,
    "",
    "FINAL ANSWER:",
    item.answer || "",
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `debate-${item.id}.txt`;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}
