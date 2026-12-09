import { latestRepoDigest } from "./sources/v-repo";
import { fetchLatestVDigest } from "./sources/v-feed";
import { digestFromLaunchData } from "./ingest";
import { db, getLastVDigestTs, setLastVDigestTs } from "./store";

export type SyncResult =
  | { status: "ingested"; source: "repo" | "slack"; ref: string; weekId: string; launches: string[]; fieldNotes: number; quiz: number }
  | { status: "up_to_date" | "busy" | "nothing_found"; note: string };

/**
 * Brings NAV up to date with V's newest digest. Prefers the file V commits to the
 * repo (content/digests); falls back to reading V's Slack post if a token is set.
 */
export async function syncFromV(opts: { force?: boolean } = {}): Promise<SyncResult> {
  const r = await db();
  // One sync at a time (first page visits after a deploy can race).
  if (!(await r.set("nav:v-sync:lock", "1", { NX: true, EX: 300 }))) return { status: "busy", note: "A sync is already running." };
  try {
    const last = await getLastVDigestTs();
    let source: "repo" | "slack" | null = null;
    let ref = "";
    let text = "";

    const repo = await latestRepoDigest();
    if (repo && (opts.force || repo.id !== last)) {
      source = "repo";
      ref = repo.id;
      text = `Source: V's weekly sales digest (${repo.file}).\n\n${repo.text}`;
    } else if (!repo && (process.env.SLACK_USER_TOKEN || process.env.SLACK_BOT_TOKEN) && process.env.V_DIGEST_CHANNEL_ID) {
      const v = await fetchLatestVDigest();
      if (v && (opts.force || `slack:${v.ts}` !== last)) {
        source = "slack";
        ref = `slack:${v.ts}`;
        text = `Source: V's weekly sales digest posted in Slack${v.permalink ? ` (${v.permalink})` : ""}.\n\n${v.text}`;
      }
    }
    if (!source) {
      return repo || last
        ? { status: "up_to_date", note: "Latest V digest is already loaded." }
        : { status: "nothing_found", note: "No V digest yet: add content/digests/YYYY-MM-DD.md or configure the Slack feed." };
    }

    const digest = await digestFromLaunchData(text);
    await setLastVDigestTs(ref);
    return {
      status: "ingested",
      source,
      ref,
      weekId: digest.weekId,
      launches: digest.launches.map((l) => l.name),
      fieldNotes: digest.fieldNotes.length,
      quiz: digest.quiz.length,
    };
  } finally {
    await r.del("nav:v-sync:lock");
  }
}

/** Cheap check used on page loads: is there a committed V file we haven't ingested? */
export async function hasNewRepoDigest(): Promise<boolean> {
  const repo = await latestRepoDigest();
  return !!repo && repo.id !== (await getLastVDigestTs());
}
