import { digestFromLaunchData } from "@/lib/ingest";

export const maxDuration = 300;

/**
 * POST launch data from the V agent (or paste it in /admin).
 * Body: JSON (any shape: it's passed through as text) or text/markdown.
 * Auth: `Authorization: Bearer $NAV_INGEST_SECRET` (skipped if the env var is unset, for local demos).
 */
export async function POST(request: Request) {
  const secret = process.env.NAV_INGEST_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const body = await request.text();
  if (body.trim().length < 20) return Response.json({ error: "Send the launch data in the request body." }, { status: 400 });
  const digest = await digestFromLaunchData(body);
  return Response.json({ weekId: digest.weekId, launches: digest.launches.map((l) => l.name), quiz: digest.quiz.length });
}
