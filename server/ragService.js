// ═══════════════════════════════════════════════════════════════════════════════
// RAG SERVICE — Document parsing, chunking, and retrieval
// Uses LOCAL TF-IDF embeddings (instant, no API calls, no timeouts)
// ═══════════════════════════════════════════════════════════════════════════════
import fs from "fs";

// ─── PDF parse with fallback ──────────────────────────────────────────────────
let pdfParse = null;
try {
  const { createRequire } = await import("module");
  const require = createRequire(import.meta.url);
  pdfParse = require("pdf-parse");
  if (typeof pdfParse !== "function") pdfParse = null;
} catch {
  console.warn("⚠️  pdf-parse not available, PDF uploads disabled");
}

// ─── Stop Words (filtered out for better matching) ────────────────────────────
const STOP_WORDS = new Set([
  "a","an","the","and","or","but","in","on","at","to","for","of","with","by",
  "from","is","it","its","are","was","were","be","been","being","have","has",
  "had","do","does","did","will","would","could","should","may","might","shall",
  "can","not","no","nor","so","if","then","than","that","this","these","those",
  "he","she","they","we","you","i","me","my","your","his","her","our","their",
  "what","which","who","whom","when","where","why","how","all","each","every",
  "both","few","more","most","other","some","such","only","own","same","also",
  "just","about","above","after","again","any","because","before","between",
  "during","into","through","under","until","up","very","as","over","out",
]);

// ─── Tokenizer ────────────────────────────────────────────────────────────────
function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 1 && !STOP_WORDS.has(w));
}

// ─── TF-IDF Engine ────────────────────────────────────────────────────────────
class TfIdfEngine {
  constructor() {
    this.documents = [];    // [{text, tokens, tf}]
    this.idf = {};          // term → idf score
    this.vocab = new Set();
  }

  // Build index from chunks
  index(chunks) {
    this.documents = [];
    this.idf = {};
    this.vocab = new Set();

    // Tokenize all documents
    for (const chunk of chunks) {
      const tokens = tokenize(chunk);
      const tf = {};
      for (const t of tokens) {
        tf[t] = (tf[t] || 0) + 1;
        this.vocab.add(t);
      }
      // Normalize TF by document length
      const maxFreq = Math.max(...Object.values(tf), 1);
      for (const t in tf) tf[t] = tf[t] / maxFreq;
      this.documents.push({ text: chunk, tokens, tf });
    }

    // Compute IDF (Optimized O(N) instead of O(N*V))
    const N = this.documents.length;
    const docCounts = {};
    
    // Count document frequencies in a single pass
    for (const doc of this.documents) {
      for (const term in doc.tf) {
        docCounts[term] = (docCounts[term] || 0) + 1;
      }
    }

    // Calculate final IDF
    for (const term of this.vocab) {
      this.idf[term] = Math.log((N + 1) / ((docCounts[term] || 0) + 1)) + 1; // smoothed IDF
    }

    // Pre-compute doc vectors and norms so search is O(query length)
    for (const doc of this.documents) {
      doc.vec = this._tfidfVector(doc.tf);
      let norm = 0;
      for (const k in doc.vec) norm += doc.vec[k] * doc.vec[k];
      doc.norm = norm;
    }
  }

  // Get TF-IDF vector for a set of term frequencies
  _tfidfVector(tf) {
    const vec = {};
    for (const term in tf) {
      vec[term] = (tf[term] || 0) * (this.idf[term] || 0);
    }
    return vec;
  }

