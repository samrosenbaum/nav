/**
 * Store a digest JSON file as the latest digest (e.g. one you generated with
 * `npm run preview-digest > digest.json` and then reviewed or edited).
 *   npm run load-digest -- digest.json
 * Then send it with /api/cron/send-digest?to=UYOURID
 */
import { readFileSync } from "node:fs";
import { digestSchema, type StoredDigest } from "../lib/digest-schema";
import { saveDigest, redis } from "../lib/store";
import { weekId } from "../lib/config";

const file = process.argv[2];
if (!file) throw new Error("Usage: npm run load-digest -- <digest.json>");
const raw = JSON.parse(readFileSync(file, "utf8"));
const digest: StoredDigest = {
  ...digestSchema.parse(raw),
  weekId: raw.weekId ?? weekId(),
  generatedAt: new Date().toISOString(),
};
await saveDigest(digest);
console.log(`Stored ${digest.weekId}: ${digest.launches.length} launches, ${digest.quiz.length} quiz questions.`);
await redis.quit();
