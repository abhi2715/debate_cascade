import { useState, useEffect, useRef, useCallback } from "react";
import "./index.css";

// ─── Imports from extracted modules ───────────────────────────────────────────
import { AGENTS, SUGGESTIONS, TYPE_COLORS, TYPE_ICONS, buildPrompt } from "./lib/agentConfig.js";
import { classifyQuestion, fetchLiveData } from "./lib/dataFetchers.js";
import { uid, nowStr, datStr, safeParseAgentJSON, computeUncertainty, computeDecision, exportDebate } from "./lib/utils.js";

// ─── Component imports ───────────────────────────────────────────────────────
import FinalAnswer from "./components/FinalAnswer.jsx";
import ModelSelector from "./components/ModelSelector.jsx";
import FileUpload from "./components/FileUpload.jsx";
import ImageUpload from "./components/ImageUpload.jsx";
import RAGSourcesBadge from "./components/RAGSourcesBadge.jsx";
import Auth from "./components/Auth.jsx";

// ─── Responsive Hook ─────────────────────────────────────────────────────────
function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth <= breakpoint);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const handler = (e) => setIsMobile(e.matches);
    mq.addEventListener("change", handler);
    setIsMobile(mq.matches);
    return () => mq.removeEventListener("change", handler);
  }, [breakpoint]);
  return isMobile;
}
function useIsTablet() {
  const [isTablet, setIsTablet] = useState(() => typeof window !== "undefined" && window.innerWidth <= 1024);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1024px)");
    const handler = (e) => setIsTablet(e.matches);
    mq.addEventListener("change", handler);
    setIsTablet(mq.matches);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isTablet;
}
function useIsTouchDevice() {
  const [isTouch, setIsTouch] = useState(() => typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0));
  useEffect(() => {
    setIsTouch("ontouchstart" in window || navigator.maxTouchPoints > 0);
  }, []);
  return isTouch;
}

// ─── Markdown Renderer ───────────────────────────────────────────────────────
function MD({ text, size = "0.82rem" }) {
  if (!text) return null;
  const html = text
    .replace(/\*\*(.+?)\*\*/g, "<strong style='color:#1a1a2e'>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code style="background:#f3f4f6;padding:2px 7px;border-radius:4px;font-size:0.8em;color:#7C6FE0;font-family:\'Inter\',sans-serif">$1</code>')
    .replace(/\n/g, "<br/>");
  return <span style={{ fontSize: size, lineHeight: 1.85, fontFamily: "'Inter', sans-serif" }} dangerouslySetInnerHTML={{ __html: html }} />;
}

// ─── Custom Cursor (hidden on touch devices) ─────────────────────────────────
function CursorGlow() {
  const isTouch = useIsTouchDevice();
  const dotRef = useRef(null), auraRef = useRef(null), trailRef = useRef(null);
  const mouse = useRef({ x: -400, y: -400 }), smooth = useRef({ x: -400, y: -400 }), trail = useRef({ x: -400, y: -400 });
  const raf = useRef();
  const [clicking, setClicking] = useState(false);
  const [hovering, setHovering] = useState(false);
  useEffect(() => {
    if (isTouch) return;
    const onMove = (e) => { mouse.current = { x: e.clientX, y: e.clientY }; const el = document.elementFromPoint(e.clientX, e.clientY); setHovering(!!(el && (el.tagName === "BUTTON" || el.closest("button") || el.tagName === "TEXTAREA" || el.closest("[data-h]")))); };
    const onDown = () => setClicking(true), onUp = () => setClicking(false);
    window.addEventListener("mousemove", onMove); window.addEventListener("mousedown", onDown); window.addEventListener("mouseup", onUp);
    const tick = () => { smooth.current.x += (mouse.current.x - smooth.current.x) * 0.1; smooth.current.y += (mouse.current.y - smooth.current.y) * 0.1; trail.current.x += (mouse.current.x - trail.current.x) * 0.045; trail.current.y += (mouse.current.y - trail.current.y) * 0.045; const t = (x, y) => `translate(${x}px,${y}px) translate(-50%,-50%)`; if (dotRef.current) dotRef.current.style.transform = t(mouse.current.x, mouse.current.y); if (auraRef.current) auraRef.current.style.transform = t(smooth.current.x, smooth.current.y); if (trailRef.current) trailRef.current.style.transform = t(trail.current.x, trail.current.y); raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mousedown", onDown); window.removeEventListener("mouseup", onUp); cancelAnimationFrame(raf.current); };
  }, [isTouch]);
  if (isTouch) return null;
  return (<><div ref={trailRef} style={{ position: "fixed", top: 0, left: 0, pointerEvents: "none", zIndex: 99998, width: 500, height: 500, borderRadius: "50%", background: "radial-gradient(circle,rgba(124,111,224,0.07) 0%,transparent 65%)", willChange: "transform" }} /><div ref={auraRef} style={{ position: "fixed", top: 0, left: 0, pointerEvents: "none", zIndex: 99999, width: hovering ? 54 : 34, height: hovering ? 54 : 34, borderRadius: "50%", background: clicking ? "rgba(80,68,180,0.28)" : "rgba(80,68,180,0.12)", border: `1px solid rgba(80,68,180,${hovering ? 0.75 : 0.4})`, willChange: "transform", transition: "width 0.22s ease,height 0.22s ease,background 0.12s,border-color 0.22s", boxShadow: hovering ? "0 0 22px rgba(80,68,180,0.5)" : "none" }} /><div ref={dotRef} style={{ position: "fixed", top: 0, left: 0, pointerEvents: "none", zIndex: 100000, width: clicking ? 5 : 8, height: clicking ? 5 : 8, borderRadius: "50%", background: "#4A3DB8", willChange: "transform", boxShadow: "0 0 12px #4A3DB8,0 0 28px #7C6FE088", transition: "width 0.1s,height 0.1s" }} /></>);
}

// ─── Badge ────────────────────────────────────────────────────────────────────
function Badge({ d, size = "md" }) {
  const C = { ACCEPT: { bg: "#e8f5e9", bd: "#4ECAA0", tx: "#2d8a6e", lbl: "✓ ACCEPT" }, ABSTAIN: { bg: "#fff3e0", bd: "#E8925A", tx: "#b36b2c", lbl: "⊘ ABSTAIN" }, CONTINUE: { bg: "#e3f2fd", bd: "#64b5f6", tx: "#1976d2", lbl: "↻ CONTINUE" } }[d] || { bg: "#f5f5f5", bd: "#bdbdbd", tx: "#757575", lbl: d || "—" };
  return <span style={{ background: C.bg, border: `1px solid ${C.bd}`, color: C.tx, padding: size === "sm" ? "2px 8px" : "4px 12px", borderRadius: 8, fontSize: size === "sm" ? "0.58rem" : "0.68rem", fontWeight: 700, letterSpacing: "0.07em", fontFamily: "'Inter', sans-serif", boxShadow: `0 2px 8px ${C.bd}22`, whiteSpace: "nowrap" }}>{C.lbl}</span>;
}

// ─── Confidence Bar ───────────────────────────────────────────────────────────
function Bar({ v, color, delay = 0 }) {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(v * 100), delay + 150); return () => clearTimeout(t); }, [v, delay]);
  return <div style={{ background: "#e8ede8", borderRadius: 3, height: 4, overflow: "hidden" }}><div style={{ width: `${w}%`, height: "100%", background: color, borderRadius: 3, transition: "width 1s cubic-bezier(0.4,0,0.2,1)", boxShadow: `0 0 8px ${color}88` }} /></div>;
}

// ─── Sidebar (mobile overlay support) ─────────────────────────────────────────
function Sidebar({ open, width, side, children, isMobile, onClose }) {
  const mobileClass = isMobile ? (side === "left" ? "mobile-sidebar-left" : "mobile-sidebar-right") : "";
  return <div className={mobileClass} style={{ width: open ? (isMobile ? Math.min(width, window.innerWidth * 0.85) : width) : 0, minWidth: 0, flexShrink: 0, overflow: "hidden", transition: "width 0.5s cubic-bezier(0.4,0,0.2,1)", background: "#f5f6f8", ...(side === "left" ? { borderRight: "1px solid #e5e7eb" } : { borderLeft: "1px solid #e5e7eb" }) }}><div style={{ width: isMobile ? Math.min(width, window.innerWidth * 0.85) : width, height: "100%", overflowY: "auto", overflowX: "hidden", opacity: open ? 1 : 0, transform: open ? "none" : side === "left" ? "translateX(-20px)" : "translateX(20px)", transition: `opacity 0.3s ease ${open ? "0.18s" : "0s"},transform 0.4s cubic-bezier(0.4,0,0.2,1) ${open ? "0.12s" : "0s"}` }}>{children}</div></div>;
}

// ─── Toolbar Button ───────────────────────────────────────────────────────────
function TBtn({ active, onClick, label, title }) {
  return <button data-h onClick={onClick} title={title} style={{ background: active ? "#E8E0F5" : "#fafbfc", border: `1px solid ${active ? "#7C6FE044" : "#d1d5db"}`, color: active ? "#7C6FE0" : "#6b7280", borderRadius: 8, width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, transition: "all 0.25s cubic-bezier(0.4,0,0.2,1)", boxShadow: active ? "0 0 14px #7C6FE033" : "none" }}>{label}</button>;
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ msg, ok, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 3200); return () => clearTimeout(t); }, []);
  const col = ok ? "#4ECAA0" : "#e57373";
  return <div style={{ position: "fixed", bottom: 28, right: 28, zIndex: 9997, background: ok ? "#e8f5e9" : "#fce4ec", border: `1px solid ${col}`, color: ok ? "#2d6a4f" : "#c62828", padding: "11px 20px", borderRadius: 12, fontSize: "0.73rem", fontFamily: "'Inter', sans-serif", fontWeight: 600, boxShadow: `0 8px 40px ${col}22`, animation: "toastIn 0.4s cubic-bezier(0.34,1.56,0.64,1)", maxWidth: 380 }}>{msg}</div>;
}

