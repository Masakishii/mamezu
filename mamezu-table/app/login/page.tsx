"use client";
import { useState } from "react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const submit = async () => {
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      location.href = "/";
    } else {
      setError("パスワードが違います。");
    }
  };
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#0f172a", padding: 20 }}>
      <div style={{ background: "#fff", borderRadius: 16, padding: 24, width: "100%", maxWidth: 360 }}>
        <h1 style={{ fontSize: 20, margin: "0 0 6px" }}>豆図 表入り版</h1>
        <p style={{ color: "#64748b", fontSize: 14, margin: "0 0 16px" }}>パスワードを入力してください。</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="パスワード"
          autoComplete="current-password"
          style={{ width: "100%", padding: "12px", fontSize: 16, border: "1px solid #cbd5e1", borderRadius: 10, boxSizing: "border-box" }}
        />
        {error && <p style={{ color: "#dc2626", fontSize: 14 }}>{error}</p>}
        <button
          onClick={submit}
          style={{ width: "100%", marginTop: 14, padding: "13px", fontSize: 16, fontWeight: 700, background: "#0f172a", color: "#fff", border: 0, borderRadius: 10 }}
        >
          ログイン
        </button>
      </div>
    </main>
  );
}
