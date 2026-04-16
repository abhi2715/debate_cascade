// ═══════════════════════════════════════════════════════════════════════════════
// BYTEZ SERVICE — Multi-model inference via Bytez SDK
// Supports: Gemma 4 E4B-IT, GPT-2, DeepSeek R1
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Available Bytez Models ───────────────────────────────────────────────────
export const BYTEZ_MODELS = [
  {
    id: "google/gemma-4-E4B-it",
    label: "Gemma 4 E4B-IT",
    provider: "bytez",
    description: "Google's efficient instruction-tuned model",
  },
  {
    id: "openai-community/gpt2",
    label: "GPT-2",
    provider: "bytez",
    description: "OpenAI's classic language model",
  },
  {
    id: "deepseek-ai/DeepSeek-R1",
    label: "DeepSeek R1",
    provider: "bytez",
    description: "DeepSeek's reasoning-focused model",
  },
];

// ─── Run Model Abstraction ────────────────────────────────────────────────────
// Unified interface for running any Bytez model
export async function runModel(modelName, input, apiKey) {
  if (!apiKey) throw new Error("BYTEZ_API_KEY not configured");

  // Dynamic import to handle if bytez.js isn't installed
  let Bytez;
  try {
    const mod = await import("bytez.js");
    Bytez = mod.default || mod;
  } catch (e) {
    throw new Error("bytez.js SDK not installed. Run: npm install bytez.js");
  }

  const sdk = new Bytez(apiKey);
  const model = sdk.model(modelName);

  // Format input based on model type
  let formattedInput;
  if (Array.isArray(input)) {
    // Chat format — array of {role, content} messages
    formattedInput = input;
  } else if (typeof input === "string") {
    // Simple text input
    formattedInput = input;
  } else {
    formattedInput = input;
  }

  try {
    const { error, output } = await model.run(formattedInput, {
      max_new_tokens: 2000,
      temperature: 0.7,
    });

    if (error) throw new Error(`Bytez model error: ${error}`);

    // Normalize output format
    let text = "";
    if (typeof output === "string") {
      text = output;
    } else if (Array.isArray(output)) {
      // Some models return array of generated texts
      text = output.map((o) => (typeof o === "string" ? o : o.generated_text || JSON.stringify(o))).join("");
    } else if (output?.generated_text) {
      text = output.generated_text;
    } else if (output?.choices) {
      text = output.choices[0]?.message?.content || output.choices[0]?.text || "";
    } else {
      text = JSON.stringify(output);
    }

    return {
      text,
      model: modelName,
      provider: "bytez",
    };
  } catch (e) {
    // Provide clear error messages
    if (e.message.includes("401") || e.message.includes("auth")) {
      throw new Error("Invalid Bytez API key");
    }
    if (e.message.includes("429") || e.message.includes("rate")) {
      throw new Error("Bytez rate limit hit. Wait a moment.");
    }
    throw e;
  }
}

// ─── Check if model is available ──────────────────────────────────────────────
export function isBytezModel(modelId) {
  return BYTEZ_MODELS.some((m) => m.id === modelId);
}

// ─── Get model info ───────────────────────────────────────────────────────────
export function getBytezModelInfo(modelId) {
  return BYTEZ_MODELS.find((m) => m.id === modelId) || null;
}
