// ═══════════════════════════════════════════════════════════════════════════════
// FINAL ANSWER — Pinned consensus card displayed at the TOP
// ═══════════════════════════════════════════════════════════════════════════════
import { useState } from "react";
import { AGENTS } from "../lib/agentConfig.js";

function MD({ text, size = "0.88rem" }) {
  if (!text) return null;
  const html = text
    .replace(/\*\*(.+?)\*\*/g, "<strong style='color:#1a2a1a'>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(
      /`([^`]+)`/g,
      '<code style="background:#e8f5e9;padding:2px 7px;border-radius:4px;font-size:0.8em;color:#4ECAA0;font-family:\'Inter\',sans-serif">$1</code>'
    )
    .replace(/\n/g, "<br/>");
  return (
    <span
      style={{ fontSize: size, lineHeight: 1.85, fontFamily: "'Inter', sans-serif" }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function Bar({ v, color, delay = 0 }) {
  const [w, setW] = useState(0);
  setTimeout(() => setW(v * 100), delay + 150);
  return (
    <div style={{ background: "#e8ede8", borderRadius: 3, height: 4, overflow: "hidden" }}>
      <div
        style={{
          width: `${w}%`, height: "100%", background: color, borderRadius: 3,
          transition: "width 1s cubic-bezier(0.4,0,0.2,1)",
          boxShadow: `0 0 8px ${color}88`,
        }}
      />
    </div>
  );
}

function Badge({ d, size = "md" }) {
  const C =
    {
      ACCEPT: { bg: "#e8f5e9", bd: "#4ECAA0", tx: "#2d8a6e", lbl: "✓ ACCEPT" },
      ABSTAIN: { bg: "#fff3e0", bd: "#E8925A", tx: "#b36b2c", lbl: "⊘ ABSTAIN" },
      CONTINUE: { bg: "#e3f2fd", bd: "#64b5f6", tx: "#1976d2", lbl: "↻ CONTINUE" },
    }[d] || { bg: "#f5f5f5", bd: "#bdbdbd", tx: "#757575", lbl: d || "—" };
  return (
    <span
      style={{
        background: C.bg, border: `1px solid ${C.bd}`, color: C.tx,
        padding: size === "sm" ? "2px 8px" : "4px 14px", borderRadius: 8,
        fontSize: size === "sm" ? "0.58rem" : "0.68rem",
        fontWeight: 700, letterSpacing: "0.07em", fontFamily: "'Inter', sans-serif",
        boxShadow: `0 2px 8px ${C.bd}22`,
      }}
    >
      {C.lbl}
    </span>
  );
}

export default function FinalAnswer({
  answer, decision, uncertainty, ragSources, onCopy, onExport, active,
}) {
  if (!answer) return null;

  const unc = uncertainty || 0;

  return (
    <div
      className="final-answer-card"
      style={{
        background: "linear-gradient(135deg, #f0faf4 0%, #e8f5e9 50%, #f0faf4 100%)",
        border: "1px solid #4ECAA044",
        borderRadius: 18,
        padding: "24px 26px",
        marginBottom: 24,
        animation: "slideDown 0.6s cubic-bezier(0.34, 1.2, 0.64, 1)",
        boxShadow: "0 8px 40px rgba(78, 202, 160, 0.08), 0 1px 3px rgba(0,0,0,0.04)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Decorative top accent */}
      <div
        style={{
          position: "absolute", top: 0, left: 0, right: 0, height: 3,
          background: "linear-gradient(90deg, #4ECAA0, #7C6FE0, #E8925A)",
          borderRadius: "18px 18px 0 0",
        }}
      />

      {/* Header */}
      <div
        style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          marginBottom: 18, flexWrap: "wrap", gap: 8, marginTop: 4,
        }}
      >
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div
            style={{
              width: 10, height: 10, borderRadius: "50%", background: "#4ECAA0",
              boxShadow: "0 0 12px #4ECAA0", animation: "pulseGlow 2s ease infinite",
            }}
          />
          <span
            style={{
              fontSize: "0.6rem", color: "#4ECAA0", letterSpacing: "0.18em",
              fontFamily: "'Inter', sans-serif", fontWeight: 700, textTransform: "uppercase",
            }}
          >
            ★ Final Consensus · Agent-Tango
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {decision && <Badge d={decision} />}
          <button
            data-h onClick={() => {
              const text = `🧠 Debate Cascade Consensus:\n\n${answer}\n\n[Status: ${decision}]`;
              navigator.clipboard.writeText(text);
              alert("Debate copied to clipboard for sharing!");
            }}
            style={{
              background: "#ffffff", border: "1px solid #c8e6c9", color: "#4ECAA0",
              borderRadius: 8, padding: "5px 14px", fontSize: "0.6rem",
              fontFamily: "'Inter', sans-serif", fontWeight: 600, transition: "all 0.2s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "#e8f5e9";
              e.currentTarget.style.borderColor = "#4ECAA0";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "#ffffff";
              e.currentTarget.style.borderColor = "#c8e6c9";
            }}
          >
            ↗ Share
          </button>
          <button
            data-h onClick={onCopy}
            style={{
              background: "#ffffff", border: "1px solid #c8e6c9", color: "#4ECAA0",
              borderRadius: 8, padding: "5px 14px", fontSize: "0.6rem",
              fontFamily: "'Inter', sans-serif", fontWeight: 600, transition: "all 0.2s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "#e8f5e9";
              e.currentTarget.style.borderColor = "#4ECAA0";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "#ffffff";
              e.currentTarget.style.borderColor = "#c8e6c9";
            }}
          >
            ⎘ Copy
          </button>
          {active && (
            <button
              data-h onClick={onExport}
              style={{
                background: "#ffffff", border: "1px solid #c8e6c9", color: "#4ECAA0",
                borderRadius: 8, padding: "5px 14px", fontSize: "0.6rem",
                fontFamily: "'Inter', sans-serif", fontWeight: 600, transition: "all 0.2s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "#e8f5e9";
                e.currentTarget.style.borderColor = "#4ECAA0";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "#ffffff";
                e.currentTarget.style.borderColor = "#c8e6c9";
              }}
            >
              ↧ Export
            </button>
          )}
        </div>
      </div>

      {/* Answer Content */}
      <div style={{ color: "#1a2a1a", lineHeight: 1.9, marginBottom: 18 }}>
        <MD text={answer} size="0.93rem" />
      </div>

      {/* RAG Sources */}
      {ragSources && ragSources.length > 0 && (
        <div
          style={{
            background: "#ffffff", border: "1px solid #c8e6c9", borderRadius: 12,
            padding: "12px 16px", marginBottom: 16,
          }}
        >
          <div
            style={{
              fontSize: "0.52rem", color: "#4ECAA0", letterSpacing: "0.15em",
              fontFamily: "'Inter', sans-serif", fontWeight: 700, marginBottom: 8,
            }}
          >
            📎 GROUNDED IN {ragSources.length} SOURCE{ragSources.length > 1 ? "S" : ""}
          </div>
          {ragSources.map((src, i) => (
            <div
              key={i}
              style={{
                fontSize: "0.65rem", color: "#5a7a5a", fontFamily: "'Inter', sans-serif",
                marginBottom: 4, padding: "4px 8px", background: "#f0faf4",
                borderRadius: 6, borderLeft: "3px solid #4ECAA066",
              }}
            >
              <span style={{ color: "#4ECAA0", fontWeight: 700, marginRight: 6 }}>
                [{(src.score * 100).toFixed(0)}%]
              </span>
              {src.preview}
            </div>
          ))}
        </div>
      )}

      {/* Uncertainty Bar */}
      <div
        style={{
          paddingTop: 16, borderTop: "1px solid #c8e6c955",
          display: "grid", gridTemplateColumns: "1fr auto", gap: 20, alignItems: "center",
        }}
      >
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 7 }}>
            <span style={{ fontSize: "0.52rem", color: "#7a9a7a", fontFamily: "'Inter', sans-serif" }}>
              AGGREGATE UNCERTAINTY
            </span>
            <span
              style={{
                fontSize: "0.6rem", fontWeight: 700, fontFamily: "'Inter', sans-serif",
                color: unc > 0.5 ? "#e57373" : unc > 0.25 ? "#E8925A" : "#4ECAA0",
              }}
            >
              {(unc * 100).toFixed(1)}%
            </span>
          </div>
          <Bar
            v={unc}
            color={unc > 0.5 ? "#e57373" : unc > 0.25 ? "#E8925A" : "#4ECAA0"}
          />
          <div
            style={{
              fontSize: "0.5rem", color: "#9ab89a", marginTop: 5,
              fontFamily: "'Inter', sans-serif",
            }}
          >
            U = 0.4·entropy + 0.6·(1−avg_confidence)
          </div>
        </div>
        <div
          style={{
            textAlign: "center", padding: "10px 18px",
            background: unc > 0.5 ? "#fce4ec" : unc > 0.25 ? "#fff3e0" : "#e8f5e9",
            borderRadius: 12,
            border: `1px solid ${unc > 0.5 ? "#e5737333" : unc > 0.25 ? "#E8925A33" : "#4ECAA033"}`,
          }}
        >
          <div
            style={{
              fontSize: "0.5rem", color: "#7a9a7a", fontFamily: "'Inter', sans-serif",
              marginBottom: 4,
            }}
          >
            VERDICT
          </div>
          <Badge d={decision} />
        </div>
      </div>
    </div>
  );
}
