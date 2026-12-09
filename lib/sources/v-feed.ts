import { WebClient } from "@slack/web-api";

/**
 * Reads the weekly sales digest that V (Vercel's Slack agent) posts on a schedule,
 * so NAV never needs copy-paste. V posts in a channel (sometimes as a thread reply);
 * we take V's newest message there that looks like a digest.
 *
 * Token: SLACK_USER_TOKEN (channels:history / groups:history; you're already in the
 * channel) or SLACK_BOT_TOKEN (the NAV bot must be invited to the channel).
 */
export const vFeed = {
  channelId: process.env.V_DIGEST_CHANNEL_ID,
  vUserId: process.env.V_USER_ID ?? "U0B3863PFKN",
  marker: process.env.V_DIGEST_MARKER ?? "Why customers care",
  lookbackDays: Number(process.env.V_LOOKBACK_DAYS ?? 10),
};

export type VDigest = { text: string; ts: string; permalink?: string };

export async function fetchLatestVDigest(): Promise<VDigest | null> {
  const token = process.env.SLACK_USER_TOKEN ?? process.env.SLACK_BOT_TOKEN;
  if (!token) throw new Error("Set SLACK_USER_TOKEN or SLACK_BOT_TOKEN to read V's digest from Slack.");
  if (!vFeed.channelId) throw new Error("Set V_DIGEST_CHANNEL_ID to the channel where V posts the digest.");
  const slack = new WebClient(token);
  const channel = vFeed.channelId;
  const cutoff = Date.now() / 1000 - vFeed.lookbackDays * 86_400;

  const isDigest = (m: { user?: string; bot_profile?: { user_id?: string }; text?: string }) =>
    (m.user === vFeed.vUserId || m.bot_profile?.user_id === vFeed.vUserId) && (m.text ?? "").includes(vFeed.marker);

  const found: { ts: string; text: string }[] = [];
  const history = await slack.conversations.history({ channel, limit: 100 });
  for (const m of history.messages ?? []) {
    if (m.ts && Number(m.ts) >= cutoff && isDigest(m)) found.push({ ts: m.ts, text: m.text ?? "" });
    // V often answers inside a thread that started earlier, so check threads with recent replies.
    if (m.ts && m.reply_count && Number(m.latest_reply ?? 0) >= cutoff) {
      const replies = await slack.conversations.replies({ channel, ts: m.ts, oldest: String(cutoff), limit: 200 });
      for (const r of replies.messages ?? []) {
        if (r.ts && r.ts !== m.ts && isDigest(r)) found.push({ ts: r.ts, text: r.text ?? "" });
      }
    }
  }
  if (!found.length) return null;
  const latest = found.sort((a, b) => Number(b.ts) - Number(a.ts))[0];
  const link = await slack.chat.getPermalink({ channel, message_ts: latest.ts }).catch(() => null);
  return { ...latest, permalink: link?.permalink };
}
