import { syncFromV } from "@/lib/v-sync";

export const maxDuration = 300;

/**
 * Loads V's newest weekly digest (committed file in content/digests, or V's Slack
 * post) and turns it into this week's NAV digest + quiz.
 * Runs on the Friday cron (vercel.json) and from the /admin button.
 *   ?force=1   rebuild even if this V digest was already loaded
 */
async function handle(request: Request) {
  const auth = request.headers.get("authorization");
  const secrets = [process.env.CRON_SECRET, process.env.NAV_INGEST_SECRET].filter(Boolean);
  if (secrets.length && !secrets.some((s) => auth === `Bearer ${s}`)) return new Response("Unauthorized", { status: 401 });
  const result = await syncFromV({ force: new URL(request.url).searchParams.has("force") });
  return Response.json(result, { status: result.status === "nothing_found" ? 404 : 200 });
}

export const GET = handle;
export const POST = handle;
