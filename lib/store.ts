import { createClient } from "redis";
import type { StoredDigest } from "./digest-schema";

/**
 * NAV's own data: digests, quiz answers, leaderboards, streaks.
 * (Chat SDK keeps its thread state in the same Redis via its own connection.)
 * Provision via the Vercel Marketplace (Redis) and set REDIS_URL.
 */
export const redis = createClient({ url: process.env.REDIS_URL });
redis.on("error", (err) => console.error("[redis]", err));

let connecting: Promise<unknown> | undefined;
async function db() {
  if (!redis.isOpen) connecting ??= redis.connect();
  await connecting;
  return redis;
}

const k = {
  digest: (week: string) => `nav:digest:${week}`,
  latest: "nav:digest:latest",
  sentAt: (week: string) => `nav:digest:${week}:sent-at`,
  covered: "nav:covered-launches",
  answers: (week: string, user: string) => `nav:answers:${week}:${user}`,
  weekBoard: (week: string) => `nav:leaderboard:${week}`,
  allTime: "nav:leaderboard:all-time",
  streak: (user: string) => `nav:streak:${user}`,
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

// ---------- quiz + gamification ----------

export const POINTS = { correct: 10, firstTry: 5, perfectWeekBonus: 20 } as const;

export type AnswerResult =
  | { status: "already_answered"; correct: boolean }
  | { status: "recorded"; correct: boolean; points: number; perfectWeek: boolean };

/**
 * Records a rep's answer (first answer per question counts) and updates
 * weekly + all-time leaderboards. Returns points awarded.
 */
export async function recordAnswer(opts: {
  week: string;
  userId: string;
  questionIndex: number;
  correct: boolean;
  totalQuestions: number;
}): Promise<AnswerResult> {
  const r = await db();
  const key = k.answers(opts.week, opts.userId);
  const isNew = await r.hSetNX(key, String(opts.questionIndex), opts.correct ? "1" : "0");
  if (!isNew) {
    const prev = await r.hGet(key, String(opts.questionIndex));
    return { status: "already_answered", correct: prev === "1" };
  }
  await r.expire(key, 60 * 60 * 24 * 120);

  let points = opts.correct ? POINTS.correct + POINTS.firstTry : 0;
  const answers = await r.hGetAll(key);
  const answered = Object.values(answers);
  const perfectWeek =
    answered.length === opts.totalQuestions && answered.every((v) => v === "1");
  if (perfectWeek) {
    points += POINTS.perfectWeekBonus;
    await bumpStreak(opts.userId, opts.week);
  }
  if (points > 0) {
    await r.zIncrBy(k.weekBoard(opts.week), points, opts.userId);
    await r.zIncrBy(k.allTime, points, opts.userId);
  }
  return { status: "recorded", correct: opts.correct, points, perfectWeek };
}

async function bumpStreak(userId: string, week: string) {
  const r = await db();
  const raw = await r.get(k.streak(userId));
  const prev = raw ? (JSON.parse(raw) as { lastWeek: string; count: number }) : null;
  const count = prev && isPreviousWeek(prev.lastWeek, week) ? prev.count + 1 : 1;
  await r.set(k.streak(userId), JSON.stringify({ lastWeek: week, count }));
}

export async function getStreak(userId: string): Promise<number> {
  const raw = await (await db()).get(k.streak(userId));
  return raw ? (JSON.parse(raw) as { count: number }).count : 0;
}

function isPreviousWeek(prev: string, current: string) {
  const [py, pw] = prev.split("-W").map(Number);
  const [cy, cw] = current.split("-W").map(Number);
  return (py === cy && pw === cw - 1) || (py === cy - 1 && cw === 1 && pw >= 52);
}

export async function getLeaderboard(scope: "week" | "all-time", week?: string, limit = 10) {
  const r = await db();
  const key = scope === "week" ? k.weekBoard(week!) : k.allTime;
  return r.zRangeWithScores(key, 0, limit - 1, { REV: true });
}
