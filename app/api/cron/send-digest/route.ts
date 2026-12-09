import { deliverDigest } from "@/lib/bot";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { getRecipientUserIds } from "@/lib/recipients";
import { getDigest, getSentAt, markSent } from "@/lib/store";

export const maxDuration = 800;

/** Don't send a digest older than this (e.g. if Friday's scan failed and last week's is still "latest"). */
const MAX_AGE_DAYS = 6;

/**
 * Step 2 of 2. Vercel Cron, Mondays 14:00 UTC (6am PT / 9am ET / 2pm UK, see vercel.json).
 * DMs the digest stored by Friday's scan to every rep.
 *
 *   ?to=U123,U456   send only to these users (testing); doesn't mark the digest as sent
 *   ?force=1        send even if already sent or older than MAX_AGE_DAYS
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return new Response("Unauthorized", { status: 401 });
  const url = new URL(request.url);
  const to = url.searchParams.get("to")?.split(",").filter(Boolean);
  const force = url.searchParams.has("force");

  const digest = await getDigest();
  if (!digest) return Response.json({ sent: 0, note: "No digest stored. Did Friday's scan run?" }, { status: 404 });

  const ageDays = (Date.now() - new Date(digest.generatedAt).getTime()) / 86_400_000;
  if (!force && !to) {
    const sentAt = await getSentAt(digest.weekId);
    if (sentAt) return Response.json({ weekId: digest.weekId, sent: 0, note: `Already sent at ${sentAt}.` });
    if (ageDays > MAX_AGE_DAYS) {
      return Response.json(
        { weekId: digest.weekId, sent: 0, note: `Latest digest is ${ageDays.toFixed(1)} days old; Friday's scan likely failed.` },
        { status: 409 },
      );
    }
  }
  if (!digest.launches.length) {
    return Response.json({ weekId: digest.weekId, sent: 0, note: "No launches found this week; nothing sent." });
  }

  const recipients = to ?? (await getRecipientUserIds());
  const result = await deliverDigest(digest, recipients);
  if (!to) await markSent(digest.weekId);
  return Response.json({ weekId: digest.weekId, launches: digest.launches.length, ...result });
}
