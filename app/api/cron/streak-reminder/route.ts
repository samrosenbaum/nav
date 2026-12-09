import { sendStreakReminders } from "@/lib/bot";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { getRecipientUserIds } from "@/lib/recipients";
import { getDigest } from "@/lib/store";

export const maxDuration = 300;

/**
 * Vercel Cron, Thursdays 17:00 UTC (see vercel.json). Duolingo-style nudge:
 * DMs reps who haven't finished this week's quiz that their streak is on the line.
 *   ?to=U123   remind only this user (testing)
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return new Response("Unauthorized", { status: 401 });
  const digest = await getDigest();
  if (!digest?.quiz.length) return Response.json({ sent: 0, note: "No quiz this week." });
  const to = new URL(request.url).searchParams.get("to")?.split(",").filter(Boolean);
  const result = await sendStreakReminders(digest, to ?? (await getRecipientUserIds()));
  return Response.json({ weekId: digest.weekId, ...result });
}
