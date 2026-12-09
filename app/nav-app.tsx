"use client";

import { useCallback, useEffect, useState } from "react";
import type { Launch } from "@/lib/digest-schema";
import type { Completion, Profile } from "@/lib/game";
import { SWAG, MAX_FREEZES } from "@/lib/swag";
import { demoAnswer, demoMe, demoRedeem, resetDemo } from "@/lib/demo-backend";

/** Live API, or the in-browser demo backend for /demo. */
function makeApi(demo: boolean) {
  const post = (url: string, body: unknown) => fetch(url, { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
  return demo
    ? {
        me: (name: string) => demoMe(name),
        answer: (_name: string, _week: string, q: number, choice: number) => demoAnswer(q, choice),
        redeem: (_name: string, itemId: string) => demoRedeem(itemId),
      }
    : {
        me: async (name: string) => {
          const res = await fetch(`/api/me?name=${encodeURIComponent(name)}`);
          return res.ok ? res.json() : null;
        },
        answer: (name: string, week: string, questionIndex: number, choice: number) =>
          post("/api/quiz/answer", { name, week, questionIndex, choice }),
        redeem: (name: string, itemId: string) => post("/api/redeem", { name, itemId }),
      };
}
type Api = ReturnType<typeof makeApi>;

type PublicQuestion = { question: string; options: string[]; launchName: string };
type Row = { name: string; score: number; me: boolean };
type State = {
  userId: string;
  syncing?: boolean;
  profile: Profile;
  answers: Record<string, boolean>;
  digest: null | {
    weekId: string;
    headline: string;
    tldr: string[];
    launches: Launch[];
    fieldNotes?: { headline: string; detail: string; url: string }[];
    upcoming?: { name: string; expectedDate: string; stage: string; tier: string; oneLiner: string; whyReps: string; url: string }[];
    quiz: PublicQuestion[];
  };
  leaderboard: { week: Row[]; allTime: Row[] };
};
type Tab = "learn" | "quiz" | "store" | "leaderboard" | "me";

const STAGE: Record<string, string> = {
  ga: "GA", beta: "Beta", preview: "Preview", private_beta: "Private beta", announced: "Announced", internal_only: "Internal", unknown: "Stage unknown",
};

export function NavApp({ demo = false }: { demo?: boolean }) {
  const [api] = useState(() => makeApi(demo));
  const nameKey = demo ? "nav:demo-name" : "nav:name";
  const [name, setName] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>("learn");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => setName(localStorage.getItem(nameKey)), [nameKey]);

  const load = useCallback(async () => {
    if (!name) return;
    const next = await api.me(name);
    if (next) setState(next as State);
  }, [name, api]);
  useEffect(() => void load(), [load]);
  // While a new V digest is being built, poll until it lands.
  useEffect(() => {
    if (!state?.syncing) return;
    const t = setTimeout(() => void load(), 8000);
    return () => clearTimeout(t);
  }, [state, load]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  if (!name) {
    return (
      <div className="wrap" style={{ maxWidth: 440, paddingTop: 80 }}>
        <div className="hero">
          <div className="big">▲</div>
          <h1>New At Vercel{demo ? " · Demo" : ""}</h1>
          <p className="muted">Learn this week's launches in 5 minutes. Keep your 🔥 streak. Earn Vercel swag.</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            localStorage.setItem(nameKey, draft.trim());
            setName(draft.trim());
          }}
        >
          <input autoFocus placeholder={demo ? "Your name (e.g. Sam)" : "Your name"} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div style={{ height: 14 }} />
          <button className="btn block">Get started</button>
        </form>
      </div>
    );
  }

  const p = state?.profile;
  const quizDone = !!p?.completedThisWeek;

  return (
    <>
      <div className="top">
        <div className="wrap">
          <div className="logo">▲ NAV</div>
          <div className={`stat flame ${p?.streak ? "" : "dim"}`} title="Weekly streak">🔥 {p?.streak ?? 0}</div>
          <div className="stat gem" title="Points to spend">💎 {p?.balance ?? 0}</div>
          <div className="stat ice" title="Streak freezes">🧊 {p?.freezes ?? 0}</div>
        </div>
      </div>

      <div className="wrap">
        {demo && state?.digest ? (
          <div className="card" style={{ borderColor: "var(--blue)", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 240 }}>
              <strong>⚡ Pulled from V's weekly sales digest</strong>
              <div className="muted" style={{ fontSize: 14 }}>
                Nov 28 – Dec 5 · {state.digest.launches.length} launches · {state.digest.fieldNotes?.length ?? 0} field notes · {state.digest.quiz.length}-question quiz. Demo mode: public changelog facts only, example field notes, progress saved in this browser.
              </div>
            </div>
            <button className="btn ghost" onClick={() => { resetDemo(); void load(); }}>Reset demo</button>
          </div>
        ) : null}
        {state?.syncing ? (
          <div className="card" style={{ borderColor: "var(--blue)" }}>⚡ New launches from V just landed. Building this week's lessons and quiz…</div>
        ) : null}
        {p?.streakAtRisk && !quizDone ? (
          <div className="card" style={{ borderColor: "#ff9600", background: "rgba(255,150,0,.08)" }}>
            <strong>🔥 Your {p.streak}-week streak is on the line!</strong> Finish this week's quiz to keep it.
          </div>
        ) : null}

        <div className="tabs">
          {(
            [
              ["learn", "📚 Learn"],
              ["quiz", quizDone ? "✅ Quiz" : "🧠 Quiz"],
              ["store", "🛍 Swag store"],
              ["leaderboard", "🏆 Leaderboard"],
              ["me", "👤 Me"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button key={t} className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>
              {label}
            </button>
          ))}
        </div>

        {!state ? (
          <p className="muted">Loading…</p>
        ) : !state.digest ? (
          <div className="card">
            <h2>No launches loaded yet</h2>
            <p className="muted">
              Paste this week's launches from the V agent at <a href="/admin">/admin</a>, or POST them to <code>/api/ingest</code>.
            </p>
          </div>
        ) : tab === "learn" ? (
          <Learn digest={state.digest} onQuiz={() => setTab("quiz")} quizDone={quizDone} />
        ) : tab === "quiz" ? (
          <Quiz api={api} state={state} name={name} onChange={load} onDone={() => setTab("store")} />
        ) : tab === "store" ? (
          <Store
            balance={p?.balance ?? 0}
            freezes={p?.freezes ?? 0}
            onRedeem={async (itemId) => {
              const r = await api.redeem(name, itemId);
              const item = SWAG.find((s) => s.id === itemId)!;
              if (r.ok) flash(item.kind === "freeze" ? "🧊 Streak Freeze equipped!" : `🎉 ${item.name} redeemed! Enablement will reach out for size + shipping.`);
              else flash(r.reason === "freeze_cap" ? "You already hold the max freezes." : "Not enough points yet. Keep that streak going! 🔥");
              await load();
            }}
          />
        ) : tab === "leaderboard" ? (
          <Leaderboard board={state.leaderboard} week={state.digest.weekId} />
        ) : (
          <Me profile={state.profile} name={name} onSignOut={() => { localStorage.removeItem(nameKey); if (demo) resetDemo(); setName(null); setState(null); }} />
        )}
      </div>
      {toast ? <div className="toast">{toast}</div> : null}
    </>
  );
}

function Learn({ digest, onQuiz, quizDone }: { digest: NonNullable<State["digest"]>; onQuiz: () => void; quizDone: boolean }) {
  return (
    <>
      <div className="card">
        <span className="pill">{digest.weekId}</span>
        <h2 style={{ marginTop: 10 }}>{digest.headline}</h2>
        <ul>{digest.tldr.map((t) => <li key={t}>{t}</li>)}</ul>
        <div style={{ marginTop: 16 }}>
          <button className="btn" onClick={onQuiz} disabled={quizDone}>
            {quizDone ? "✅ Quiz done this week" : `Take the ${digest.quiz.length}-question quiz →`}
          </button>
        </div>
      </div>

      {digest.launches.map((l) => (
        <div className="card" key={l.name}>
          <div>
            <span className="pill">{STAGE[l.releaseStage] ?? l.releaseStage}</span>
            <span className="pill">{l.category}</span>
            {l.publicStatus === "public" ? <span className="pill ok">OK to share</span> : <span className="pill warn">⚠️ Not public: don't share</span>}
          </div>
          <h2 style={{ marginTop: 10 }}>{l.name}</h2>
          <p>{l.plainEnglish}</p>
          <p className="muted"><em>Think of it like:</em> {l.analogy}</p>
          {l.technicalValue ? (<><h3>⚙️ Technical value</h3><p>{l.technicalValue}</p></>) : null}
          <h3>The pain it solves</h3>
          <p>{l.problemItSolves}</p>
          <h3>Why customers care</h3>
          <ul>{l.valueProps.map((v) => <li key={v}>{v}</li>)}</ul>
          <h3>🗣 Say this</h3>
          <div className="say">“{l.talkTrack}”</div>
          <h3>❓ Ask this</h3>
          <ul>{l.discoveryQuestions.map((q) => <li key={q}>{q}</li>)}</ul>
          <h3>Who cares · Availability</h3>
          <p>{l.whoCares.join(", ")} · {l.availability}</p>
          <details>
            <summary>Objections & gotchas</summary>
            {l.objections.map((o) => (
              <p key={o.objection}><strong>“{o.objection}”</strong><br />→ {o.response}</p>
            ))}
            {l.competitiveAngle ? <p><strong>Competitive angle:</strong> {l.competitiveAngle}</p> : null}
            {l.doNotSay.length ? (<><h3>🚫 Don't say</h3><ul>{l.doNotSay.map((d) => <li key={d}>{d}</li>)}</ul></>) : null}
            {l.internalContacts.length ? <p className="muted">Ask: {l.internalContacts.join(", ")}</p> : null}
            {l.sources.filter((s) => s.url).map((s) => <div key={s.url}><a href={s.url} target="_blank">{s.title}</a></div>)}
          </details>
        </div>
      ))}

      {digest.fieldNotes?.length ? (
        <div className="card" style={{ borderColor: "#58cc02" }}>
          <h2>💪 What's working in the field</h2>
          <p className="muted">Wins and plays from Majors and Commercial this week.</p>
          {digest.fieldNotes.map((f) => (
            <p key={f.headline}>
              <strong>{f.headline}</strong>
              <br />
              {f.detail} {f.url ? <a href={f.url} target="_blank">Slack thread →</a> : null}
            </p>
          ))}
        </div>
      ) : null}

      {digest.upcoming?.length ? (
        <div className="card" style={{ borderStyle: "dashed" }}>
          <h2>👀 Coming soon</h2>
          <p className="muted">Internal heads-up only. Don't pitch these as available yet.</p>
          {digest.upcoming.map((u) => (
            <p key={u.name}>
              <strong>{u.url ? <a href={u.url} target="_blank">{u.name}</a> : u.name}</strong>{" "}
              <span className="pill">{u.tier}</span><span className="pill">{u.stage}</span><span className="pill">{u.expectedDate}</span>
              <br />{u.oneLiner} <span className="muted">Keep in mind for: {u.whyReps}</span>
            </p>
          ))}
        </div>
      ) : null}
    </>
  );
}

type AnswerResponse = {
  status: "recorded" | "already_answered";
  correct: boolean;
  points?: number;
  completion?: Completion | null;
  correctIndex: number;
  explanation: string;
};

function Quiz({ api, state, name, onChange, onDone }: { api: Api; state: State; name: string; onChange: () => Promise<void>; onDone: () => void }) {
  const digest = state.digest!;
  const firstOpen = digest.quiz.findIndex((_, i) => !(String(i) in state.answers));
  const [index, setIndex] = useState(firstOpen === -1 ? digest.quiz.length : firstOpen);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<AnswerResponse | null>(null);
  const [completion, setCompletion] = useState<Completion | null>(null);
  const [busy, setBusy] = useState(false);

  if (completion) return <Celebrate c={completion} onStore={onDone} />;
  if (index >= digest.quiz.length) {
    return (
      <div className="card hero">
        <div className="big">✅</div>
        <h1>You're up to date!</h1>
        <p className="muted">This week's quiz is done. New launches land Monday. Your streak is safe 🔥</p>
        <button className="btn" onClick={onDone}>Visit the swag store</button>
      </div>
    );
  }

  const q = digest.quiz[index];
  const check = async () => {
    if (picked === null) return;
    setBusy(true);
    setResult((await api.answer(name, digest.weekId, index, picked)) as AnswerResponse);
    setBusy(false);
  };
  const next = async () => {
    if (result?.completion) setCompletion(result.completion);
    setIndex(index + 1);
    setPicked(null);
    setResult(null);
    await onChange();
  };

  return (
    <div className="card">
      <div className="progress"><div style={{ width: `${((index + (result ? 1 : 0)) / digest.quiz.length) * 100}%` }} /></div>
      <span className="pill">Question {index + 1} of {digest.quiz.length}</span>
      <h2 style={{ margin: "14px 0 18px", lineHeight: 1.35 }}>{q.question}</h2>
      {q.options.map((opt, i) => {
        const cls = result ? (i === result.correctIndex ? "right" : i === picked ? "wrong" : "") : i === picked ? "picked" : "";
        return (
          <button key={opt} className={`option ${cls}`} disabled={!!result} onClick={() => setPicked(i)}>
            <strong style={{ marginRight: 10 }}>{String.fromCharCode(65 + i)}</strong>{opt}
          </button>
        );
      })}
      {result ? (
        <>
          <div className={`feedback ${result.correct ? "right" : "wrong"}`}>
            <strong>
              {result.status === "already_answered"
                ? "Already answered. First answer counts!"
                : result.correct
                  ? `🎉 Nice! +${result.points} pts`
                  : `Not quite. +${result.points} pts for showing up`}
            </strong>
            <div style={{ marginTop: 6, color: "#ccc" }}>{result.explanation}</div>
          </div>
          <button className="btn block" onClick={next}>Continue</button>
        </>
      ) : (
        <button className="btn block" disabled={picked === null || busy} onClick={check}>{busy ? "Checking…" : "Check"}</button>
      )}
    </div>
  );
}

function Celebrate({ c, onStore }: { c: Completion; onStore: () => void }) {
  return (
    <div className="card hero">
      <div className="big pop">🔥</div>
      <h1>{c.streak > 1 ? `${c.streak}-week streak!` : "Streak started!"}</h1>
      <p className="muted">You got {c.correctCount}/{c.total} right{c.perfect ? ". Perfect week! 🎯" : "."}</p>
      {c.streakReset ? <p>💔 Your old streak ended, but a new one starts today.</p> : null}
      {c.freezesUsed ? <p>🧊 A streak freeze saved your streak.</p> : null}
      <p style={{ fontSize: 22, fontWeight: 800, color: "var(--blue)" }} className="pop">+{c.bonus} bonus pts</p>
      <p className="muted">
        finished{c.perfect ? " + perfect week" : ""}{c.earlyBird ? " + early bird 🐦" : ""} × {c.multiplier.toFixed(1)} streak boost
      </p>
      {c.newBadges.length ? <div className="badges" style={{ justifyContent: "center", margin: "16px 0" }}>{c.newBadges.map((b) => <span className="badge pop" key={b}>🏅 {b}</span>)}</div> : null}
      <button className="btn" onClick={onStore}>Spend points on swag →</button>
    </div>
  );
}

function Store({ balance, freezes, onRedeem }: { balance: number; freezes: number; onRedeem: (id: string) => Promise<void> }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  return (
    <>
      <div className="card">
        <h2>🛍 Swag store</h2>
        <p className="muted">You have <strong style={{ color: "var(--blue)" }}>💎 {balance} pts</strong>. Points come from quizzes, streaks and badges.</p>
      </div>
      <div className="grid">
        {SWAG.map((item) => {
          const short = item.cost - balance;
          const capped = item.kind === "freeze" && freezes >= MAX_FREEZES;
          return (
            <div className="card item" key={item.id}>
              <div className="emoji">{item.emoji}</div>
              <h2>{item.name}</h2>
              <p className="muted" style={{ minHeight: 48 }}>{item.description}</p>
              <div className="cost">💎 {item.cost}</div>
              {confirm === item.id ? (
                <>
                  <button className="btn block" onClick={async () => { setConfirm(null); await onRedeem(item.id); }}>Confirm</button>
                  <div style={{ height: 8 }} />
                  <button className="btn ghost block" onClick={() => setConfirm(null)}>Cancel</button>
                </>
              ) : (
                <button className="btn block" disabled={short > 0 || capped} onClick={() => setConfirm(item.id)}>
                  {capped ? "Max held" : short > 0 ? `${short} to go` : "Redeem"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Leaderboard({ board, week }: { board: State["leaderboard"]; week: string }) {
  const medals = ["🥇", "🥈", "🥉"];
  const list = (rows: Row[]) =>
    rows.length ? rows.map((r, i) => (
      <div className={`row ${r.me ? "me" : ""}`} key={r.name}>
        <span className="rank">{medals[i] ?? i + 1}</span>{r.name}{r.me ? " (you)" : ""}<span className="score">{r.score} XP</span>
      </div>
    )) : <p className="muted">No scores yet. Be the first!</p>;
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))" }}>
      <div className="card"><h2>🏆 This week</h2><p className="muted">{week}</p>{list(board.week)}</div>
      <div className="card"><h2>👑 All time</h2><p className="muted">Lifetime XP</p>{list(board.allTime)}</div>
    </div>
  );
}

function Me({ profile, name, onSignOut }: { profile: Profile; name: string; onSignOut: () => void }) {
  return (
    <div className="card">
      <h2>👤 {name}</h2>
      <div className="grid" style={{ margin: "16px 0" }}>
        <div><div className="muted">Streak</div><div style={{ fontSize: 28, fontWeight: 800, color: "#ff9600" }}>🔥 {profile.streak} weeks</div></div>
        <div><div className="muted">Best streak</div><div style={{ fontSize: 28, fontWeight: 800 }}>{profile.bestStreak} weeks</div></div>
        <div><div className="muted">Points to spend</div><div style={{ fontSize: 28, fontWeight: 800, color: "var(--blue)" }}>💎 {profile.balance}</div></div>
        <div><div className="muted">Lifetime XP</div><div style={{ fontSize: 28, fontWeight: 800, color: "var(--gold)" }}>{profile.xp}{profile.rank ? ` · #${profile.rank}` : ""}</div></div>
      </div>
      <h3>Badges</h3>
      <div className="badges">
        {profile.badges.length ? profile.badges.map((b) => <span className="badge" key={b}>🏅 {b}</span>) : <span className="muted">Finish a quiz to earn your first badge.</span>}
      </div>
      <h3>How points work</h3>
      <ul>
        <li>10 pts per correct answer (2 for trying)</li>
        <li>Weekly bonus: +10 for finishing, +20 for a perfect week, +10 within 24h, × your streak boost (up to 2×)</li>
        <li>Streak milestones at 4, 8, 12, 26 and 52 weeks unlock badges and +50 to +500 pts</li>
        <li>🧊 Streak freezes cover a missed week automatically</li>
      </ul>
      <div style={{ marginTop: 16 }}><button className="btn ghost" onClick={onSignOut}>Switch user</button></div>
    </div>
  );
}
