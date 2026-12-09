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

  const pullFromV = async () => {
    setBusy(true);
    setStatus("Reading V's latest digest from Slack and building the quiz… (~30-60s)");
    const res = await fetch("/api/pull-from-v?force=1", {
      method: "POST",
      headers: secret ? { authorization: `Bearer ${secret}` } : {},
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    setStatus(
      res.ok
        ? body.status === "ingested"
          ? `✅ Pulled from V (${body.source}): ${body.weekId}, ${body.launches.length} launches, ${body.fieldNotes} field notes, ${body.quiz} quiz questions.`
          : `ℹ️ ${body.note}`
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
      <div className="card">
        <h2>Pull from V</h2>
        <p className="muted">Loads V's newest weekly digest: the file V commits to content/digests every Friday (or V's Slack post). No copy-paste needed.</p>
        <input placeholder="Admin secret (if NAV_INGEST_SECRET is set)" value={secret} onChange={(e) => setSecret(e.target.value)} type="password" />
        <div style={{ height: 12 }} />
        <button className="btn" disabled={busy} onClick={pullFromV}>{busy ? "Working…" : "⚡ Pull latest from V"}</button>
      </div>
      <p className="muted">Or paste launch data manually:</p>
      <textarea placeholder="Paste this week's launches…" value={text} onChange={(e) => setText(e.target.value)} />
      <div style={{ height: 12 }} />
      <button className="btn" disabled={busy || text.trim().length < 20} onClick={submit}>
        {busy ? "Generating…" : "Generate this week's digest"}
      </button>
      {status ? <p style={{ marginTop: 16, fontWeight: 700 }}>{status}</p> : null}
    </div>
  );
}
