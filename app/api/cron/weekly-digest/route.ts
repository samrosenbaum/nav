import { generateWeeklyDigest } from "@/lib/digest";
import { deliverDigest } from "@/lib/bot";
import { getRecipientUserIds } from "@/lib/recipients";

export const maxDuration = 800;

/**
 * Vercel Cron (see vercel.json): Mondays 16:00 UTC.
 * Query params for manual runs:
 *   ?dryRun=1            generate + return JSON, don't store or send
 *   ?to=U123,U456        send only to these users (great for testing on yourself)
 */
export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const url = new URL(request.url);
  const dryRun = url.searchParams.has("dryRun");
  const to = url.searchParams.get("to")?.split(",").filter(Boolean);

  const digest = await generateWeeklyDigest({ persist: !dryRun });
  if (dryRun) return Response.json(digest);

  if (!digest.launches.length) {
    return Response.json({ weekId: digest.weekId, sent: 0, note: "No launches found; nothing sent." });
  }
  const recipients = to ?? (await getRecipientUserIds());
  const result = await deliverDigest(digest, recipients);
  return Response.json({ weekId: digest.weekId, launches: digest.launches.length, ...result });
}
