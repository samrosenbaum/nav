import { db } from "./store";
import { getSwagItem, MAX_FREEZES } from "./swag";

/**
 * Duolingo-style game layer.
 *
 * - XP: lifetime points, drives leaderboards. Never goes down.
 * - Balance: spendable points for the swag store. Earned 1:1 with XP.
 * - Streak: consecutive weekly quizzes completed. Streak Freezes cover missed weeks.
 * - Weekly bonus on quiz completion is multiplied by your streak (up to 2x).
 * - Badges at streak milestones and firsts.
 */
export const POINTS = {
  correct: 10,
  wrong: 2, // still showed up
  completion: 10,
  perfect: 20,
  earlyBird: 10, // finished within 24h of the Monday send
} as const;

export const MILESTONES: Record<number, { badge: string; bonus: number }> = {
  4: { badge: "🔥 On Fire (4-week streak)", bonus: 50 },
  8: { badge: "⚡ Unstoppable (8-week streak)", bonus: 100 },
  12: { badge: "🏆 Quarter Champ (12-week streak)", bonus: 150 },
  26: { badge: "💎 Half-Year Hero (26-week streak)", bonus: 300 },
  52: { badge: "👑 NAV Legend (52-week streak)", bonus: 500 },
};
export const BADGES = {
  firstQuiz: "🐣 First Quiz",
  perfect: "🎯 Sharpshooter (perfect week)",
  earlyBird: "🐦 Early Bird",
} as const;

export const streakMultiplier = (streak: number) => 1 + Math.min(Math.max(streak - 1, 0), 10) * 0.1;

const k = {
  user: (u: string) => `nav:user:${u}`,
  badges: (u: string) => `nav:badges:${u}`,
  answers: (w: string, u: string) => `nav:answers:${w}:${u}`,
  completed: (w: string, u: string) => `nav:completed:${w}:${u}`,
  weekBoard: (w: string) => `nav:leaderboard:${w}`,
  allTime: "nav:leaderboard:all-time",
  redemptions: "nav:redemptions",
};

/** "2026-W50" -> a monotonically increasing week number (weeks since epoch of that ISO week's Monday). */
export function weekNumber(weekId: string): number {
  const [y, w] = weekId.split("-W").map(Number);
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() || 7) - 1) * 86_400_000 + (w - 1) * 7 * 86_400_000);
  return Math.round(monday.getTime() / (7 * 86_400_000));
}

async function award(userId: string, week: string, points: number) {
  if (points <= 0) return;
  const r = await db();
  await Promise.all([
    r.hIncrBy(k.user(userId), "xp", points),
    r.hIncrBy(k.user(userId), "balance", points),
    r.zIncrBy(k.weekBoard(week), points, userId),
    r.zIncrBy(k.allTime, points, userId),
  ]);
}

async function addBadge(userId: string, badge: string): Promise<boolean> {
  return (await (await db()).sAdd(k.badges(userId), badge)) === 1;
}

export type Completion = {
  streak: number;
  multiplier: number;
  bonus: number;
  perfect: boolean;
  earlyBird: boolean;
  freezesUsed: number;
  streakReset: boolean;
  newBadges: string[];
  correctCount: number;
  total: number;
};

export type AnswerResult =
  | { status: "already_answered"; correct: boolean }
  | { status: "recorded"; correct: boolean; points: number; completion: Completion | null };

/** Records a rep's first answer to a question, awards points, and finalizes the week when all questions are answered. */
export async function recordAnswer(opts: {
  week: string;
  userId: string;
  questionIndex: number;
  correct: boolean;
  totalQuestions: number;
  sentAt?: string | null;
}): Promise<AnswerResult> {
  const r = await db();
  const key = k.answers(opts.week, opts.userId);
  const isNew = await r.hSetNX(key, String(opts.questionIndex), opts.correct ? "1" : "0");
  if (!isNew) {
    return { status: "already_answered", correct: (await r.hGet(key, String(opts.questionIndex))) === "1" };
  }
  await r.expire(key, 60 * 60 * 24 * 180);
  const points = opts.correct ? POINTS.correct : POINTS.wrong;
  await award(opts.userId, opts.week, points);

  const answers = Object.values(await r.hGetAll(key));
  let completion: Completion | null = null;
  if (answers.length >= opts.totalQuestions) {
    // NX guard: concurrent clicks can't finalize the same week twice.
    const first = await r.set(k.completed(opts.week, opts.userId), new Date().toISOString(), { NX: true });
    if (first) completion = await finalizeWeek(opts, answers);
  }
  return { status: "recorded", correct: opts.correct, points, completion };
}

