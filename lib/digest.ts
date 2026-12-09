import { config, lookbackStart, weekId } from "./config";
import { digestAgent } from "./agent";
import { getCoveredLaunches, saveDigest } from "./store";
import type { StoredDigest } from "./digest-schema";

/** Runs the research agent and stores the resulting digest + quiz for this ISO week. */
export async function generateWeeklyDigest(opts: { persist?: boolean } = {}): Promise<StoredDigest> {
  const covered = await getCoveredLaunches().catch(() => []);
  const since = lookbackStart().toDateString();

  const { output } = await digestAgent.generate({
    prompt: `Build this week's "New At Vercel" sales digest covering launches since ${since} (last ${config.lookbackDays} days).
It is scanned on Friday and delivered to reps on Monday morning, so write it to read as "last week at Vercel".
Already covered in previous digests (only include again if there is a material update such as beta -> GA, and say so): ${
      covered.length ? covered.join("; ") : "none"
    }.`,
  });

  const digest: StoredDigest = { ...output, weekId: weekId(), generatedAt: new Date().toISOString() };
  if (opts.persist !== false) await saveDigest(digest);
  return digest;
}
