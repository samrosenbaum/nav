/**
 * Game-engine tests against a real Redis.
 *   REDIS_URL=redis://localhost:6379 npm test
 * Uses Redis DB 15 and flushes it.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.REDIS_URL = (process.env.REDIS_URL ?? "redis://localhost:6379").replace(/\/\d*$/, "") + "/15";
const { redis, db } = await import("../lib/store");
const game = await import("../lib/game");

before(async () => {
  await (await db()).flushDb();
});
after(async () => {
  await redis.quit();
});

const answerAll = async (userId: string, week: string, correct: boolean[], sentAt?: string) => {
  let last;
  for (const [i, c] of correct.entries()) {
    last = await game.recordAnswer({ week, userId, questionIndex: i, correct: c, totalQuestions: correct.length, sentAt });
  }
  return last!;
};

test("weekNumber is consecutive across a 53-week year boundary", () => {
  assert.equal(game.weekNumber("2026-W51") - game.weekNumber("2026-W50"), 1);
  assert.equal(game.weekNumber("2027-W01") - game.weekNumber("2026-W53"), 1);
});

test("perfect first week: points, streak 1, badges, early bird", async () => {
  const r = await answerAll("U1", "2026-W50", [true, true, true], new Date().toISOString());
  assert.equal(r.status, "recorded");
  if (r.status !== "recorded") return;
  const c = r.completion!;
  assert.equal(c.streak, 1);
  assert.equal(c.perfect, true);
  assert.equal(c.earlyBird, true);
  assert.equal(c.bonus, (10 + 20 + 10) * 1); // completion + perfect + early, 1.0x
  assert.ok(c.newBadges.includes(game.BADGES.firstQuiz));
  const p = await game.getProfile("U1", "2026-W50");
  assert.equal(p.xp, 30 + 40);
  assert.equal(p.balance, 70);
  assert.equal(p.completedThisWeek, true);
});

test("first answer counts; re-answering is rejected", async () => {
  const r = await game.recordAnswer({ week: "2026-W50", userId: "U1", questionIndex: 0, correct: false, totalQuestions: 3 });
  assert.deepEqual(r, { status: "already_answered", correct: true });
});

test("consecutive weeks grow the streak and the multiplier", async () => {
  const r = await answerAll("U1", "2026-W51", [true, false, true]);
  assert.ok(r.status === "recorded" && r.completion);
  assert.equal(r.completion.streak, 2);
  assert.equal(r.completion.multiplier, 1.1);
  assert.equal(r.completion.bonus, Math.round(10 * 1.1));
});

test("profile shows streak at risk, then broken after missing a week", async () => {
  assert.equal((await game.getProfile("U1", "2026-W52")).streakAtRisk, true);
  assert.equal((await game.getProfile("U1", "2026-W52")).streak, 2);
  assert.equal((await game.getProfile("U1", "2027-W01")).streak, 0); // missed W52, no freezes
});

test("missing a week without a freeze resets the streak", async () => {
  const r = await answerAll("U1", "2027-W01", [true, true, true]);
  assert.ok(r.status === "recorded" && r.completion);
  assert.equal(r.completion.streak, 1);
  assert.equal(r.completion.streakReset, true);
});

test("a streak freeze covers a missed week", async () => {
  await game.grantPoints("U2", 200, "2026-W50");
  await answerAll("U2", "2026-W50", [true]);
  const buy = await game.redeem("U2", "freeze");
  assert.equal(buy.ok, true);
  assert.equal((await game.getProfile("U2", "2026-W52")).streak, 1); // freeze will cover W51
  const r = await answerAll("U2", "2026-W52", [true]); // skipped W51
  assert.ok(r.status === "recorded" && r.completion);
  assert.equal(r.completion.streak, 2);
  assert.equal(r.completion.freezesUsed, 1);
  assert.equal((await game.getProfile("U2")).freezes, 0);
});

test("4-week milestone awards a badge and bonus", async () => {
  for (const w of ["2026-W40", "2026-W41", "2026-W42"]) await answerAll("U3", w, [false]);
  const r = await answerAll("U3", "2026-W43", [false]);
  assert.ok(r.status === "recorded" && r.completion);
  assert.equal(r.completion.streak, 4);
  assert.ok(r.completion.newBadges.includes(game.MILESTONES[4].badge));
  assert.equal(r.completion.bonus, Math.round(10 * 1.3) + 50);
});

test("concurrent final answers only finalize the week once", async () => {
  await game.recordAnswer({ week: "2026-W50", userId: "U4", questionIndex: 0, correct: true, totalQuestions: 3 });
  const [a, b] = await Promise.all([
    game.recordAnswer({ week: "2026-W50", userId: "U4", questionIndex: 1, correct: true, totalQuestions: 3 }),
    game.recordAnswer({ week: "2026-W50", userId: "U4", questionIndex: 2, correct: true, totalQuestions: 3 }),
  ]);
  const completions = [a, b].filter((r) => r.status === "recorded" && r.completion);
  assert.equal(completions.length, 1);
});

test("redemptions: insufficient points, success, freeze cap", async () => {
  const poor = await game.redeem("U5", "hoodie");
  assert.deepEqual(poor, { ok: false, reason: "insufficient_points", balance: 0 });
  await game.grantPoints("U5", 600, "2026-W50");
  const tee = await game.redeem("U5", "tee");
  assert.ok(tee.ok && tee.balance === 100);
  await game.grantPoints("U5", 100, "2026-W50");
  assert.equal((await game.redeem("U5", "freeze")).ok, true);
  assert.equal((await game.redeem("U5", "freeze")).ok, true);
  const third = await game.redeem("U5", "freeze");
  assert.ok(!third.ok && third.reason === "freeze_cap");
  assert.equal((await game.getProfile("U5")).xp, 700); // spending never lowers XP
});

test("concurrent redemptions can't overspend", async () => {
  await game.grantPoints("U6", 500, "2026-W50");
  const results = await Promise.all([game.redeem("U6", "tee"), game.redeem("U6", "tee"), game.redeem("U6", "tee")]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal((await game.getProfile("U6")).balance, 0);
});

test("leaderboard ranks by XP", async () => {
  const board = await game.getLeaderboard("all-time");
  for (let i = 1; i < board.length; i++) assert.ok(board[i - 1].score >= board[i].score);
});
