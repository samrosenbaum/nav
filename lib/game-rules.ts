/** Pure game constants, safe to import in the browser (no Redis). */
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

