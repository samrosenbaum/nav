import { createClient } from "redis";
import type { StoredDigest } from "./digest-schema";

/**
 * NAV's own data: digests, quiz answers, leaderboards, streaks.
 * Game state lives in lib/game.ts. Chat SDK keeps its thread state in the
 * same Redis via its own connection.
 * Provision via the Vercel Marketplace (Redis) and set REDIS_URL.
 */
export const redis = createClient({ url: process.env.REDIS_URL });
redis.on("error", (err) => console.error("[redis]", err));

let connecting: Promise<unknown> | undefined;
export async function db() {
  if (!redis.isOpen) connecting ??= redis.connect();
  await connecting;
  return redis;
}

const k = {
  digest: (week: string) => `nav:digest:${week}`,
  latest: "nav:digest:latest",
  sentAt: (week: string) => `nav:digest:${week}:sent-at`,
  covered: "nav:covered-launches",
};

// ---------- digests ----------

export async function saveDigest(digest: StoredDigest) {
  const r = await db();
  await r.set(k.digest(digest.weekId), JSON.stringify(digest));
  await r.set(k.latest, digest.weekId);
  const names = digest.launches.map((l) => l.name.toLowerCase());
  if (names.length) await r.sAdd(k.covered, names);
}

export async function getDigest(week?: string): Promise<StoredDigest | null> {
  const r = await db();
  const id = week ?? (await r.get(k.latest));
  if (!id) return null;
  const raw = await r.get(k.digest(id));
  return raw ? (JSON.parse(raw) as StoredDigest) : null;
}

export async function markSent(week: string) {
  await (await db()).set(k.sentAt(week), new Date().toISOString());
}

export async function getSentAt(week: string): Promise<string | null> {
  return (await db()).get(k.sentAt(week));
}

/** Launch names already covered in earlier digests, so the agent doesn't repeat itself. */
export async function getCoveredLaunches(): Promise<string[]> {
  return (await db()).sMembers(k.covered);
}

// ---------- V feed ----------

/** ts of the last V digest we ingested, so the Friday pull is idempotent. */
export async function getLastVDigestTs(): Promise<string | null> {
  return (await db()).get("nav:v-feed:last-ts");
}
export async function setLastVDigestTs(ts: string) {
  await (await db()).set("nav:v-feed:last-ts", ts);
}
