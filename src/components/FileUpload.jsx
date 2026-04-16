// ═══════════════════════════════════════════════════════════════════════════════
// FILE UPLOAD — RAG document upload (PDF/TXT) with drag & drop
// Fixed: re-upload after clear, proper state reset
// ═══════════════════════════════════════════════════════════════════════════════
import { useState, useRef } from "react";

export default function FileUpload({ ragStatus, onStatusChange, showToast }) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(null);

  const handleUpload = async (file) => {
    if (!file || uploading) return;

    // Validate file type
    const allowed = [".pdf", ".txt", ".md", ".csv"];
    const ext = "." + file.name.split(".").pop().toLowerCase();
    if (!allowed.includes(ext)) {
      showToast(`Unsupported file type: ${ext}. Use PDF or TXT.`, false);
      return;
    }

    // Validate file size (20MB max)
    if (file.size > 20 * 1024 * 1024) {
      showToast("File too large. Max 20MB.", false);
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/rag/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Upload failed");
      }

      showToast(`📄 ${data.message}`);
      // Force refresh RAG status
      await onStatusChange();
    } catch (e) {
      showToast(e.message || "Upload failed", false);
    } finally {
      setUploading(false);
      // Reset file input so same file can be re-uploaded
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleClear = async () => {
    try {
      const res = await fetch("/api/rag/clear", { method: "DELETE" });
      if (!res.ok) throw new Error("Clear failed");
      showToast("Documents cleared");
      // Reset file input
      if (fileRef.current) fileRef.current.value = "";
      // Force refresh RAG status
      await onStatusChange();
    } catch (e) {
      showToast("Failed to clear documents", false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleUpload(file);
  };

  // Compact inline version when documents are loaded
  if (ragStatus?.indexed) {
    return (
      <div
        style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "5px 12px", background: "#f0faf4",
          border: "1px solid #4ECAA044", borderRadius: 10,
          animation: "fadeUp 0.3s ease",
        }}
      >
        <span style={{ fontSize: "0.7rem" }}>📄</span>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: "0.55rem", color: "#4ECAA0",
              fontFamily: "'Inter', sans-serif", fontWeight: 700,
              letterSpacing: "0.08em",
            }}
          >
            RAG ACTIVE · DOCUMENT-ONLY MODE
          </div>
          <div
            style={{
              fontSize: "0.5rem", color: "#6b8a6b",
              fontFamily: "'Inter', sans-serif",
            }}
          >
            {ragStatus.fileName} · {ragStatus.chunks} chunks
          </div>
        </div>
        <div
          style={{
            width: 6, height: 6, borderRadius: "50%",
            background: "#4ECAA0", boxShadow: "0 0 8px #4ECAA0",
            animation: "pulseGlow 1.5s ease infinite",
          }}
        />
        {/* Replace button — upload new doc */}
        <button
          data-h
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); fileRef.current?.click(); }}
          title="Replace document"
          style={{
            background: "none", border: "1px solid #4ECAA044",
            color: "#4ECAA0", borderRadius: 6, width: 22, height: 22,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "0.55rem", transition: "all 0.2s",
          }}
        >
          ↺
        </button>
        {/* Clear button */}
        <button
          data-h
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClear(); }}
          title="Clear documents"
          style={{
            background: "none", border: "1px solid #e5737344",
            color: "#e57373", borderRadius: 6, width: 22, height: 22,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "0.55rem", transition: "all 0.2s",
          }}
        >
          ✕
        </button>
        {/* Hidden file input always available for re-upload */}
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.txt,.md,.csv"
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files[0];
            if (file) handleUpload(file);
          }}
        />
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onClick={() => !uploading && fileRef.current?.click()}
      data-h
      style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "6px 14px",
        background: dragOver ? "#e8e0f5" : "#fafafa",
        border: `1px dashed ${dragOver ? "#7C6FE0" : "#d1d5db"}`,
        borderRadius: 10,
        transition: "all 0.25s",
        cursor: uploading ? "wait" : "pointer",
        opacity: uploading ? 0.6 : 1,
      }}
    >
      <input
        ref={fileRef}
        type="file"
        accept=".pdf,.txt,.md,.csv"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files[0];
          if (file) handleUpload(file);
        }}
      />
      {uploading ? (
        <>
          <div
            style={{
              width: 14, height: 14,
              border: "2px solid #7C6FE044",
              borderTopColor: "#7C6FE0",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <span
            style={{
              fontSize: "0.58rem", color: "#7C6FE0",
              fontFamily: "'Inter', sans-serif", fontWeight: 600,
            }}
          >
            Indexing…
          </span>
        </>
      ) : (
        <>
          <span style={{ fontSize: "0.75rem" }}>📎</span>
          <span
            style={{
              fontSize: "0.58rem", color: "#6b7280",
              fontFamily: "'Inter', sans-serif", fontWeight: 500,
            }}
          >
            Upload PDF/TXT for RAG
          </span>
        </>
      )}
    </div>
  );
}
