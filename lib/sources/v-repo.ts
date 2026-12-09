import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

/** V commits its weekly digest to content/digests/YYYY-MM-DD.md; Vercel redeploys with the file bundled. */
const DIR = path.join(process.cwd(), "content", "digests");
const DATED = /^\d{4}-\d{2}-\d{2}.*\.(md|txt|json)$/;

export async function latestRepoDigest(): Promise<{ id: string; file: string; text: string } | null> {
  const files = (await readdir(DIR).catch(() => [] as string[])).filter((f) => DATED.test(f)).sort();
  const file = files.at(-1);
  if (!file) return null;
  const text = await readFile(path.join(DIR, file), "utf8");
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 12);
  return { id: `repo:${file}:${hash}`, file, text };
}
