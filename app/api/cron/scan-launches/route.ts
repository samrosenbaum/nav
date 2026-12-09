import { generateWeeklyDigest } from "@/lib/digest";
import { isAuthorizedCron } from "@/lib/cron-auth";

export const maxDuration = 800;

/**
 * Step 1 of 2. Vercel Cron, Fridays 22:00 UTC (see vercel.json).
 * Scans the week's Slack + Notion launches and stores the digest.
 * Nothing is sent to reps here; /api/cron/send-digest delivers it Monday morning.
 *
 *   ?dryRun=1   generate and return JSON without storing it
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) return new Response("Unauthorized", { status: 401 });
  const dryRun = new URL(request.url).searchParams.has("dryRun");

  const digest = await generateWeeklyDigest({ persist: !dryRun });
  if (dryRun) return Response.json(digest);
  return Response.json({
    weekId: digest.weekId,
    launches: digest.launches.map((l) => l.name),
    stored: true,
  });
}
