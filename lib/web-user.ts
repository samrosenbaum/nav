/**
 * MVP identity for the web app: reps pick a name, we derive a stable id.
 * Honor system. Swap for Vercel SSO / Okta before a real rollout.
 */
export function webUserId(name: string): string {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `web:${slug}`.slice(0, 80);
}
