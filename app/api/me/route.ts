import { getDigest, getSentAt } from "@/lib/store";
import { getAnswers, getDisplayNames, getLeaderboard, getProfile, setDisplayName } from "@/lib/game";
import { webUserId } from "@/lib/web-user";
import { weekId } from "@/lib/config";

export const dynamic = "force-dynamic";

/** Everything the web app needs for one rep. Quiz answers are stripped so they can't be peeked. */
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get("name")?.trim();
  if (!name) return Response.json({ error: "name required" }, { status: 400 });
  const userId = webUserId(name);
  await setDisplayName(userId, name);

  const digest = await getDigest();
  const week = digest?.weekId ?? weekId();
  const [profile, answers, weekBoard, allTime] = await Promise.all([
    getProfile(userId, week),
    digest ? getAnswers(week, userId) : Promise.resolve({}),
    getLeaderboard("week", week, 10),
    getLeaderboard("all-time", undefined, 10),
  ]);
  const names = await getDisplayNames([...new Set([...weekBoard, ...allTime].map((r) => r.value))]);
  const board = (rows: typeof weekBoard) => rows.map((r) => ({ name: names[r.value] ?? r.value, score: r.score, me: r.value === userId }));

  return Response.json({
    userId,
    profile,
    answers,
    sentAt: digest ? await getSentAt(week) : null,
    digest: digest && {
      ...digest,
      quiz: digest.quiz.map(({ question, options, launchName }) => ({ question, options, launchName })),
    },
    leaderboard: { week: board(weekBoard), allTime: board(allTime) },
  });
}
