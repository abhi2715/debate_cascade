// ═══════════════════════════════════════════════════════════════════════════════
// IMAGE UPLOAD — Vision analysis via Groq Vision LLM
// Allows users to upload an image, analyze it with AI, and debate about it
// ═══════════════════════════════════════════════════════════════════════════════
import { useState, useRef } from "react";

export default function ImageUpload({ onImageContext, imageContext, showToast }) {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);
  const fileRef = useRef(null);

  const handleImage = async (file) => {
    if (!file || uploading) return;

    // Validate file type
    const allowed = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowed.includes(file.type)) {
      showToast("Unsupported image type. Use JPG, PNG, GIF, or WebP.", false);
      return;
    }

    // Validate file size (4MB max for Groq vision)
    if (file.size > 4 * 1024 * 1024) {
      showToast("Image too large. Max 4MB.", false);
      return;
    }

    // Convert to base64
    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = e.target.result;
      setPreview(base64);
      setUploading(true);

      try {
        const res = await fetch("/api/vision", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: base64 }),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Vision analysis failed");
        }

        onImageContext({
          description: data.description,
          model: data.model,
          preview: base64,
          fileName: file.name,
        });
        showToast(`🖼 Image analyzed via ${data.model}`);
      } catch (err) {
        showToast(err.message || "Image analysis failed", false);
        setPreview(null);
      } finally {
        setUploading(false);
        if (fileRef.current) fileRef.current.value = "";
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClear = () => {
    setPreview(null);
    onImageContext(null);
    if (fileRef.current) fileRef.current.value = "";
    showToast("Image cleared");
  };

  // When image is analyzed — show compact badge
  if (imageContext) {
    return (
      <div
        style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "5px 12px", background: "#EDE8F5",
          border: "1px solid #7C6FE044", borderRadius: 10,
          animation: "fadeUp 0.3s ease",
        }}
      >
        <img
          src={imageContext.preview}
          alt="uploaded"
          style={{
            width: 28, height: 28, borderRadius: 6,
            objectFit: "cover", border: "1px solid #7C6FE044",
          }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: "0.55rem", color: "#7C6FE0",
              fontFamily: "'Inter', sans-serif", fontWeight: 700,
              letterSpacing: "0.08em",
            }}
          >
            IMAGE ANALYZED · VISION MODE
          </div>
          <div
            style={{
              fontSize: "0.5rem", color: "#6b6a8a",
              fontFamily: "'Inter', sans-serif",
              whiteSpace: "nowrap", overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {imageContext.fileName} · {imageContext.model}
          </div>
        </div>
        <div
          style={{
            width: 6, height: 6, borderRadius: "50%",
            background: "#7C6FE0", boxShadow: "0 0 8px #7C6FE0",
            animation: "pulseGlow 1.5s ease infinite",
          }}
        />
        {/* Clear button */}
        <button
          data-h
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleClear(); }}
          title="Clear image"
          style={{
            background: "none", border: "1px solid #e5737344",
            color: "#e57373", borderRadius: 6, width: 22, height: 22,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "0.55rem", transition: "all 0.2s",
          }}
        >
          ✕
        </button>
      </div>
    );
  }

  // Default — upload button
  return (
    <div
      onClick={() => !uploading && fileRef.current?.click()}
      data-h
      style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "6px 14px",
        background: uploading ? "#EDE8F5" : "#fafafa",
        border: `1px dashed ${uploading ? "#7C6FE0" : "#d1d5db"}`,
        borderRadius: 10,
        transition: "all 0.25s",
        cursor: uploading ? "wait" : "pointer",
        opacity: uploading ? 0.6 : 1,
      }}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files[0];
          if (file) handleImage(file);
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
            Analyzing…
          </span>
        </>
      ) : (
        <>
          <span style={{ fontSize: "0.75rem" }}>🖼</span>
          <span
            style={{
              fontSize: "0.58rem", color: "#6b7280",
              fontFamily: "'Inter', sans-serif", fontWeight: 500,
            }}
          >
            Upload Image
          </span>
        </>
      )}
    </div>
  );
}
