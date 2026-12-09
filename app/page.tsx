import { getDigest } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Minimal web view of the latest digest, handy for sharing and for checking the agent's output. */
export default async function Home() {
  const digest = await getDigest().catch(() => null);
  return (
    <main style={{ maxWidth: 760, margin: "48px auto", padding: "0 20px", lineHeight: 1.5 }}>
      <h1>🚀 New At Vercel</h1>
      {!digest ? (
        <p>No digest yet. The scan runs Friday; reps get it Monday morning.</p>
      ) : (
        <>
          <p>
            <strong>{digest.weekId}</strong> · {digest.headline}
          </p>
          <ul>{digest.tldr.map((t) => <li key={t}>{t}</li>)}</ul>
          {digest.launches.map((l) => (
            <section key={l.name} style={{ borderTop: "1px solid #eee", paddingTop: 16, marginTop: 16 }}>
              <h2 style={{ marginBottom: 4 }}>{l.name}</h2>
              <small>
                {l.releaseStage} · {l.category} · {l.publicStatus === "public" ? "public" : "⚠️ not public"}
              </small>
              <p>{l.plainEnglish}</p>
              <p>
                <em>Say this:</em> “{l.talkTrack}”
              </p>
            </section>
          ))}
        </>
      )}
    </main>
  );
}
