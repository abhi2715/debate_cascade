// ═══════════════════════════════════════════════════════════════════════════════
// MODEL SELECTOR — Clean flat dropdown for all available models
// ═══════════════════════════════════════════════════════════════════════════════
import { useState, useEffect, useRef } from "react";

export default function ModelSelector({ selectedModel, onModelChange }) {
  const [models, setModels] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const dropRef = useRef(null);

  // Fetch available models on mount
  useEffect(() => {
    async function loadModels() {
      try {
        setLoading(true);
        const res = await fetch("/api/models");
        const data = await res.json();
        setModels(data.models || []);
      } catch (e) {
        console.error("Failed to load models:", e);
        setModels([
          { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B", provider: "groq" },
        ]);
      } finally {
        setLoading(false);
      }
    }
    loadModels();
  }, []);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropRef.current && !dropRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Pretty-format model name for display
  const formatName = (m) => {
    if (m.label && m.label !== m.id) return m.label;
    let name = m.id;
    // Clean up common patterns
    name = name.replace(/^meta-llama\//, "");
    name = name.replace(/^google\//, "");
    name = name.replace(/^openai-community\//, "");
    name = name.replace(/^deepseek-ai\//, "");
    name = name.replace(/^mistralai\//, "");
    return name;
  };

  const current = models.find((m) => m.id === selectedModel?.model) || {
    id: selectedModel?.model || "llama-3.3-70b-versatile",
    label: selectedModel?.model || "llama-3.3-70b-versatile",
    provider: selectedModel?.provider || "groq",
  };

  // Tiny colored dot for provider hint (no label)
  const providerDot = (provider) => {
    const color = provider === "bytez" ? "#1976d2" : "#E8925A";
    return (
      <div
        style={{
          width: 5, height: 5, borderRadius: "50%",
          background: color, flexShrink: 0,
          boxShadow: `0 0 4px ${color}88`,
        }}
      />
    );
  };

  return (
    <div ref={dropRef} style={{ position: "relative", display: "inline-block" }}>
      {/* Selected model button */}
      <button
        data-h
        onClick={() => setOpen((v) => !v)}
        disabled={loading}
        style={{
          background: "#ffffff",
          border: `1px solid ${open ? "#7C6FE044" : "#d1d5db"}`,
          borderRadius: 10,
          padding: "6px 12px",
          fontSize: "0.6rem",
          fontFamily: "'Inter', sans-serif",
          color: "#374151",
          display: "flex",
          alignItems: "center",
          gap: 6,
          transition: "all 0.2s",
          minWidth: 160,
          maxWidth: 220,
          boxShadow: open ? "0 4px 16px rgba(124,111,224,0.08)" : "none",
        }}
      >
        {providerDot(current.provider)}
        <span style={{ flex: 1, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {loading ? "Loading…" : formatName(current)}
        </span>
        <span style={{ fontSize: "0.5rem", color: "#9ca3af", transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "none" }}>
          ▾
        </span>
      </button>

      {/* Dropdown — flat list, no group headers */}
      {open && (
        <div
          style={{
            position: "absolute", top: "calc(100% + 4px)", left: 0,
            background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 12,
            boxShadow: "0 12px 40px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04)",
            zIndex: 1000, minWidth: 260, maxHeight: 340, overflowY: "auto",
            animation: "fadeUp 0.2s ease",
          }}
        >
          {models.length === 0 && (
            <div style={{ padding: 14, fontSize: "0.6rem", color: "#9ca3af", textAlign: "center", fontFamily: "'Inter', sans-serif" }}>
              No models available
            </div>
          )}

          {models.map((m) => (
            <button
              data-h
              key={`${m.provider}-${m.id}`}
              onClick={() => {
                onModelChange({ provider: m.provider, model: m.id });
                setOpen(false);
              }}
              style={{
                display: "flex", width: "100%", textAlign: "left",
                alignItems: "center", gap: 8,
                background: current.id === m.id ? "#f5f3ff" : "transparent",
                border: "none", padding: "9px 14px", fontSize: "0.62rem",
                fontFamily: "'Inter', sans-serif", color: "#374151",
                transition: "background 0.15s",
                borderLeft: current.id === m.id ? "3px solid #7C6FE0" : "3px solid transparent",
              }}
              onMouseEnter={(e) => { if (current.id !== m.id) e.currentTarget.style.background = "#f9fafb"; }}
              onMouseLeave={(e) => { if (current.id !== m.id) e.currentTarget.style.background = "transparent"; }}
            >
              {providerDot(m.provider)}
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {formatName(m)}
              </span>
              {m.context_window && (
                <span style={{ fontSize: "0.45rem", color: "#bbb", fontFamily: "'Inter', sans-serif", flexShrink: 0 }}>
                  {(m.context_window / 1000).toFixed(0)}K
                </span>
              )}
              {current.id === m.id && <span style={{ color: "#7C6FE0", fontSize: "0.7rem", flexShrink: 0 }}>✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