  // Cosine similarity between two sparse vectors
  _cosine(a, b, normB) {
    let dot = 0, normA = 0;
    
    // Calculate dot product and norm of query vector (a)
    for (const k in a) {
      const va = a[k];
      normA += va * va;
      if (b[k]) dot += va * b[k];
    }
    
    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  // Search for most relevant chunks
  search(query, topK = 5) {
    const queryTokens = tokenize(query);
    const queryTf = {};
    for (const t of queryTokens) {
      queryTf[t] = (queryTf[t] || 0) + 1;
    }
    const maxFreq = Math.max(...Object.values(queryTf), 1);
    for (const t in queryTf) queryTf[t] = queryTf[t] / maxFreq;

    const queryVec = this._tfidfVector(queryTf);

    // Also boost exact phrase matching
    const queryLower = query.toLowerCase();

    const scored = this.documents.map((doc, idx) => {
      let score = this._cosine(queryVec, doc.vec, doc.norm);

      // Bonus for exact substring matches
      if (doc.text.toLowerCase().includes(queryLower)) {
        score += 0.3;
      }

      // Bonus for keyword overlap
      const overlap = queryTokens.filter(t => doc.tf[t]).length;
      const overlapRatio = queryTokens.length > 0 ? overlap / queryTokens.length : 0;
      score += overlapRatio * 0.2;

      return { text: doc.text, chunkIndex: idx, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  }
}

// ─── Module State ─────────────────────────────────────────────────────────────
const engine = new TfIdfEngine();
let docMeta = { fileName: null, totalChunks: 0, uploadedAt: null };

// ─── Text Chunking with Overlap ───────────────────────────────────────────────
function chunkText(text, chunkSize = 200, overlap = 50) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  const words = cleaned.split(" ");
  const chunks = [];
  let i = 0;

  while (i < words.length) {
    const end = Math.min(i + chunkSize, words.length);
    const chunk = words.slice(i, end).join(" ");
    if (chunk.trim().length > 20) {
      chunks.push(chunk.trim());
    }
    i += Math.max(chunkSize - overlap, 1);
  }

  return chunks;
}

// ─── Process Uploaded Document (INSTANT — no API calls) ───────────────────────
export async function processDocument(filePath, mimeType, fileName) {
  let fullText = "";

  try {
    const isPdf = mimeType === "application/pdf" || filePath.endsWith(".pdf");
    if (isPdf) {
      if (!pdfParse) {
        try { fs.unlinkSync(filePath); } catch {}
        throw new Error("PDF parsing is not available. Please upload a .txt file instead.");
      }
      const dataBuffer = fs.readFileSync(filePath);
      const data = await pdfParse(dataBuffer);
      fullText = data.text;
    } else {
      fullText = fs.readFileSync(filePath, "utf-8");
    }
  } catch (e) {
    try { fs.unlinkSync(filePath); } catch {}
    throw new Error(`Failed to read file: ${e.message}`);
  }

  // Clean up temp file
  try { fs.unlinkSync(filePath); } catch {}

  if (!fullText || fullText.trim().length < 10) {
    throw new Error("Document appears to be empty or unreadable");
  }

  console.log(`📄 Processing "${fileName}": ${fullText.length} characters`);

  const chunks = chunkText(fullText, 200, 50);
  console.log(`   Split into ${chunks.length} chunks`);

  if (chunks.length === 0) throw new Error("Document produced no valid chunks");

  // Index with TF-IDF (instant, no API calls!)
  const startTime = Date.now();
  engine.index(chunks);
  const elapsed = Date.now() - startTime;

  docMeta = {
    fileName: fileName || "unknown",
    totalChunks: chunks.length,
    uploadedAt: new Date().toISOString(),
  };

  console.log(`   ✅ Indexed ${chunks.length} chunks in ${elapsed}ms (local TF-IDF)`);
  return { chunks: chunks.length, fileName: docMeta.fileName };
}

// ─── Retrieve Relevant Context ────────────────────────────────────────────────
export async function retrieveContext(query, topK = 5) {
  if (engine.documents.length === 0) return null;

  const results = engine.search(query, topK);

  // Filter to decent relevance
  const relevant = results.filter(r => r.score > 0.05);

  if (relevant.length === 0) {
    // Return top results anyway
    const fallback = results.slice(0, 2);
    if (fallback.length > 0) {
      return {
        context: fallback.map(r => r.text).join("\n\n---\n\n"),
        sources: fallback.map(r => ({
          chunkIndex: r.chunkIndex,
          score: +(r.score).toFixed(4),
          preview: r.text.slice(0, 150) + "…",
        })),
        fileName: docMeta.fileName,
        lowRelevance: true,
      };
    }
    return null;
  }

  return {
    context: relevant.map(r => r.text).join("\n\n---\n\n"),
    sources: relevant.map(r => ({
      chunkIndex: r.chunkIndex,
      score: +(r.score).toFixed(4),
      preview: r.text.slice(0, 150) + "…",
    })),
    fileName: docMeta.fileName,
  };
}

// ─── Store Management ─────────────────────────────────────────────────────────
export function clearStore() {
  engine.documents = [];
  engine.idf = {};
  engine.vocab = new Set();
  docMeta = { fileName: null, totalChunks: 0, uploadedAt: null };
}

export function getStoreStatus() {
  return {
    indexed: engine.documents.length > 0,
    chunks: engine.documents.length,
    ...docMeta,
  };
}
