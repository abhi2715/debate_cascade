import React, { useState, useEffect } from "react";

export default function Auth({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password.trim()) {
      setError("Please fill in all fields.");
      return;
    }
    if (!isLogin && !name.trim()) {
      setError("Name is required for registration.");
      return;
    }

    setLoading(true);

    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";
      const body = isLogin
        ? { email: email.trim(), password }
        : { email: email.trim(), name: name.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        setLoading(false);
        return;
      }

      const user = {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        token: "session_" + Date.now(),
      };
      localStorage.setItem("debate_cascade_auth", JSON.stringify(user));
      onLogin(user);
    } catch (err) {
      setError("Server unavailable. Please try again.");
    }

    setLoading(false);
  };

  const keywords = [
    "NEURAL NETWORK", "LLM", "RAG PIPELINE", "VECTOR DB", "TRANSFORMERS",
    "MULTI-AGENT", "SEMANTIC SEARCH", "TENSOR", "ATTENTION", "EMBEDDINGS"
  ];

  return (
    <div
      style={{
        position: "fixed", inset: 0,
        background: "#0d0f1a",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 9999, overflow: "hidden",
        fontFamily: "'Inter', sans-serif"
      }}
    >
      <style>{`
        .gen-ai-word {
          position: absolute;
          font-family: 'IBM Plex Mono', monospace;
          color: rgba(255,255,255,0.03);
          font-weight: 900;
          white-space: nowrap;
          pointer-events: none;
          user-select: none;
          animation: slideWords linear infinite;
        }
        @keyframes slideWords {
          from { transform: translateX(100vw); }
          to { transform: translateX(-100vw); }
        }
      `}</style>
      
      {/* ─── Gen AI Floating Background ─── */}
      <div className="gen-ai-bg" style={{ pointerEvents: 'none' }}>
        <div className="orb orb-1"></div>
        <div className="orb orb-2"></div>
        <div className="orb orb-3"></div>
        <div className="orb orb-4"></div>
      </div>
      
      {/* ─── Floating Keywords ─── */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none' }}>
        {keywords.map((kw, i) => (
          <div 
            key={i} 
            className="gen-ai-word"
            style={{
              top: `${(i * 10) + 5}%`,
              fontSize: `${Math.random() * 3 + 2}rem`,
              animationDuration: `${Math.random() * 20 + 30}s`,
              animationDelay: `-${Math.random() * 20}s`
            }}
          >
            {kw}
          </div>
        ))}
      </div>

      <div
        style={{
          background: "rgba(20, 20, 35, 0.4)",
          backdropFilter: "blur(25px)",
          WebkitBackdropFilter: "blur(25px)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 24, padding: "clamp(20px, 5vw, 40px)",
          width: "92%", maxWidth: 380,
          boxShadow: "0 24px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.1)",
          transform: "translateY(0)",
          animation: "fadeUp 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)",
          position: "relative", zIndex: 10
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 30 }}>
          <div style={{ 
            fontFamily: "'Syne', sans-serif", fontWeight: 900, fontSize: "1.8rem", 
            color: "#fff", letterSpacing: "0.02em", marginBottom: 8 
          }}>
            Debate Cascade
          </div>
          <div style={{ fontSize: "0.85rem", color: "#9ca3af", letterSpacing: "0.05em" }}>
            AGENTIC INTELLIGENCE SUITE
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {!isLogin && (
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#d1d5db", marginBottom: 6, fontWeight: 600 }}>Name</label>
              <input
                autoFocus
                type="text"
                placeholder="Agent Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{
                  width: "100%", padding: "12px 14px",
                  background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 12, color: "#fff", fontSize: "0.9rem",
                  outline: "none", transition: "all 0.2s"
                }}
                onFocus={(e) => e.target.style.borderColor = "#7C6FE0"}
                onBlur={(e) => e.target.style.borderColor = "rgba(255,255,255,0.1)"}
              />
            </div>
          )}
          
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", color: "#d1d5db", marginBottom: 6, fontWeight: 600 }}>Email Address</label>
            <input
              type="email"
              placeholder="operator@cascade.ai"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                width: "100%", padding: "12px 14px",
                background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 12, color: "#fff", fontSize: "0.9rem",
                outline: "none", transition: "all 0.2s"
              }}
              onFocus={(e) => e.target.style.borderColor = "#7C6FE0"}
              onBlur={(e) => e.target.style.borderColor = "rgba(255,255,255,0.1)"}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.75rem", color: "#d1d5db", marginBottom: 6, fontWeight: 600 }}>Password</label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                width: "100%", padding: "12px 14px",
                background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 12, color: "#fff", fontSize: "0.9rem",
                outline: "none", transition: "all 0.2s",
                /* Override so password dots don't hide the cursor (as requested) */
                cursor: "none" 
              }}
              onFocus={(e) => e.target.style.borderColor = "#7C6FE0"}
              onBlur={(e) => e.target.style.borderColor = "rgba(255,255,255,0.1)"}
            />
          </div>

          {error && (
            <div style={{ color: "#e57373", fontSize: "0.75rem", background: "rgba(229,115,115,0.1)", padding: "8px 12px", borderRadius: 8, border: "1px solid rgba(229,115,115,0.2)" }}>
              ⚠ {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: 10,
              background: loading ? "rgba(124, 111, 224, 0.5)" : "linear-gradient(135deg, #7C6FE0, #9B8FE8)",
              color: "#fff", border: "none", borderRadius: 12,
              padding: "12px", fontSize: "0.9rem", fontWeight: 700,
              letterSpacing: "0.05em", transition: "all 0.3s",
              boxShadow: loading ? "none" : "0 4px 20px rgba(124, 111, 224, 0.4)",
              opacity: loading ? 0.7 : 1,
            }}
            onMouseEnter={e => !loading && (e.currentTarget.style.transform = "translateY(-2px)")}
            onMouseLeave={e => e.currentTarget.style.transform = "translateY(0)"}
          >
            {loading ? "CONNECTING…" : isLogin ? "INITIALIZE SESSION" : "REGISTER OPERATOR"}
          </button>
        </form>

        <div style={{ textAlign: "center", marginTop: 24, fontSize: "0.8rem", color: "#9ca3af" }}>
          {isLogin ? "Don't have an access code?" : "Already initialized?"}
          <button
            onClick={() => { setIsLogin(!isLogin); setError(""); }}
            style={{
              background: "none", border: "none", color: "#7C6FE0",
              fontWeight: 700, marginLeft: 6, cursor: "pointer",
              transition: "color 0.2s"
            }}
            onMouseEnter={(e) => e.target.style.color = "#9B8FE8"}
            onMouseLeave={(e) => e.target.style.color = "#7C6FE0"}
          >
            {isLogin ? "Sign Up" : "Log In"}
          </button>
        </div>
      </div>
    </div>
  );
}
