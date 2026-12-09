"use client";

/**
 * In-browser stand-in for the NAV API, used by /demo. Same responses as
 * /api/me, /api/quiz/answer and /api/redeem, stored in localStorage, using the
 * same rules as lib/game.ts. No Redis or model calls, so the demo works anywhere.
 */
import { DEMO_DIGEST } from "./demo-data";
import { BADGES, MILESTONES, POINTS, streakMultiplier } from "./game-rules";
import { getSwagItem, MAX_FREEZES } from "./swag";
import type { Completion, Profile } from "./game";

type DemoState = {
  xp: number;
  balance: number;
  streak: number; // completed weeks before this one
  bestStreak: number;
  freezes: number;
  badges: string[];
  answers: Record<string, boolean>;
  completed: boolean;
};

const KEY = "nav:demo";
// A rep on a 3-week streak, so finishing the quiz hits the 4-week milestone and they can afford a tee.
const START: DemoState = {
  xp: 1340,
  balance: 470,
  streak: 3,
  bestStreak: 5,
  freezes: 0,
  badges: [BADGES.firstQuiz, BADGES.perfect],
  answers: {},
  completed: false,
};
const RIVALS = [
  { name: "Priya (Majors)", week: 128, allTime: 2210 },
  { name: "Marcus (Commercial)", week: 96, allTime: 1720 },
  { name: "Dana (Startups)", week: 74, allTime: 1490 },
  { name: "Jordan (Majors)", week: 40, allTime: 980 },
];

const load = (): DemoState => {
  try {
    return { ...START, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...START };
  }
};
const save = (s: DemoState) => localStorage.setItem(KEY, JSON.stringify(s));
export const resetDemo = () => localStorage.removeItem(KEY);

function profile(s: DemoState): Profile {
  return {
    userId: "demo",
    xp: s.xp,
    balance: s.balance,
    streak: s.completed ? s.streak + 1 : s.streak,
    bestStreak: Math.max(s.bestStreak, s.completed ? s.streak + 1 : s.streak),
    freezes: s.freezes,
    completedThisWeek: s.completed,
    streakAtRisk: !s.completed && s.streak > 0,
    badges: s.badges,
    rank: null,
  };
}

function weekScore(s: DemoState) {
  return s.xp - START.xp;
}

export async function demoMe(name: string) {
  const s = load();
  const me = { name, week: weekScore(s), allTime: s.xp };
  const rows = [...RIVALS, me];
  const board = (key: "week" | "allTime") =>
    rows
      .map((r) => ({ name: r.name, score: r[key], me: r === me }))
      .sort((a, b) => b.score - a.score);
  const p = profile(s);
  p.rank = board("allTime").findIndex((r) => r.me) + 1;
  return {
    userId: "demo",
    profile: p,
    answers: s.answers,
    digest: { ...DEMO_DIGEST, quiz: DEMO_DIGEST.quiz.map(({ question, options, launchName }) => ({ question, options, launchName })) },
    leaderboard: { week: board("week"), allTime: board("allTime") },
  };
}

export async function demoAnswer(questionIndex: number, choice: number) {
  const s = load();
  const q = DEMO_DIGEST.quiz[questionIndex];
  const correct = choice === q.correctIndex;
  const base = { correctIndex: q.correctIndex, explanation: q.explanation };
  if (String(questionIndex) in s.answers) return { ...base, status: "already_answered" as const, correct: s.answers[questionIndex] };

  s.answers[questionIndex] = correct;
  const points = correct ? POINTS.correct : POINTS.wrong;
  s.xp += points;
  s.balance += points;

  let completion: Completion | null = null;
  const total = DEMO_DIGEST.quiz.length;
  if (Object.keys(s.answers).length === total && !s.completed) {
    const streak = s.streak + 1;
    const correctCount = Object.values(s.answers).filter(Boolean).length;
    const perfect = correctCount === total;
    const multiplier = streakMultiplier(streak);
    let bonus = Math.round((POINTS.completion + (perfect ? POINTS.perfect : 0) + POINTS.earlyBird) * multiplier);
    const newBadges: string[] = [];
    if (!s.badges.includes(BADGES.earlyBird)) newBadges.push(BADGES.earlyBird);
    const milestone = MILESTONES[streak];
    if (milestone && !s.badges.includes(milestone.badge)) {
      newBadges.push(milestone.badge);
      bonus += milestone.bonus;
    }
    s.badges.push(...newBadges);
    s.xp += bonus;
    s.balance += bonus;
    s.completed = true;
    completion = { streak, multiplier, bonus, perfect, earlyBird: true, freezesUsed: 0, streakReset: false, newBadges, correctCount, total };
  }
  save(s);
  return { ...base, status: "recorded" as const, correct, points, completion, profile: profile(s) };
}

export async function demoRedeem(itemId: string) {
  const s = load();
  const item = getSwagItem(itemId);
  if (!item) return { ok: false, reason: "unknown_item", balance: s.balance };
  if (item.kind === "freeze" && s.freezes >= MAX_FREEZES) return { ok: false, reason: "freeze_cap", balance: s.balance };
  if (s.balance < item.cost) return { ok: false, reason: "insufficient_points", balance: s.balance };
  s.balance -= item.cost;
  if (item.kind === "freeze") s.freezes += 1;
  save(s);
  return { ok: true, balance: s.balance, redemptionId: `demo-${Date.now().toString(36)}` };
}
