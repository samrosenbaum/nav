/**
 * Generate a digest locally without storing or sending it:
 *   npm run preview-digest            -> prints JSON
 * Useful for tuning prompts and source channels before turning on the cron.
 */
import { generateWeeklyDigest } from "../lib/digest";

const digest = await generateWeeklyDigest({ persist: false });
console.log(JSON.stringify(digest, null, 2));
process.exit(0);
