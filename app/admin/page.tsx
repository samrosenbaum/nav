"use client";

import { useState } from "react";

/** Paste the V agent's launch roundup here to generate this week's digest + quiz. */
export default function Admin() {
  const [text, setText] = useState("");
  const [secret, setSecret] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setStatus("Turning launches into talk tracks and a quiz… (~30-60s)");
    const res = await fetch("/api/ingest", {
      method: "POST",
      headers: secret ? { authorization: `Bearer ${secret}` } : {},
      body: text,
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    setStatus(
      res.ok
        ? `✅ Loaded ${body.weekId}: ${body.launches.length} launches (${body.launches.join(", ")}), ${body.quiz} quiz questions.`
        : `❌ ${res.status} ${body.error ?? res.statusText}`,
    );
  };

  return (
    <div className="wrap">
      <h1>▲ NAV admin</h1>
      <p className="muted">
        Paste the V agent's launch output (any format: markdown, JSON, a Slack message). NAV turns it into
        plain-English explainers, talk tracks and a quiz. Then open <a href="/">the app</a>.
      </p>
      <textarea placeholder="Paste this week's launches…" value={text} onChange={(e) => setText(e.target.value)} />
      <div style={{ height: 12 }} />
      <input placeholder="Ingest secret (if NAV_INGEST_SECRET is set)" value={secret} onChange={(e) => setSecret(e.target.value)} type="password" />
      <div style={{ height: 12 }} />
      <button className="btn" disabled={busy || text.trim().length < 20} onClick={submit}>
        {busy ? "Generating…" : "Generate this week's digest"}
      </button>
      {status ? <p style={{ marginTop: 16 }}>{status}</p> : null}
    </div>
  );
}
