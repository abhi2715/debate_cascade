// ═══════════════════════════════════════════════════════════════════════════════
// RAG SOURCES BADGE — Shows retrieved document sources in debate context
// ═══════════════════════════════════════════════════════════════════════════════

export default function RAGSourcesBadge({ sources, fileName }) {
  if (!sources || sources.length === 0) return null;

  return (
    <div
      style={{
        background: "#fafcfa",
        border: "1px solid #c8e6c955",
        borderRadius: 10,
        padding: "10px 14px",
        marginBottom: 12,
        animation: "fadeUp 0.3s ease",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginBottom: 8,
        }}
      >
        <span style={{ fontSize: "0.7rem" }}>📎</span>
        <span
          style={{
            fontSize: "0.5rem",
            color: "#4ECAA0",
            letterSpacing: "0.12em",
            fontFamily: "'Inter', sans-serif",
            fontWeight: 700,
          }}
        >
          GROUNDED IN DOCUMENT: {fileName || "uploaded file"}
        </span>
      </div>

      {sources.map((src, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
            marginBottom: 6,
            padding: "6px 10px",
            background: "#f0faf4",
            borderRadius: 8,
            borderLeft: "3px solid #4ECAA066",
          }}
        >
          <span
            style={{
              fontSize: "0.52rem",
              color: "#4ECAA0",
              fontWeight: 700,
              fontFamily: "'Inter', sans-serif",
              flexShrink: 0,
              marginTop: 2,
            }}
          >
            [{(src.score * 100).toFixed(0)}%]
          </span>
          <span
            style={{
              fontSize: "0.58rem",
              color: "#5a7a5a",
              fontFamily: "'Inter', sans-serif",
              lineHeight: 1.5,
            }}
          >
            {src.preview}
          </span>
        </div>
      ))}
    </div>
  );
}