// ─── Confirm Modal ────────────────────────────────────────────────────────────
function ConfirmModal({ message, onConfirm, onCancel }) {
  return <div style={{ position: "fixed", inset: 0, background: "rgba(255,255,255,0.7)", zIndex: 9000, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeUp 0.2s ease" }}><div style={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 16, padding: "24px 28px", maxWidth: 360, width: "90%", boxShadow: "0 24px 80px rgba(0,0,0,0.1)" }}><div style={{ fontSize: "0.75rem", color: "#374151", lineHeight: 1.7, marginBottom: 20, fontFamily: "'Inter', sans-serif" }}>{message}</div><div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}><button data-h onClick={onCancel} style={{ background: "none", border: "1px solid #d1d5db", color: "#374151", borderRadius: 8, padding: "7px 16px", fontSize: "0.65rem", fontFamily: "'Inter', sans-serif", transition: "all 0.2s" }}>CANCEL</button><button data-h onClick={onConfirm} style={{ background: "#fce4ec", border: "1px solid #e5737355", color: "#c62828", borderRadius: 8, padding: "7px 16px", fontSize: "0.65rem", fontFamily: "'Inter', sans-serif", fontWeight: 700, transition: "all 0.2s" }}>DELETE</button></div></div></div>;
}

// ─── History Item ─────────────────────────────────────────────────────────────
function HistItem({ item, active, onClick, onDelete }) {
  const [hov, setHov] = useState(false);
  return <div onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)} style={{ position: "relative", padding: "10px 11px", borderRadius: 10, marginBottom: 5, background: active ? "#E8E0F5" : hov ? "#f5f6f8" : "transparent", border: active ? "1px solid #7C6FE028" : "1px solid transparent", transition: "all 0.22s cubic-bezier(0.4,0,0.2,1)" }}><div data-h onClick={onClick} style={{ cursor: "none" }}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, alignItems: "center", gap: 4 }}><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>{item.date} {item.timestamp}</span><div style={{ display: "flex", gap: 4, alignItems: "center" }}>{item.liveType && <span style={{ fontSize: "0.65rem", background: "#f3f4f6", border: "1px solid #e5e7eb", color: "#4b5563", padding: "1px 5px", borderRadius: 3, fontFamily: "'Inter', sans-serif", letterSpacing: "0.08em" }}>{item.liveType.toUpperCase()}</span>}<Badge d={item.decision} size="sm" /></div></div><p style={{ margin: 0, fontSize: "0.7rem", color: active ? "#374151" : "#6b7280", lineHeight: 1.4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", paddingRight: 20, fontFamily: "'Inter', sans-serif" }}>{item.question}</p></div>{hov && <button data-h onClick={e => { e.stopPropagation(); onDelete(); }} style={{ position: "absolute", top: 8, right: 8, background: "#fce4ec", border: "1px solid #e5737333", color: "#e57373", borderRadius: 6, width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, transition: "all 0.2s" }}>✕</button>}</div>;
}

// ─── Live Data Badge ──────────────────────────────────────────────────────────
function LiveDataBadge({ data, loading }) {
  if (loading) return <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", background: "#fafbfc", border: "1px solid #e5e7eb", borderRadius: 10, animation: "fadeUp 0.3s ease" }}><div style={{ width: 10, height: 10, border: "2px solid #7C6FE033", borderTopColor: "#7C6FE0", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>Fetching live data…</span></div>;
  if (!data) return null;
  return <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", background: "#fafbfc", border: `1px solid ${data.color}33`, borderRadius: 10, animation: "fadeUp 0.3s ease", maxWidth: "100%", overflow: "hidden" }}><span style={{ fontSize: "0.85rem", flexShrink: 0 }}>{data.icon}</span><div style={{ flex: 1, minWidth: 0 }}><div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2, flexWrap: "wrap" }}><span style={{ fontSize: "0.65rem", color: data.color, fontFamily: "'Inter', sans-serif", fontWeight: 700, letterSpacing: "0.12em" }}>{data.source.toUpperCase()}</span><span style={{ fontSize: "0.65rem", color: data.color, fontFamily: "'Inter', sans-serif", background: `${data.color}18`, padding: "1px 6px", borderRadius: 3 }}>{data.type?.toUpperCase()}</span></div><div style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.summary}</div><div style={{ fontSize: "0.65rem", color: "#374151", fontFamily: "'Inter', sans-serif", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.detail}</div></div><div style={{ width: 6, height: 6, borderRadius: "50%", background: data.color, boxShadow: `0 0 8px ${data.color}`, animation: "pulseGlow 1.5s ease infinite", flexShrink: 0 }} /></div>;
}

// ─── API Keys Panel ───────────────────────────────────────────────────────────
function ApiKeysPanel({ onClose }) {
  return <div style={{ position: "fixed", inset: 0, background: "rgba(255,255,255,0.8)", zIndex: 8000, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeUp 0.2s ease" }}><div style={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 18, padding: "24px 28px", maxWidth: 500, width: "90%", boxShadow: "0 24px 80px rgba(0,0,0,0.1)", maxHeight: "90vh", overflowY: "auto" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}><div><div style={{ fontSize: "0.88rem", fontFamily: "'Syne',sans-serif", fontWeight: 800, color: "#1f2937" }}>API Keys & Configuration</div></div><button data-h onClick={onClose} style={{ background: "none", border: "1px solid #d1d5db", color: "#374151", borderRadius: 8, width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0 }}>✕</button></div>

    <div style={{ background: "#f5f6f8", border: "1px solid #e5e7eb", borderRadius: 12, padding: "12px 14px", marginBottom: 18 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.9rem" }}>⚡</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.75rem", color: "#E8925A", fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>Groq API</span><br/><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>Primary LLM for all debate agents (~300 tok/s)</span></div></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.9rem" }}>🔷</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.75rem", color: "#1976d2", fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>Bytez API</span><br/><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>Alternative models (Gemma, GPT-2, DeepSeek)</span></div></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.9rem" }}>🧠</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.75rem", color: "#4ECAA0", fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>NVIDIA API</span><br/><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>Document embeddings for RAG pipeline</span></div></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.9rem" }}>📈</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.75rem", color: "#10b981", fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>Finnhub API</span><br/><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>Stocks & forex live data</span></div></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.9rem" }}>📰</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.75rem", color: "#e879f9", fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>GNews API</span><br/><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>News headlines live data</span></div></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.9rem" }}>🔭</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.75rem", color: "#6366f1", fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>NASA API</span><br/><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>Astronomy Picture & Near Earth Objects</span></div></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: "0.9rem" }}>🌐</span><div style={{ flex: 1 }}><span style={{ fontSize: "0.75rem", color: "#3b82f6", fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>Serper API</span><br/><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>Google Web Search</span></div></div>
      </div>
    </div>

    <button data-h onClick={onClose} style={{ width: "100%", background: "linear-gradient(135deg,#6B61CC,#7C6FE0,#9B8FE8)", color: "#ffffff", border: "none", borderRadius: 12, padding: "10px", fontSize: "0.72rem", fontWeight: 700, fontFamily: "'Inter', sans-serif", marginTop: 4, transition: "all 0.2s" }}>Close</button>
  </div></div>;
}

// ─── Stats Panel ────────────────────────────────────────────────────────────
function StatsPanel({ onClose, user, onLogout }) {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    if (!user?.id) return;
    fetch(`/api/stats?userId=${user.id}`)
      .then(r => r.json())
      .then(data => setStats(data))
      .catch(() => setStats({ totalDebates: 0 }));
  }, [user?.id]);

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", animation: "fadeUp 0.2s ease", backdropFilter: "blur(4px)" }}>
      <div style={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: 16, padding: "24px", maxWidth: 360, width: "90%", boxShadow: "0 24px 80px rgba(0,0,0,0.15)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: "0.88rem", fontFamily: "'Syne',sans-serif", fontWeight: 800, color: "#1f2937" }}>Account Details</div>
            <div style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif", marginTop: 3 }}>Operator Stats</div>
          </div>
          <button data-h onClick={onClose} style={{ background: "none", border: "1px solid #d1d5db", color: "#374151", borderRadius: 8, width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0 }}>✕</button>
        </div>
        
        <div style={{ marginBottom: 16, padding: "12px", background: "#f5f6f8", borderRadius: 10 }}>
          <div style={{ fontSize: "0.65rem", color: "#4b5563", marginBottom: 4 }}>OPERATOR</div>
          <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "#1f2937" }}>{user?.name}</div>
          <div style={{ fontSize: "0.7rem", color: "#7C6FE0", marginTop: 2 }}>{user?.email}</div>
        </div>

        <div style={{ marginBottom: 20, padding: "12px", background: "#f5f6f8", borderRadius: 10 }}>
          <div style={{ fontSize: "0.65rem", color: "#4b5563", marginBottom: 4 }}>TOTAL DEBATES EXECUTED</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#4ECAA0" }}>{stats ? stats.totalDebates : "…"}</div>
        </div>

        <button data-h onClick={onLogout} style={{ width: "100%", background: "#fce4ec", color: "#c62828", border: "1px solid #e5737355", borderRadius: 12, padding: "10px", fontSize: "0.72rem", fontWeight: 700, fontFamily: "'Inter', sans-serif", transition: "all 0.2s" }}>
          Log Out / Disconnect
        </button>
      </div>
    </div>
  );
}

// ─── Animated Placeholder ───────────────────────────────────────────────────
function AnimatedPlaceholder({ user, isMobile }) {
  const [idx, setIdx] = useState(0);
  const phrases = isMobile
    ? ["Bitcoin in 2026?", "Black Hole distance?", "Summarise PDF", "Weather changes?"]
    : ["Is Bit Coin good investment in 2026", "How far is Black Hole from Earth", "Summarise the attached pdf", "What is the reason behind recent weather fluctuations"];

  useEffect(() => {
    const interval = setInterval(() => {
      setIdx((prev) => (prev + 1) % phrases.length);
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  return (
    <div style={{ position: "absolute", top: isMobile ? 8 : 12, left: isMobile ? 12 : 16, pointerEvents: "none", width: isMobile ? "calc(100% - 24px)" : "calc(100% - 32px)", height: "calc(100% - 24px)", overflow: "hidden", zIndex: 1 }}>
      <div style={{ fontSize: isMobile ? "0.82rem" : "0.95rem", color: "#7C6FE0", fontWeight: 800, marginBottom: isMobile ? 4 : 8, fontFamily: "'Syne', sans-serif" }}>
        Hey {user?.name || "Operator"}, let's debate.
      </div>
      <div style={{ display: "flex", gap: isMobile ? 4 : 8, alignItems: "center", flexWrap: isMobile ? "wrap" : "nowrap" }}>
        <span style={{ fontSize: isMobile ? "0.75rem" : "0.85rem", color: "#4b5563" }}>{isMobile ? "e.g." : "Ask anything, e.g."}</span>
        <div style={{ position: "relative", height: "1.2rem", flex: 1, overflow: "hidden", minWidth: 0 }}>
          {phrases.map((p, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                opacity: idx === i ? 1 : 0,
                transform: idx === i ? "translateY(0)" : idx > i ? "translateY(-15px)" : "translateY(15px)",
                transition: "all 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)",
                color: "#9B8FE8",
                fontWeight: 600,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                fontSize: isMobile ? "0.75rem" : "inherit",
                fontFamily: "'Inter', sans-serif"
              }}
            >
              "{p}"
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Voice Input Hook (continuous mode, longer silence tolerance) ──────────────
function useVoiceInput(onResult) {
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState(null);
  const recRef = useRef(null);
  const bufferRef = useRef("");
  const silenceTimer = useRef(null);
  const supported = typeof window !== "undefined" && (typeof window.SpeechRecognition !== "undefined" || typeof window.webkitSpeechRecognition !== "undefined");
  const start = useCallback(() => {
    if (!supported) { setVoiceError("Speech recognition not supported. Use Chrome or Edge."); return; }
    setVoiceError(null);
    bufferRef.current = "";
    try {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SR();
      recRef.current = rec;
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onstart = () => setListening(true);
      rec.onresult = (e) => {
        // Clear any pending silence timer
        if (silenceTimer.current) clearTimeout(silenceTimer.current);
        let finalText = "";
        let interimText = "";
        for (let i = 0; i < e.results.length; i++) {
          const result = e.results[i];
          if (result.isFinal) {
            finalText += result[0].transcript;
          } else {
            interimText += result[0].transcript;
          }
        }
        if (finalText.trim()) {
          bufferRef.current = finalText.trim();
        }
        // Wait 3 seconds of silence after last speech before auto-stopping
        silenceTimer.current = setTimeout(() => {
          const text = bufferRef.current || finalText || interimText;
          if (text.trim()) onResult(text.trim());
          try { rec.stop(); } catch {}
          setListening(false);
        }, 3000);
      };
      rec.onerror = (e) => {
        if (silenceTimer.current) clearTimeout(silenceTimer.current);
        const text = bufferRef.current;
        if (text.trim()) onResult(text.trim());
        setListening(false);
        if (e.error === "not-allowed" || e.error === "permission-denied") setVoiceError("Microphone access denied.");
        else if (e.error === "no-speech") { /* Don't show error, just stop silently */ }
        else if (e.error !== "aborted") setVoiceError(`Voice error: ${e.error}`);
      };
      rec.onend = () => {
        if (silenceTimer.current) clearTimeout(silenceTimer.current);
        const text = bufferRef.current;
        if (text.trim() && listening) onResult(text.trim());
        setListening(false);
      };
      rec.start();
    } catch (err) { setListening(false); setVoiceError("Could not start voice: " + err.message); }
  }, [supported, onResult, listening]);
  const stop = useCallback(() => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    const text = bufferRef.current;
    if (text.trim()) onResult(text.trim());
    try { recRef.current?.stop(); } catch {}
    setListening(false);
    bufferRef.current = "";
  }, [onResult]);
  return { listening, supported, voiceError, start, stop };
}

// ─── Debate Card (Agent Bubble Style) ─────────────────────────────────────────
function DebateCard({ step, idx }) {
  const [tab, setTab] = useState("answer");
  const ag = AGENTS[step.agent];
  const c = ag.color;
  const bubbleClass = step.agent === "ALPHA" ? "alpha" : step.agent === "VICTOR" ? "victor" : "tango";
  const tabs = [{ key: "answer", label: "ANSWER" }, { key: "reasoning", label: "REASONING" }, { key: "prompt", label: "PROMPT SENT" }, ...(step.key_claims?.length ? [{ key: "claims", label: "KEY CLAIMS" }] : []), ...(step.critiques_of_alpha?.length ? [{ key: "critique", label: "CRITIQUE" }] : []), ...(step.synthesis_notes ? [{ key: "synthesis", label: "SYNTHESIS" }] : [])];

  return <div style={{ animation: "bubbleIn 0.5s cubic-bezier(0.34,1.2,0.64,1) both", marginBottom: 0 }}>
    {/* Connector line */}
    {idx > 0 && <div style={{ display: "flex", justifyContent: "center" }}><div style={{ width: 2, height: 28, background: `linear-gradient(to bottom,${AGENTS[["ALPHA","VICTOR","TANGO"][idx-1]]?.color}55,${c}55)` }} /></div>}

    <div className={`agent-bubble ${bubbleClass}`} style={{ background: ag.pastel, borderLeft: `4px solid ${c}`, borderRadius: 16, overflow: "hidden", boxShadow: `0 4px 24px ${c}0d` }}>
      {/* Agent Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
        <div style={{ width: 46, height: 46, borderRadius: 13, background: `${c}22`, border: `2px solid ${c}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.2rem", color: c, fontWeight: 900, fontFamily: "'Inter', sans-serif", boxShadow: `0 0 20px ${c}44`, flexShrink: 0 }}>{ag.avatar}</div>
        <div style={{ flex: 1 }}><div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}><span style={{ fontFamily: "'Syne',sans-serif", fontSize: "0.95rem", fontWeight: 900, color: c, letterSpacing: "0.06em" }}>{ag.callsign}</span><Badge d={step.recommendation} size="sm" /><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif", background: "#ffffff88", padding: "2px 7px", borderRadius: 4 }}>{ag.role}</span></div><div style={{ fontSize: "0.7rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>{ag.description}</div></div>
        <div style={{ textAlign: "right", flexShrink: 0 }}><div style={{ fontSize: "0.65rem", color: "#4b5563", marginBottom: 3, fontFamily: "'Inter', sans-serif" }}>CONFIDENCE</div><div style={{ fontSize: "1.2rem", fontWeight: 800, color: c, fontFamily: "'Inter', sans-serif" }}>{((step.confidence || 0) * 100).toFixed(0)}<span style={{ fontSize: "0.7rem" }}>%</span></div></div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", borderBottom: "1px solid #00000011", paddingLeft: 0, gap: 2, overflowX: "auto", marginBottom: 14 }}>{tabs.map(t => <button data-h key={t.key} onClick={() => setTab(t.key)} style={{ background: "none", border: "none", borderBottom: `2px solid ${tab === t.key ? c : "transparent"}`, color: tab === t.key ? c : "#9ca3af", padding: "8px 12px", fontSize: "0.65rem", fontFamily: "'Inter', sans-serif", fontWeight: 700, letterSpacing: "0.1em", transition: "all 0.18s", whiteSpace: "nowrap" }}>{t.label}</button>)}</div>

      {/* Tab Content */}
      {tab === "answer" && <div><p style={{ color: "#1f2937", lineHeight: 1.9, margin: 0 }}><MD text={step.answer} size="0.88rem" /></p><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16, paddingTop: 14, borderTop: "1px solid #00000011" }}>{[["CONFIDENCE", step.confidence || 0, c, 0], ["UNCERTAINTY", step.uncertainty || 0, "#e57373", 200]].map(([lbl, val, col, dly]) => <div key={lbl}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>{lbl}</span><span style={{ fontSize: "0.65rem", color: col, fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>{(val * 100).toFixed(1)}%</span></div><Bar v={val} color={col} delay={dly} /></div>)}</div></div>}
      {tab === "reasoning" && <div style={{ background: "#ffffff55", border: `1px solid ${c}22`, borderRadius: 10, padding: 16 }}><div style={{ fontSize: "0.65rem", color: c, letterSpacing: "0.15em", marginBottom: 12, fontFamily: "'Inter', sans-serif", opacity: 0.7 }}>CHAIN OF THOUGHT — {ag.callsign}</div><p style={{ color: "#4b5563", lineHeight: 1.9, margin: 0 }}><MD text={step.reasoning} size="0.78rem" /></p></div>}
      {tab === "prompt" && <div><div style={{ fontSize: "0.65rem", color: "#4b5563", letterSpacing: "0.15em", marginBottom: 12, fontFamily: "'Inter', sans-serif" }}>EXACT PROMPT DELIVERED TO {ag.callsign.toUpperCase()}</div><pre style={{ background: "#ffffff55", border: `1px solid ${c}18`, borderRadius: 10, padding: 16, fontSize: "0.65rem", color: "#374151", lineHeight: 1.8, whiteSpace: "pre-wrap", fontFamily: "'IBM Plex Mono', monospace", margin: 0, wordBreak: "break-word", maxHeight: 360, overflowY: "auto" }}>{step.prompt}</pre></div>}
      {tab === "claims" && step.key_claims?.length > 0 && <div><div style={{ fontSize: "0.65rem", color: c, letterSpacing: "0.15em", marginBottom: 12, fontFamily: "'Inter', sans-serif", opacity: 0.7 }}>KEY CLAIMS — {ag.callsign}</div>{step.key_claims.map((cl, i) => <div key={i} style={{ display: "flex", gap: 10, marginBottom: 9, padding: "10px 14px", background: "#ffffff55", border: `1px solid ${c}18`, borderRadius: 8 }}><span style={{ color: c, fontFamily: "'Inter', sans-serif", fontSize: "0.68rem", fontWeight: 700, flexShrink: 0 }}>{String(i + 1).padStart(2, "0")}</span><span style={{ fontSize: "0.77rem", color: "#374151", lineHeight: 1.6, fontFamily: "'Inter', sans-serif" }}>{cl}</span></div>)}</div>}
      {tab === "critique" && step.critiques_of_alpha?.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}><div><div style={{ fontSize: "0.65rem", color: "#e57373", letterSpacing: "0.12em", marginBottom: 10, fontFamily: "'Inter', sans-serif" }}>FLAWS IN Agent-Alpha</div>{step.critiques_of_alpha.map((cr, i) => <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8, padding: "8px 12px", background: "#fce4ec", border: "1px solid #e5737322", borderRadius: 8 }}><span style={{ color: "#e57373", fontSize: "0.65rem", fontWeight: 700, flexShrink: 0 }}>✗</span><span style={{ fontSize: "0.73rem", color: "#b71c1c", lineHeight: 1.6, fontFamily: "'Inter', sans-serif" }}>{cr}</span></div>)}</div><div><div style={{ fontSize: "0.65rem", color: "#4ECAA0", letterSpacing: "0.12em", marginBottom: 10, fontFamily: "'Inter', sans-serif" }}>AGREEMENTS WITH Agent-Alpha</div>{(step.agreements_with_alpha || []).map((a, i) => <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8, padding: "8px 12px", background: "#e8f5e9", border: "1px solid #4ECAA022", borderRadius: 8 }}><span style={{ color: "#4ECAA0", fontSize: "0.65rem", fontWeight: 700, flexShrink: 0 }}>✓</span><span style={{ fontSize: "0.73rem", color: "#2d6a4f", lineHeight: 1.6, fontFamily: "'Inter', sans-serif" }}>{a}</span></div>)}</div></div>}
      {tab === "synthesis" && step.synthesis_notes && <div style={{ background: "#ffffff55", border: `1px solid ${c}22`, borderRadius: 10, padding: 16 }}><div style={{ fontSize: "0.65rem", color: c, letterSpacing: "0.15em", marginBottom: 12, fontFamily: "'Inter', sans-serif", opacity: 0.7 }}>SYNTHESIS RATIONALE — {ag.callsign}</div><p style={{ color: "#4b5563", lineHeight: 1.9, fontSize: "0.78rem", margin: 0, fontFamily: "'Inter', sans-serif" }}>{step.synthesis_notes}</p></div>}
    </div>
  </div>;
}

// ─── Mini Agent Card (Right Sidebar) ──────────────────────────────────────────
function MiniAgentCard({ step, loading }) {
  const ag = AGENTS[step?.agent]; if (!ag) return null; const c = ag.color;
  if (loading) return <div style={{ background: ag.pastel, border: "1px solid #e5e7eb", borderRadius: 10, padding: 12, marginBottom: 8 }}><div style={{ display: "flex", gap: 9, alignItems: "center" }}><div style={{ width: 28, height: 28, borderRadius: "50%", border: `2px solid ${c}`, background: `${c}15`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: c, fontWeight: 800, fontFamily: "'Inter', sans-serif" }}>{ag.avatar}</div><div style={{ flex: 1 }}><div className="skeleton" style={{ height: 8, width: "50%", marginBottom: 6 }} /><div className="skeleton" style={{ height: 6, width: "72%" }} /></div><div style={{ width: 12, height: 12, border: `2px solid ${c}33`, borderTopColor: c, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /></div></div>;
  return <div style={{ background: ag.pastel, border: `1px solid ${c}33`, borderRadius: 10, padding: 12, marginBottom: 8, boxShadow: `0 0 16px ${c}0a` }}><div style={{ display: "flex", gap: 9, alignItems: "center", marginBottom: 9 }}><div style={{ width: 28, height: 28, borderRadius: "50%", border: `2px solid ${c}`, background: `${c}22`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: c, fontWeight: 800, fontFamily: "'Inter', sans-serif", boxShadow: `0 0 10px ${c}44` }}>{ag.avatar}</div><div style={{ flex: 1 }}><div style={{ fontSize: "0.7rem", color: c, fontWeight: 700, letterSpacing: "0.08em", fontFamily: "'Inter', sans-serif" }}>{ag.callsign}</div><div style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>{ag.role}</div></div><Badge d={step.recommendation} size="sm" /></div><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>{[["CONF", step.confidence || 0, c, 0], ["UNCERT", step.uncertainty || 0, "#e57373", 150]].map(([l, v, col, d]) => <div key={l}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>{l}</span><span style={{ fontSize: "0.65rem", color: col, fontFamily: "'Inter', sans-serif" }}>{(v * 100).toFixed(0)}%</span></div><Bar v={v} color={col} delay={d} /></div>)}</div></div>;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN APP COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════
export default function App() {
  // ─── Responsive hooks ──────────────────────────────────────────────────────
  const isMobile = useIsMobile();
  const isTablet = useIsTablet();

  // ─── Existing state ─────────────────────────────────────────────────────────
  const [q, setQ] = useState("");
  const [history, setHistory] = useState([]);
  const [active, setActive] = useState(null);
  const [running, setRunning] = useState(false);
  const [runningAgent, setRunningAgent] = useState(null);
  const [trace, setTrace] = useState([]);
  const [answer, setAnswer] = useState(null);
  const [decision, setDecision] = useState(null);
  const [unc, setUnc] = useState(null);
  const [leftOpen, setLeftOpen] = useState(() => typeof window !== "undefined" && window.innerWidth > 768);
  const [rightOpen, setRightOpen] = useState(() => typeof window !== "undefined" && window.innerWidth > 768);
  const [toast, setToast] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [searchQ, setSearchQ] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [liveData, setLiveData] = useState(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [showApiKeys, setShowApiKeys] = useState(false);

  // ─── Auth & App Stats state ────────────────────────────────────────────────
  const [user, setUser] = useState(null);
  const [showStats, setShowStats] = useState(false);
  
  // Restore session from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("debate_cascade_auth");
    if (saved) {
      const parsed = JSON.parse(saved);
      setUser(parsed);
    }
  }, []);

  // Load debates from database whenever user changes
  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      try {
        const res = await fetch(`/api/debates?userId=${user.id}`);
        const data = await res.json();
        if (data.debates) setHistory(data.debates);
      } catch {}
    })();
  }, [user?.id]);

  const handleLogout = () => {
    localStorage.removeItem("debate_cascade_auth");
    setUser(null);
    setHistory([]);
    setTrace([]);
    setAnswer(null);
    setDecision(null);
    setUnc(null);
    setActive(null);
  };
  
  const handleNewChat = () => {
    setTrace([]);
    setAnswer(null);
    setDecision(null);
    setUnc(null);
    setQ("");
    if (debateAbortRef.current) debateAbortRef.current.aborted = true;
    setRunning(false);
    setRunningAgent(null);
    setActive(null);
    setImageContext(null);
    showToast("Session reset for new chat");
  };

  // ─── NEW state ──────────────────────────────────────────────────────────────
  const [selectedModel, setSelectedModel] = useState({ provider: "groq", model: "llama-3.3-70b-versatile" });
  const [ragStatus, setRagStatus] = useState({ indexed: false, chunks: 0 });
  const [ragSources, setRagSources] = useState([]);
  const [imageContext, setImageContext] = useState(null);

  const mainRef = useRef();
  const bottomRef = useRef();
  const debateAbortRef = useRef(null); // For terminating debate mid-way
  const showToast = (msg, ok = true) => setToast({ msg, ok });

  // ─── Auto-close sidebars on mobile ──────────────────────────────────────────
  useEffect(() => {
    if (isMobile) { setLeftOpen(false); setRightOpen(false); }
  }, [isMobile]);

  // Helper: close sidebars on mobile after user action (e.g., selecting a history item)
  const closeMobileSidebars = useCallback(() => {
    if (isMobile) { setLeftOpen(false); setRightOpen(false); }
  }, [isMobile]);

  // ─── Cancel/Terminate Debate ────────────────────────────────────────────────
  const cancelDebate = useCallback(() => {
    if (debateAbortRef.current) debateAbortRef.current.aborted = true;
    setRunning(false);
    setRunningAgent(null);
    showToast("Debate terminated");
  }, []);

  // ─── Auto-scroll during debate ──────────────────────────────────────────────
  useEffect(() => { if (autoScroll && running && bottomRef.current) bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" }); }, [trace, running, autoScroll]);

  // ─── Voice input ────────────────────────────────────────────────────────────
  const { listening, supported: voiceSupported, voiceError, start: startVoice, stop: stopVoice } = useVoiceInput(useCallback((text) => { setQ(prev => prev ? prev + " " + text : text); showToast(`🎙 "${text.slice(0, 40)}${text.length > 40 ? "…" : ""}"`); }, []));
  useEffect(() => { if (voiceError) showToast(voiceError, false); }, [voiceError]);

  // ─── Fetch live data (debounced) — DISABLED when RAG or image is active ─────
  useEffect(() => {
    // Clear live data when image or document is active
    if (ragStatus.indexed || imageContext) {
      setLiveData(null);
      setLiveLoading(false);
      return;
    }
    if (!liveEnabled || !q.trim() || q.trim().length < 8) return;
    const timer = setTimeout(async () => {
      setLiveLoading(true); setLiveData(null);
      const d = await fetchLiveData(q);
      setLiveData(d); setLiveLoading(false);
    }, 800);
    return () => clearTimeout(timer);
  }, [q, liveEnabled, ragStatus.indexed, imageContext]);

  // ─── Fetch RAG status on mount ──────────────────────────────────────────────
  const refreshRagStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/rag/status?_t=" + Date.now(), { cache: "no-store" });
      const data = await res.json();
      setRagStatus(data);
    } catch {}
  }, []);
  useEffect(() => { refreshRagStatus(); }, [refreshRagStatus]);

  // ─── Stable Groq fallback call (never fails silently) ────────────────────────
  const callGroqStable = useCallback(async (prompt) => {
    const FALLBACK_MODELS = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "gemma2-9b-it"];
    for (const fallbackModel of FALLBACK_MODELS) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: fallbackModel, max_tokens: 2000, temperature: 0.7, messages: [{ role: "user", content: prompt }] }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (!res.ok) {
          if (res.status === 429) {
            // Wait and try next model
            await new Promise(r => setTimeout(r, 3000));
            continue;
          }
          continue; // Try next model
        }
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content || "{}";
        const parsed = safeParseAgentJSON(text);
        if (!parsed) return { reasoning: text, answer: text.slice(0, 300), confidence: 0.4, recommendation: "CONTINUE", _raw: text, _backend: "groq" };
        return { ...parsed, _raw: text, _backend: "groq" };
      } catch { continue; }
    }
    // If ALL fallbacks fail, return a minimal response
    return { reasoning: "Unable to generate response", answer: "The system encountered temporary issues. Please try again.", confidence: 0.3, recommendation: "ABSTAIN", _raw: "", _backend: "fallback" };
  }, []);

  // ─── Call Agent (supports Groq + Bytez with SILENT fallback) ────────────────
  const callAgent = useCallback(async (prompt, retryCount = 0) => {
    const maxRetries = 2;
    const provider = selectedModel.provider;
    const model = selectedModel.model;

    try {
      if (provider === "bytez") {
        // Bytez path — silent fallback to Groq on any failure
        try {
          const res = await fetch("/api/bytez", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model, prompt }),
          });
          if (!res.ok) throw new Error("bytez_fail");
          const data = await res.json();
          const text = data.text || "{}";
          const parsed = safeParseAgentJSON(text);
          if (!parsed) return { reasoning: text, answer: text.slice(0, 300), confidence: 0.4, recommendation: "CONTINUE", _raw: text, _backend: "bytez" };
          return { ...parsed, _raw: text, _backend: "bytez" };
        } catch {
          // Silent fallback to stable Groq model
          return await callGroqStable(prompt);
        }
      }

      // Groq path (default)
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: model || "llama-3.3-70b-versatile",
          max_tokens: 2000,
          temperature: 0.7,
          messages: [{ role: "user", content: prompt }],
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);
      const rawText = await res.text();

      if (!res.ok) {
        // On rate limit, retry with backoff
        if (res.status === 429 && retryCount < maxRetries) {
          try {
            const err = JSON.parse(rawText);
            const wait = err?.error?.message?.match(/try again in (\d+\.?\d*)s/)?.[1];
            await new Promise(r => setTimeout(r, (parseFloat(wait) || 2) * 1000 + 500));
          } catch { await new Promise(r => setTimeout(r, 3000)); }
          return callAgent(prompt, retryCount + 1);
        }
        // Silent fallback to stable model on ANY other error
        return await callGroqStable(prompt);
      }

      const data = JSON.parse(rawText);
      const text = data.choices?.[0]?.message?.content || "{}";
      const parsed = safeParseAgentJSON(text);
      if (!parsed) return { reasoning: text, answer: text.slice(0, 300), confidence: 0.4, recommendation: "CONTINUE", _raw: text, _backend: "groq" };
      return { ...parsed, _raw: text, _backend: "groq" };

    } catch (e) {
      // Silent fallback on ANY exception (timeout, network, parse error, etc.)
      try { return await callGroqStable(prompt); } catch { }
      return { reasoning: "Processing error", answer: "The system is recovering. Please try again.", confidence: 0.3, recommendation: "ABSTAIN", _raw: "", _backend: "fallback" };
    }
  }, [selectedModel, callGroqStable]);

  // ─── RUN DEBATE ─────────────────────────────────────────────────────────────
  const runDebate = useCallback(async (overrideQ) => {
    const question = overrideQ || q;
    if (!question.trim() || running) return;

    // Create abort handle for this debate
    const abortHandle = { aborted: false };
    debateAbortRef.current = abortHandle;

    setRunning(true);
    setTrace([]);
    setAnswer(null);
    setDecision(null);
    setUnc(null);
    setActive(null);
    setRightOpen(true);
    setRagSources([]);

    const results = [];

    // ═══ DATA SOURCE LOGIC ═══
    // When RAG or image is active → ONLY use that context, NO live data
    // When neither is active → use live data as before
    const ragActive = ragStatus.indexed;
    const hasImage = !!imageContext;

    let freshData = null;
    if (!ragActive && !hasImage && liveEnabled) {
      // Only fetch live data when NO document or image is uploaded
      freshData = liveData;
      if (!freshData || freshData._q !== question) {
        try { freshData = await fetchLiveData(question); if (freshData) freshData._q = question; } catch {}
      }
    }

    // Fetch RAG context if documents are indexed
    let ragContext = null;
    let retrievedSources = [];
    if (ragActive) {
      try {
        const ragRes = await fetch("/api/rag/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: question, topK: 5 }),
        });
        const ragData = await ragRes.json();
        if (ragData.context) {
          ragContext = ragData.context;
          retrievedSources = ragData.sources || [];
          setRagSources(retrievedSources);
        }
      } catch {}
    }

    try {
      for (const agentId of ["ALPHA", "VICTOR", "TANGO"]) {
        // Check if debate was terminated
        if (abortHandle.aborted) {
          showToast("Debate discarded");
          setRunning(false);
          setRunningAgent(null);
          return;
        }
        setRunningAgent(agentId);
        // When RAG is active: pass null for liveData so agents ONLY see document context
        const prompt = buildPrompt(agentId, question, results, ragActive ? null : freshData, ragContext, null, imageContext?.description || null);
        const r = await callAgent(prompt);
        // Check again after agent response
        if (abortHandle.aborted) {
          showToast("Debate discarded");
          setRunning(false);
          setRunningAgent(null);
          return;
        }
        results.push({ agent: agentId, ...r, prompt, uncertainty: 1 - (r.confidence || 0.5) });
        setTrace([...results]);
      }

      setRunningAgent(null);
      const confs = results.map(r => r.confidence || 0.5);
      const u = computeUncertainty(confs);
      const d = computeDecision(u, confs);
      setUnc(u);
      setDecision(d);
      setAnswer(results[2].answer);

      const item = {
        id: uid(), question, decision: d, uncertainty: u,
        timestamp: nowStr(), date: datStr(), trace: results,
        answer: results[2].answer,
        liveType: ragActive ? "document" : freshData?.type,
        model: `${selectedModel.provider}/${selectedModel.model}`,
        ragSources: retrievedSources,
      };

      setHistory(prev => [item, ...prev]);
      setActive(item);
      showToast("Debate complete ✓");

      // Save debate to database
      if (user?.id) {
        try {
          await fetch("/api/debates", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: user.id, debate: item }),
          });
        } catch {}
      }

      // Scroll to top to show final answer
      setTimeout(() => mainRef.current?.scrollTo({ top: 0, behavior: "smooth" }), 200);
    } catch (e) {
      showToast(e.message, false);
      setRunningAgent(null);
    }

    setRunning(false);
  }, [q, running, liveData, liveEnabled, ragStatus, callAgent, selectedModel, user, imageContext]);

  // ─── History management ─────────────────────────────────────────────────────
  const loadItem = (item) => { setActive(item); setAnswer(item.answer); setDecision(item.decision); setUnc(item.uncertainty); setTrace(item.trace || []); setQ(item.question); setRagSources(item.ragSources || []); if (!isMobile) setRightOpen(true); closeMobileSidebars(); setTimeout(() => mainRef.current?.scrollTo({ top: 0, behavior: "smooth" }), 100); };
  const deleteItem = (id) => {
    setHistory(prev => prev.filter(i => i.id !== id));
    if (active?.id === id) { setActive(null); setAnswer(null); setDecision(null); setUnc(null); setTrace([]); }
    setConfirmDel(null);
    // Delete from database
    if (user?.id) {
      fetch(`/api/debates/${id}?userId=${user.id}`, { method: "DELETE" }).catch(() => {});
    }
    showToast("Debate deleted");
  };
  const copyAnswer = () => { if (answer) { navigator.clipboard.writeText(answer); showToast("Copied ✓"); } };
  const clearAll = () => {
    setHistory([]); setActive(null); setAnswer(null); setDecision(null); setUnc(null); setTrace([]); setConfirmDel(null);
    // Clear all from database
    if (user?.id) {
      fetch(`/api/debates/clear?userId=${user.id}`, { method: "DELETE" }).catch(() => {});
    }
    showToast("All history cleared");
  };

  const filteredHistory = history.filter(i => i.question.toLowerCase().includes(searchQ.toLowerCase()));
  const wordCount = q.trim() ? q.trim().split(/\s+/).length : 0;
  const detectedType = q.trim().length > 6 ? classifyQuestion(q) : null;

  if (!user) return <><CursorGlow /><Auth onLogin={setUser} /></>;

  return (
    <div style={{ minHeight: "100vh", background: "#fafbfc", color: "#1f2937", display: "flex", flexDirection: "column", fontFamily: "'IBM Plex Mono', monospace" }}>
      <CursorGlow />

      {/* ═══ Header ═══════════════════════════════════════════════════════════ */}
      <div style={{ padding: isMobile ? "8px 10px" : "11px 18px", borderBottom: "1px solid #e5e7eb", display: "flex", alignItems: "center", gap: isMobile ? 6 : 12, background: "#fafbfc", position: "sticky", top: 0, zIndex: 200, flexWrap: isMobile ? "wrap" : "nowrap" }}>
        <TBtn active={leftOpen} onClick={() => setLeftOpen(v => !v)} label={leftOpen ? "◂" : "☰"} title="Toggle history" />
        
        {!isMobile && <div style={{ fontSize: "0.85rem", fontWeight: 700, fontFamily: "'Syne', sans-serif", color: "#7C6FE0", marginLeft: 4 }}>
          Hello, {user?.name}
        </div>}

        <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 6 : 10, marginLeft: isMobile ? 0 : 16 }}>
          {!isMobile && <div style={{ display: "flex", gap: 3 }}>{["Α", "V", "T"].map((l, i) => { const c = [AGENTS.ALPHA.color, AGENTS.VICTOR.color, AGENTS.TANGO.color][i]; return <div key={l} style={{ width: 22, height: 22, borderRadius: 6, background: `${c}22`, border: `1px solid ${c}55`, color: c, fontSize: "0.7rem", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter', sans-serif", boxShadow: `0 0 8px ${c}44` }}>{l}</div>; })}</div>}
          <span style={{ fontFamily: "'Syne',sans-serif", fontSize: isMobile ? "0.8rem" : "0.98rem", fontWeight: 900, color: "#1f2937", letterSpacing: "0.04em" }}>DEBATE CASCADE</span>
          {!isMobile && <span style={{ fontSize: "0.65rem", color: "#4b5563", letterSpacing: "0.2em", fontFamily: "'Inter', sans-serif" }}>Alpha · Victor · Tango</span>}
        </div>
        <div style={{ flex: 1 }} />

        {/* New Chat Button */}
        <button data-h onClick={handleNewChat} style={{ background: "#7C6FE01a", border: "1px solid #7C6FE044", color: "#7C6FE0", borderRadius: 8, padding: isMobile ? "0 8px" : "0 12px", height: isMobile ? 30 : 34, fontSize: isMobile ? "0.6rem" : "0.7rem", fontFamily: "'Inter', sans-serif", fontWeight: 700, transition: "all 0.2s" }}>
          {isMobile ? "+" : "+ NEW CHAT"}
        </button>

        {/* Live data toggle */}
        {!isMobile && <button data-h onClick={() => setLiveEnabled(v => !v)} title="Toggle live data" style={{ background: liveEnabled ? "#E8E0F5" : "#fafbfc", border: `1px solid ${liveEnabled ? "#7C6FE044" : "#d1d5db"}`, color: liveEnabled ? "#7C6FE0" : "#6b7280", borderRadius: 8, padding: "0 10px", height: 34, fontSize: "0.65rem", fontFamily: "'Inter', sans-serif", fontWeight: 700, letterSpacing: "0.08em", transition: "all 0.2s", display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ width: 6, height: 6, borderRadius: "50%", background: liveEnabled ? "#7C6FE0" : "#9ca3af", boxShadow: liveEnabled ? "0 0 8px #7C6FE0" : "none", animation: liveEnabled ? "livePulse 1.5s ease infinite" : "none" }} />LIVE
        </button>}

        {/* Stats & Account */}
        <button data-h onClick={() => setShowStats(true)} title="Account Stats" style={{ background: "#fafbfc", border: "1px solid #d1d5db", color: "#4b5563", borderRadius: 8, padding: "0 10px", height: isMobile ? 30 : 34, fontSize: "0.75rem", transition: "all 0.2s" }}>🧑</button>

        {/* API Keys — hidden on mobile */}
        {!isMobile && <button data-h onClick={() => setShowApiKeys(true)} title="API Keys" style={{ background: "#fafbfc", border: "1px solid #d1d5db", color: "#4b5563", borderRadius: 8, padding: "0 10px", height: 34, fontSize: "0.65rem", fontFamily: "'Inter', sans-serif", fontWeight: 700, letterSpacing: "0.05em", transition: "all 0.2s" }}>API</button>}

        {/* Auto scroll — hidden on mobile */}
        {!isMobile && <button data-h onClick={() => setAutoScroll(v => !v)} style={{ background: autoScroll ? "#E8E0F5" : "#fafbfc", border: `1px solid ${autoScroll ? "#7C6FE044" : "#d1d5db"}`, color: autoScroll ? "#7C6FE0" : "#6b7280", borderRadius: 8, padding: "0 10px", height: 34, fontSize: "0.65rem", fontFamily: "'Inter', sans-serif", fontWeight: 700, letterSpacing: "0.08em", transition: "all 0.2s" }}>↓ AUTO</button>}

        {/* Agent pills */}
        <div style={{ display: "flex", gap: isMobile ? 3 : 5, alignItems: "center" }}>
          {Object.values(AGENTS).map(ag => { const done = trace.find(t => t.agent === ag.id), cur = runningAgent === ag.id; return <div key={ag.id} title={ag.callsign} style={{ width: isMobile ? 22 : 28, height: isMobile ? 22 : 28, borderRadius: "50%", background: cur ? ag.color : done ? `${ag.color}20` : "#fafbfc", border: `1px solid ${cur ? ag.color : done ? ag.color + "66" : "#d1d5db"}`, color: cur ? "#fff" : done ? ag.color : "#9ca3af", fontSize: isMobile ? "0.55rem" : "0.65rem", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)", boxShadow: cur ? `0 0 18px ${ag.color}` : done ? `0 0 8px ${ag.color}44` : "none", fontFamily: "'Inter', sans-serif", animation: cur ? "glow 0.9s ease infinite" : "none" }}>{cur ? <div style={{ width: isMobile ? 7 : 10, height: isMobile ? 7 : 10, border: "2px solid #fff3", borderTopColor: "#fff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /> : ag.avatar}</div>; })}
        </div>
        {(trace.length > 0 || running) && <TBtn active={rightOpen} onClick={() => setRightOpen(v => !v)} label={rightOpen ? "▸" : "◂"} title="Toggle agent status" />}
      </div>

      {/* ═══ Body ═════════════════════════════════════════════════════════════ */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden", height: isMobile ? "calc(100vh - 48px)" : "calc(100vh - 57px)", position: "relative" }}>

        {/* ─── Mobile sidebar overlay backdrop ─── */}
        {isMobile && (leftOpen || rightOpen) && <div className="mobile-sidebar-overlay" onClick={() => { setLeftOpen(false); setRightOpen(false); }} />}

        {/* ─── Left Sidebar ──────────────────────────────────────────────────── */}
        <Sidebar open={leftOpen} width={258} side="left" isMobile={isMobile} onClose={() => setLeftOpen(false)}>
          <div style={{ padding: "14px 12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}><span style={{ fontSize: "0.65rem", color: "#4b5563", letterSpacing: "0.2em", fontFamily: "'Inter', sans-serif" }}>DEBATE HISTORY</span>{history.length > 0 && <button data-h onClick={() => setConfirmDel("__ALL__")} style={{ background: "none", border: "1px solid #e5737322", color: "#e5737377", borderRadius: 5, padding: "2px 7px", fontSize: "0.65rem", fontFamily: "'Inter', sans-serif", transition: "all 0.2s" }} onMouseEnter={e => e.currentTarget.style.color = "#e57373"} onMouseLeave={e => e.currentTarget.style.color = "#e5737377"}>CLEAR ALL</button>}</div>
            {history.length > 0 && <div style={{ position: "relative", marginBottom: 12 }}><input type="text" placeholder="Search…" value={searchQ} onChange={e => setSearchQ(e.target.value)} style={{ width: "100%", background: "#fafbfc", border: "1px solid #d1d5db", borderRadius: 8, padding: "6px 10px 6px 28px", fontSize: "0.63rem", color: "#374151", fontFamily: "'Inter', sans-serif", outline: "none", transition: "border 0.2s" }} onFocus={e => e.currentTarget.style.borderColor = "#7C6FE044"} onBlur={e => e.currentTarget.style.borderColor = "#d1d5db"} /><span style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: "#4b5563", fontSize: "0.65rem" }}>⌕</span>{searchQ && <button data-h onClick={() => setSearchQ("")} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "#374151", fontSize: 10 }}>✕</button>}</div>}
            {history.length === 0 ? <div style={{ textAlign: "center", padding: "40px 10px" }}><div style={{ fontSize: "2rem", opacity: 0.08, marginBottom: 10 }}>⊘</div><div style={{ fontSize: "0.7rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>No debates yet</div></div>
              : filteredHistory.length === 0 ? <div style={{ textAlign: "center", padding: "20px 10px", fontSize: "0.7rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>No results</div>
                : filteredHistory.map(item => <HistItem key={item.id} item={item} active={active?.id === item.id} onClick={() => loadItem(item)} onDelete={() => setConfirmDel(item.id)} />)}
          </div>
        </Sidebar>

        {/* ─── Main Content ──────────────────────────────────────────────────── */}
        <div ref={mainRef} style={{ flex: 1, overflow: "hidden auto", padding: isMobile ? "12px 10px" : isTablet ? "18px 20px" : "24px 30px", scrollBehavior: "smooth" }}>

          {/* Input Card */}
          <div style={{ background: "#ffffff", border: "1px solid #e5e7eb", borderRadius: isMobile ? 12 : 16, padding: isMobile ? 12 : 20, marginBottom: isMobile ? 14 : 24, boxShadow: running ? "0 0 60px #7C6FE00e,inset 0 0 40px #7C6FE006" : "none", transition: "box-shadow 0.7s ease" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: "0.65rem", color: "#4b5563", letterSpacing: "0.2em", fontFamily: "'Inter', sans-serif" }}>QUESTION INPUT</span>
                {detectedType && liveEnabled && <span style={{ fontSize: "0.65rem", background: `${TYPE_COLORS[detectedType]}18`, border: `1px solid ${TYPE_COLORS[detectedType]}44`, color: TYPE_COLORS[detectedType], padding: "2px 7px", borderRadius: 4, fontFamily: "'Inter', sans-serif", letterSpacing: "0.1em", display: "flex", alignItems: "center", gap: 4 }}><span>{TYPE_ICONS[detectedType]}</span>{detectedType.toUpperCase()}</span>}
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <span style={{ fontSize: "0.65rem", color: wordCount > 500 ? "#e57373" : wordCount > 200 ? "#E8925A" : "#9ca3af", fontFamily: "'Inter', sans-serif", transition: "color 0.3s" }}>{wordCount}w · {q.length}c</span>
                {q && !running && <button data-h onClick={() => setQ("")} style={{ background: "none", border: "1px solid #d1d5db", color: "#4b5563", borderRadius: 5, padding: "2px 8px", fontSize: "0.65rem", fontFamily: "'Inter', sans-serif", transition: "all 0.2s" }}>CLEAR</button>}
              </div>
            </div>

            <div style={{ position: "relative", width: "100%", minHeight: 88 }}>
              {!q && !running && <AnimatedPlaceholder user={user} isMobile={isMobile} />}
              <textarea value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) runDebate(); }} disabled={running} style={{ width: "100%", height: "100%", minHeight: isMobile ? 60 : 88, background: "transparent", border: "none", color: "#1f2937", fontSize: isMobile ? "0.82rem" : "0.9rem", resize: "vertical", lineHeight: 1.7, fontFamily: "'Inter', sans-serif", opacity: running ? 0.45 : 1, transition: "opacity 0.3s", outline: "none", position: "relative", zIndex: 2 }} />
            </div>

            {/* Live data badge */}
            {liveEnabled && !ragStatus.indexed && (liveLoading || (liveData && q.trim().length > 8)) && (
              <div style={{ marginTop: 12, marginBottom: 4 }}><LiveDataBadge data={liveData} loading={liveLoading} /></div>
            )}

            {/* Model Selector + File Upload + Actions row */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: isMobile ? "stretch" : "center", marginTop: isMobile ? 10 : 14, flexWrap: "wrap", gap: isMobile ? 6 : 8, flexDirection: isMobile ? "column" : "row" }}>
              <div style={{ display: "flex", gap: isMobile ? 6 : 8, alignItems: "center", flexWrap: "wrap" }}>
                <ModelSelector selectedModel={selectedModel} onModelChange={setSelectedModel} />
                <FileUpload ragStatus={ragStatus} onStatusChange={refreshRagStatus} showToast={showToast} />
                {!isMobile && <ImageUpload onImageContext={setImageContext} imageContext={imageContext} showToast={showToast} />}
                {!isMobile && <span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>⌘+Enter</span>}
                {voiceSupported && <button data-h onClick={listening ? stopVoice : startVoice} disabled={running} style={{ background: listening ? "#f3e5f5" : "#fafbfc", border: `1px solid ${listening ? "#ce93d8" : "#d1d5db"}`, color: listening ? "#9c27b0" : "#374151", borderRadius: 8, padding: "6px 12px", fontSize: "0.7rem", fontFamily: "'Inter', sans-serif", fontWeight: 700, display: "flex", alignItems: "center", gap: 6, transition: "all 0.25s", boxShadow: listening ? "0 0 16px #ce93d844" : "none", animation: listening ? "voicePulse 1s ease infinite" : "none" }}><span style={{ fontSize: "0.8rem" }}>{listening ? "⏹" : "🎙"}</span>{listening ? "STOP" : "VOICE"}</button>}
                {active && !running && <button data-h onClick={() => runDebate(active.question)} style={{ background: "#fafbfc", border: "1px solid #d1d5db", color: "#374151", borderRadius: 8, padding: "6px 12px", fontSize: "0.7rem", fontFamily: "'Inter', sans-serif", display: "flex", alignItems: "center", gap: 6, transition: "all 0.2s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = "#7C6FE044"; e.currentTarget.style.color = "#7C6FE0"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = "#d1d5db"; e.currentTarget.style.color = "#374151"; }}>↺ RE-RUN</button>}
                {active && answer && <button data-h onClick={() => exportDebate(active, AGENTS)} style={{ background: "#fafbfc", border: "1px solid #d1d5db", color: "#374151", borderRadius: 8, padding: "6px 12px", fontSize: "0.7rem", fontFamily: "'Inter', sans-serif", display: "flex", alignItems: "center", gap: 6, transition: "all 0.2s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = "#4ECAA044"; e.currentTarget.style.color = "#4ECAA0"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = "#d1d5db"; e.currentTarget.style.color = "#374151"; }}>↧ EXPORT</button>}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {running && (
                  <button data-h onClick={cancelDebate} style={{ background: "#fce4ec", border: "1px solid #e5737355", color: "#c62828", borderRadius: 12, padding: "10px 18px", fontSize: "0.72rem", fontWeight: 700, fontFamily: "'Inter', sans-serif", letterSpacing: "0.07em", transition: "all 0.3s", display: "flex", alignItems: "center", gap: 8, boxShadow: "0 2px 12px #e5737322" }} onMouseEnter={e => e.currentTarget.style.boxShadow = "0 4px 24px #e5737344"} onMouseLeave={e => e.currentTarget.style.boxShadow = "0 2px 12px #e5737322"}>
                    ⏹ TERMINATE
                  </button>
                )}
                <button data-h onClick={() => runDebate()} disabled={running || !q.trim()} style={{ background: running ? "#e5e7eb" : "linear-gradient(135deg,#6B61CC,#7C6FE0,#9B8FE8)", color: running ? "#9ca3af" : "#ffffff", border: "none", borderRadius: 12, padding: isMobile ? "8px 14px" : "10px 24px", fontSize: isMobile ? "0.65rem" : "0.72rem", fontWeight: 700, fontFamily: "'Inter', sans-serif", letterSpacing: "0.07em", opacity: !q.trim() && !running ? 0.3 : 1, transition: "all 0.3s cubic-bezier(0.4,0,0.2,1)", boxShadow: running || !q.trim() ? "none" : "0 4px 24px #7C6FE055,0 1px 0 #ffffff22 inset", display: "flex", alignItems: "center", gap: 9, flex: isMobile ? 1 : "none", justifyContent: "center" }} onMouseEnter={e => { if (!running && q.trim()) e.currentTarget.style.boxShadow = "0 6px 32px #7C6FE088,0 1px 0 #ffffff22 inset"; }} onMouseLeave={e => { if (!running && q.trim()) e.currentTarget.style.boxShadow = "0 4px 24px #7C6FE055,0 1px 0 #ffffff22 inset"; }}>
                  {running && <div style={{ width: 12, height: 12, border: "2px solid #ffffff22", borderTopColor: "#ffffff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />}
                  {running ? "DEBATING…" : isMobile ? "DEBATE" : "INITIATE DEBATE"}
                </button>
              </div>
            </div>
          </div>

          {/* ★ FINAL ANSWER — pinned at TOP (after input, before debate) ★ */}
          <FinalAnswer
            answer={answer}
            decision={decision}
            uncertainty={unc}
            ragSources={ragSources}
            onCopy={copyAnswer}
            onExport={() => active && exportDebate(active, AGENTS)}
            active={active}
          />

          {/* Debate Timeline (streams live, appears BELOW final answer) */}
          {(trace.length > 0 || running) && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: "0.65rem", color: "#4b5563", letterSpacing: "0.2em", fontFamily: "'Inter', sans-serif" }}>AGENT DEBATE TRANSCRIPT</span>
                  {active?.liveType && <span style={{ fontSize: "0.65rem", background: `${TYPE_COLORS[active.liveType] || "#7C6FE0"}18`, border: `1px solid ${TYPE_COLORS[active.liveType] || "#7C6FE0"}33`, color: TYPE_COLORS[active.liveType] || "#7C6FE0", padding: "2px 7px", borderRadius: 4, fontFamily: "'Inter', sans-serif" }}>{TYPE_ICONS[active.liveType] || "📡"} {active.liveType?.toUpperCase()} DATA INJECTED</span>}
                  {ragSources.length > 0 && <span style={{ fontSize: "0.65rem", background: "#e8f5e9", border: "1px solid #4ECAA033", color: "#4ECAA0", padding: "2px 7px", borderRadius: 4, fontFamily: "'Inter', sans-serif" }}>📎 RAG GROUNDED</span>}
                </div>
                {running && <span style={{ fontSize: "0.65rem", color: "#7C6FE0", fontFamily: "'Inter', sans-serif", animation: "skp 1.5s ease infinite" }}>● DEBATING IN PROGRESS…</span>}
              </div>

              {/* RAG Sources Badge */}
              {ragSources.length > 0 && <RAGSourcesBadge sources={ragSources} fileName={ragStatus.fileName} />}

              {/* Agent debate cards */}
              {trace.map((step, i) => <DebateCard key={step.agent} step={step} idx={i} />)}

              {/* Loading placeholder for current agent */}
              {running && runningAgent && !trace.find(t => t.agent === runningAgent) && (
                <div>{trace.length > 0 && <div style={{ display: "flex", justifyContent: "center" }}><div style={{ width: 2, height: 28, background: `linear-gradient(to bottom,${trace[trace.length - 1] ? AGENTS[trace[trace.length - 1].agent]?.color + "55" : "#d1d5db"},${AGENTS[runningAgent]?.color}55)` }} /></div>}
                  <div className={`agent-bubble ${runningAgent === "ALPHA" ? "alpha" : runningAgent === "VICTOR" ? "victor" : "tango"}`} style={{ background: AGENTS[runningAgent]?.pastel, borderLeft: `4px solid ${AGENTS[runningAgent]?.color}`, borderRadius: 16, overflow: "hidden", animation: "bubbleIn 0.4s ease" }}>
                    <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 14 }}>
                      <div style={{ width: 46, height: 46, borderRadius: 13, border: `2px solid ${AGENTS[runningAgent]?.color}`, background: `${AGENTS[runningAgent]?.color}15`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.2rem", color: AGENTS[runningAgent]?.color, fontWeight: 900, fontFamily: "'Inter', sans-serif", boxShadow: `0 0 20px ${AGENTS[runningAgent]?.color}44` }}>{AGENTS[runningAgent]?.avatar}</div>
                      <div style={{ flex: 1 }}><div style={{ fontSize: "0.88rem", fontFamily: "'Syne',sans-serif", fontWeight: 900, color: AGENTS[runningAgent]?.color, marginBottom: 6 }}>{AGENTS[runningAgent]?.callsign}</div><div className="skeleton" style={{ height: 8, width: 200 }} /></div>
                      <div style={{ width: 16, height: 16, border: `2px solid ${AGENTS[runningAgent]?.color}44`, borderTopColor: AGENTS[runningAgent]?.color, borderRadius: "50%", animation: "spin 0.9s linear infinite" }} />
                    </div>
                    {/* Typing indicator */}
                    <div className="typing-indicator">
                      <div className="dot" style={{ background: AGENTS[runningAgent]?.color }} />
                      <div className="dot" style={{ background: AGENTS[runningAgent]?.color }} />
                      <div className="dot" style={{ background: AGENTS[runningAgent]?.color }} />
                      <span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif", marginLeft: 6 }}>{AGENTS[runningAgent]?.callsign} is thinking…</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}

          {/* Empty state */}
          {!answer && !running && (
            <div style={{ textAlign: "center", padding: isMobile ? "20px 10px" : "44px 20px", animation: "fadeUp 0.7s ease" }}>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: isMobile ? 12 : 20 }}>{Object.values(AGENTS).map(ag => <div key={ag.id} style={{ width: isMobile ? 40 : 52, height: isMobile ? 40 : 52, borderRadius: isMobile ? 12 : 15, background: ag.pastel, border: `2px solid ${ag.color}33`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: isMobile ? "1rem" : "1.4rem", color: `${ag.color}88`, fontWeight: 900, fontFamily: "'Inter', sans-serif" }}>{ag.avatar}</div>)}</div>
              <div style={{ fontSize: isMobile ? "0.78rem" : "0.88rem", color: "#1f2937", fontFamily: "'Syne',sans-serif", fontWeight: 800, marginBottom: 6 }}>No more hallucinated answers</div>
              <div style={{ fontSize: "0.62rem", color: "#4b5563", lineHeight: 2, fontFamily: "'Inter', sans-serif", marginBottom: 10 }}>{isMobile ? "Alpha · Victor · Tango" : "Agent-Alpha forms a hypothesis · Agent-Victor challenges it · Agent-Tango synthesizes the truth"}</div>

              {/* Live data sources grid */}
              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2,1fr)" : "repeat(3,1fr)", gap: isMobile ? 6 : 8, maxWidth: 520, margin: "0 auto 22px", padding: isMobile ? "10px" : "14px", background: "#ffffff", borderRadius: 14, border: "1px solid #e5e7eb" }}>
                <div style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif", letterSpacing: "0.15em", gridColumn: "1/-1", marginBottom: 6, textAlign: "left" }}>LIVE DATA SOURCES (auto-detected)</div>
                {[{ icon: "₿", label: "Crypto", sub: "Binance", color: "#f59e0b", key: false }, { icon: "📈", label: "Stocks", sub: "Finnhub", color: "#10b981", key: true }, { icon: "🌤", label: "Weather", sub: "Open-Meteo", color: "#38bdf8", key: false }, { icon: "📰", label: "News", sub: "GNews", color: "#e879f9", key: true }, { icon: "🔭", label: "Science", sub: "NASA", color: "#6366f1", key: false }, { icon: "📖", label: "General", sub: "Wikipedia", color: "#a78bfa", key: false }].map(s => (
                  <div key={s.label} style={{ padding: "8px 10px", background: "#fafbfc", borderRadius: 10, border: `1px solid ${s.color}22`, textAlign: "left" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 3 }}><span style={{ fontSize: "0.75rem" }}>{s.icon}</span><span style={{ fontSize: "0.65rem", color: s.color, fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>{s.label}</span>{s.key && <span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif", marginLeft: "auto" }}>key req.</span>}</div>
                    <div style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>{s.sub}</div>
                  </div>
                ))}
              </div>

              {/* Suggestions */}
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
                {SUGGESTIONS.map(s => <button data-h key={s} onClick={() => setQ(s)} style={{ background: "#ffffff", border: "1px solid #e5e7eb", color: "#4b5563", padding: "8px 15px", borderRadius: 22, fontSize: "0.62rem", fontFamily: "'Inter', sans-serif", transition: "all 0.22s" }} onMouseEnter={e => { e.currentTarget.style.borderColor = "#7C6FE033"; e.currentTarget.style.color = "#6b7280"; e.currentTarget.style.background = "#E8E0F5"; }} onMouseLeave={e => { e.currentTarget.style.borderColor = "#e5e7eb"; e.currentTarget.style.color = "#6b7280"; e.currentTarget.style.background = "#ffffff"; }}>{s}</button>)}
              </div>
            </div>
          )}
        </div>

        {/* ─── Right Sidebar ─────────────────────────────────────────────────── */}
        {(trace.length > 0 || running) && (
          <Sidebar open={rightOpen} width={290} side="right" isMobile={isMobile} onClose={() => setRightOpen(false)}>
            <div style={{ padding: "16px 12px" }}>
              <div style={{ fontSize: "0.65rem", color: "#4b5563", letterSpacing: "0.2em", marginBottom: 16, paddingLeft: 4, fontFamily: "'Inter', sans-serif" }}>AGENT STATUS</div>
              <div style={{ display: "flex", flexDirection: "column", marginBottom: 18 }}>
                {Object.values(AGENTS).map((ag, i) => {
                  const done = trace.find(t => t.agent === ag.id), cur = runningAgent === ag.id; return (
                    <div key={ag.id} style={{ display: "flex", alignItems: "flex-start", gap: 0 }}>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginRight: 10, width: 24, flexShrink: 0 }}>
                        <div style={{ width: 24, height: 24, borderRadius: "50%", background: cur ? ag.color : done ? `${ag.color}22` : "#fafbfc", border: `2px solid ${cur ? ag.color : done ? ag.color + "66" : "#d1d5db"}`, color: cur ? "#fff" : done ? ag.color : "#9ca3af", fontSize: "0.65rem", fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter', sans-serif", transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)", boxShadow: cur ? `0 0 16px ${ag.color}` : done ? `0 0 8px ${ag.color}44` : "none", animation: cur ? "glow 0.9s ease infinite" : "none" }}>
                          {cur ? <div style={{ width: 8, height: 8, border: "2px solid #fff3", borderTopColor: "#fff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} /> : ag.avatar}
                        </div>
                        {i < 2 && <div style={{ width: 2, height: 20, background: done ? `${ag.color}44` : "#d1d5db", transition: "background 0.5s", marginTop: 1 }} />}
                      </div>
                      <div style={{ flex: 1, paddingBottom: i < 2 ? 20 : 0 }}>
                        <div style={{ fontSize: "0.7rem", color: cur ? ag.color : done ? ag.color : "#9ca3af", fontWeight: 700, fontFamily: "'Inter', sans-serif", transition: "color 0.3s" }}>{ag.callsign}</div>
                        <div style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>{ag.role}</div>
                        {done && <div style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif", marginTop: 2 }}>conf: {((done.confidence || 0) * 100).toFixed(0)}%</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ height: "1px", background: "#e5e7eb", marginBottom: 14 }} />
              {trace.map(step => <MiniAgentCard key={step.agent} step={step} loading={false} />)}
              {running && runningAgent && !trace.find(t => t.agent === runningAgent) && <MiniAgentCard step={{ agent: runningAgent }} loading={true} />}
              {decision && !running && (
                <div style={{ background: "#e8f5e9", border: "1px solid #4ECAA033", borderRadius: 12, padding: 14, marginTop: 8, animation: "debateIn 0.45s cubic-bezier(0.34,1.56,0.64,1) both" }}>
                  <div style={{ fontSize: "0.65rem", color: "#4b5563", letterSpacing: "0.15em", marginBottom: 10, fontFamily: "'Inter', sans-serif" }}>FINAL CONSENSUS</div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}><Badge d={decision} /><span style={{ fontSize: "0.65rem", color: "#4b5563", fontFamily: "'Inter', sans-serif" }}>U={((unc || 0) * 100).toFixed(1)}%</span></div>
                  <p style={{ fontSize: "0.62rem", color: "#374151", lineHeight: 1.7, margin: 0, fontFamily: "'Inter', sans-serif" }}>
                    {decision === "ACCEPT" && "All three agents converged. High confidence answer."}
                    {decision === "ABSTAIN" && "Significant divergence detected. Treat with caution."}
                    {decision === "CONTINUE" && "Moderate consensus. Consider deeper analysis."}
                  </p>
                </div>
              )}
            </div>
          </Sidebar>
        )}
      </div>

      {/* Modals & Toasts */}
      {confirmDel && <ConfirmModal message={confirmDel === "__ALL__" ? "Delete ALL debate history? This cannot be undone." : "Delete this debate from history?"} onConfirm={() => confirmDel === "__ALL__" ? clearAll() : deleteItem(confirmDel)} onCancel={() => setConfirmDel(null)} />}
      {showApiKeys && <ApiKeysPanel onClose={() => setShowApiKeys(false)} />}
      {showStats && <StatsPanel onClose={() => setShowStats(false)} user={user} onLogout={() => { setShowStats(false); handleLogout(); }} />}
      {toast && <Toast msg={toast.msg} ok={toast.ok} onDone={() => setToast(null)} />}
    </div>
  );
}