async function finalizeWeek(
  opts: { week: string; userId: string; totalQuestions: number; sentAt?: string | null },
  answers: string[],
): Promise<Completion> {
  const r = await db();
  const u = k.user(opts.userId);
  const profile = await r.hGetAll(u);
  const prevStreak = Number(profile.streak ?? 0);
  let freezes = Number(profile.freezes ?? 0);
  const lastWeek = profile.lastWeek;

  // ---- streak ----
  let streak = 1;
  let freezesUsed = 0;
  let streakReset = false;
  if (lastWeek) {
    const gap = weekNumber(opts.week) - weekNumber(lastWeek);
    if (gap <= 0) streak = prevStreak; // late quiz for an older week: no change
    else if (gap === 1) streak = prevStreak + 1;
    else if (gap - 1 <= freezes) {
      freezesUsed = gap - 1;
      freezes -= freezesUsed;
      streak = prevStreak + 1;
    } else {
      streakReset = prevStreak > 0;
    }
  }
  const advance = !lastWeek || weekNumber(opts.week) > weekNumber(lastWeek);

  // ---- weekly bonus ----
  const correctCount = answers.filter((a) => a === "1").length;
  const perfect = correctCount === opts.totalQuestions;
  const earlyBird = !!opts.sentAt && Date.now() - new Date(opts.sentAt).getTime() < 24 * 3600 * 1000;
  const multiplier = streakMultiplier(streak);
  let bonus = Math.round(
    (POINTS.completion + (perfect ? POINTS.perfect : 0) + (earlyBird ? POINTS.earlyBird : 0)) * multiplier,
  );

  // ---- badges ----
  const newBadges: string[] = [];
  if (await addBadge(opts.userId, BADGES.firstQuiz)) newBadges.push(BADGES.firstQuiz);
  if (perfect && (await addBadge(opts.userId, BADGES.perfect))) newBadges.push(BADGES.perfect);
  if (earlyBird && (await addBadge(opts.userId, BADGES.earlyBird))) newBadges.push(BADGES.earlyBird);
  const milestone = advance ? MILESTONES[streak] : undefined;
  if (milestone && (await addBadge(opts.userId, milestone.badge))) {
    newBadges.push(milestone.badge);
    bonus += milestone.bonus;
  }

  if (advance) {
    await r.hSet(u, {
      streak: String(streak),
      bestStreak: String(Math.max(streak, Number(profile.bestStreak ?? 0))),
      lastWeek: opts.week,
      freezes: String(freezes),
    });
  }
  await award(opts.userId, opts.week, bonus);
  return { streak, multiplier, bonus, perfect, earlyBird, freezesUsed, streakReset, newBadges, correctCount, total: opts.totalQuestions };
}

export type Profile = {
  userId: string;
  xp: number;
  balance: number;
  streak: number; // effective: 0 if already broken
  bestStreak: number;
  freezes: number;
  completedThisWeek: boolean;
  streakAtRisk: boolean;
  badges: string[];
  rank: number | null;
};

