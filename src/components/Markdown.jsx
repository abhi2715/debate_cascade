// ═══════════════════════════════════════════════════════════════════════════════
// MARKDOWN — Renders agent answers (headings, tables, lists, bold, code) safely
// ═══════════════════════════════════════════════════════════════════════════════
import { useMemo } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";

marked.setOptions({ gfm: true, breaks: true });

// Models sometimes double-escape newlines inside JSON strings ("\\n"), which
// would otherwise show up literally and break tables/headings.
function normalize(text) {
  let t = String(text);
  if (!t.includes("\n") && t.includes("\\n")) t = t.replace(/\\n/g, "\n");
  return t.replace(/\\t/g, "  ");
}

export default function Markdown({ text, size = "0.85rem", accent = "#7C6FE0" }) {
  const html = useMemo(() => {
    if (!text) return "";
    return DOMPurify.sanitize(marked.parse(normalize(text)));
  }, [text]);

  if (!html) return null;
  return (
    <div
      className="md-body"
      style={{ fontSize: size, "--md-accent": accent }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
