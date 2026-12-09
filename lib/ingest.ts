import { generateText, Output } from "ai";
import { config, weekId } from "./config";
import { digestSchema, type StoredDigest } from "./digest-schema";
import { saveDigest } from "./store";

/**
 * Turns launch data from another agent (e.g. the V agent's weekly launch
 * roundup: JSON, markdown or plain text) into a sales digest + quiz.
 * No research loop: one structured-output call, so it takes seconds, not minutes.
 */
export async function digestFromLaunchData(raw: string, opts: { week?: string } = {}): Promise<StoredDigest> {
  const { output } = await generateText({
    model: config.model,
    output: Output.object({ schema: digestSchema }),
    system: `You are NAV ("New At Vercel"), the launch-enablement analyst for Vercel's sales team.
You receive a list of recent Vercel launches from an internal agent. Translate them into material an account executive can use with a prospect tomorrow.
- Plain English first; define any technical term in the same sentence. Lead with business outcomes (risk, revenue, speed, cost).
- Use ONLY facts in the input. Never invent customers, metrics, pricing, dates or competitor claims; write "Unknown" or leave it out.
- publicStatus is "public" only if the input says it shipped/announced publicly (GA, public beta, changelog/blog). Otherwise "internal_only" or "unclear", and add a doNotSay entry.
- Rank by sales impact. Put not-yet-shipped Tier 1-2 items in "upcoming" (internal heads-up only).
- sources: use links from the input; if none, use [{ "title": "V agent launch feed", "url": "" }].
- If the input is V's weekly digest: "What it is / improves" -> plainEnglish, "Technical value" -> technicalValue,
  "Why customers care" -> talkTrack + valueProps, "Coming soon, not ready to sell yet" -> upcoming,
  "What's working in the field" -> fieldNotes (keep every team_/SFDC/domain identifier and Slack link exactly as given).
- Quiz: 4-5 scenario-based questions ("A CISO asks... which launch do you pitch?") with plausible distractors from the other launches. Include one question about what's working in the field. Vary correctIndex.`,
    prompt: `Launch data:\n\n${raw.slice(0, 200_000)}`,
  });
  const digest: StoredDigest = { ...output, weekId: opts.week ?? weekId(), generatedAt: new Date().toISOString() };
  await saveDigest(digest);
  return digest;
}