/** Profile as of the current digest week (so a missed week shows the streak as broken or at risk). */
export async function getProfile(userId: string, currentWeek?: string): Promise<Profile> {
  const r = await db();
  const [p, badges, rank, done] = await Promise.all([
    r.hGetAll(k.user(userId)),
    r.sMembers(k.badges(userId)),
    r.zRevRank(k.allTime, userId),
    currentWeek ? r.exists(k.completed(currentWeek, userId)) : Promise.resolve(0),
  ]);
  const stored = Number(p.streak ?? 0);
  const freezes = Number(p.freezes ?? 0);
  let streak = stored;
  let atRisk = false;
  if (currentWeek && p.lastWeek) {
    const gap = weekNumber(currentWeek) - weekNumber(p.lastWeek);
    if (gap - 1 > freezes) streak = 0; // missed more weeks than freezes cover
    else if (gap >= 1) atRisk = stored > 0; // this week's quiz still to do
  }
  return {
    userId,
    xp: Number(p.xp ?? 0),
    balance: Number(p.balance ?? 0),
    streak,
    bestStreak: Number(p.bestStreak ?? 0),
    freezes,
    completedThisWeek: done === 1,
    streakAtRisk: atRisk,
    badges,
    rank: rank === null ? null : rank + 1,
  };
}

/** Display names for web users (Slack users render as <@id>). */
export async function setDisplayName(userId: string, name: string) {
  await (await db()).hSet("nav:names", userId, name.slice(0, 60));
}
export async function getDisplayNames(userIds: string[]): Promise<Record<string, string>> {
  if (!userIds.length) return {};
  const names = await (await db()).hmGet("nav:names", userIds);
  return Object.fromEntries(userIds.map((id, i) => [id, names[i] ?? id]));
}

/** Which question indexes a user has answered this week, and whether each was right. */
export async function getAnswers(week: string, userId: string): Promise<Record<string, boolean>> {
  const a = await (await db()).hGetAll(k.answers(week, userId));
  return Object.fromEntries(Object.entries(a).map(([q, v]) => [q, v === "1"]));
}

export async function hasCompleted(week: string, userId: string) {
  return (await (await db()).exists(k.completed(week, userId))) === 1;
}

export async function getLeaderboard(scope: "week" | "all-time", week?: string, limit = 10) {
  const key = scope === "week" ? k.weekBoard(week!) : k.allTime;
  return (await db()).zRangeWithScores(key, 0, limit - 1, { REV: true });
}

// ---------- swag store ----------

const SPEND_LUA = `
local b = tonumber(redis.call('HGET', KEYS[1], 'balance') or '0')
local cost = tonumber(ARGV[1])
if b < cost then return -1 end
return redis.call('HINCRBY', KEYS[1], 'balance', -cost)`;

export type RedeemResult =
  | { ok: true; balance: number; redemptionId: string }
  | { ok: false; reason: "unknown_item" | "insufficient_points" | "freeze_cap"; balance: number };

/** Atomically spends points on a store item. Physical items are queued for fulfillment. */
export async function redeem(userId: string, itemId: string): Promise<RedeemResult> {
  const r = await db();
  const item = getSwagItem(itemId);
  const balanceNow = Number((await r.hGet(k.user(userId), "balance")) ?? 0);
  if (!item) return { ok: false, reason: "unknown_item", balance: balanceNow };

  if (item.kind === "freeze") {
    const freezes = Number((await r.hGet(k.user(userId), "freezes")) ?? 0);
    if (freezes >= MAX_FREEZES) return { ok: false, reason: "freeze_cap", balance: balanceNow };
  }
  const left = Number(await r.eval(SPEND_LUA, { keys: [k.user(userId)], arguments: [String(item.cost)] }));
  if (left < 0) return { ok: false, reason: "insufficient_points", balance: balanceNow };

  if (item.kind === "freeze") await r.hIncrBy(k.user(userId), "freezes", 1);
  const redemptionId = `${Date.now().toString(36)}-${userId}`;
  await r.lPush(
    k.redemptions,
    JSON.stringify({ id: redemptionId, userId, itemId, cost: item.cost, at: new Date().toISOString() }),
  );
  return { ok: true, balance: left, redemptionId };
}

/** Admin: grant (or remove, with a negative number) points, e.g. for demos, contests, or manager shout-outs. */
export async function grantPoints(userId: string, points: number, week: string) {
  const r = await db();
  if (points > 0) return award(userId, week, points);
  await r.hIncrBy(k.user(userId), "balance", points);
}
