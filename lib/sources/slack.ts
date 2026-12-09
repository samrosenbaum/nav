import { WebClient } from "@slack/web-api";
import { config, lookbackStart } from "../config";

const bot = new WebClient(process.env.SLACK_BOT_TOKEN);
const user = config.slack.userToken ? new WebClient(config.slack.userToken) : null;

const MAX_TEXT = 2_000;
const clip = (s = "", n = MAX_TEXT) => (s.length > n ? `${s.slice(0, n)}…` : s);

export type SlackPost = {
  channel: string;
  channelName?: string;
  ts: string;
  author?: string;
  text: string;
  replyCount: number;
  reactionCount: number;
  permalink?: string;
};

/**
 * Top-level posts from the configured launch channels within the lookback
 * window. Reactions + reply counts are returned as an "importance" signal so
 * the agent can prioritize big launches over minor tweaks.
 */
export async function listRecentLaunchPosts(opts: { channelId?: string; days?: number } = {}) {
  const oldest = String(lookbackStart(opts.days).getTime() / 1000);
  const channels = opts.channelId ? [opts.channelId] : config.slack.sourceChannels;
  const posts: SlackPost[] = [];

  for (const channel of channels) {
    const [info, history] = await Promise.all([
      bot.conversations.info({ channel }).catch(() => null),
      bot.conversations.history({ channel, oldest, limit: 200 }),
    ]);
    for (const m of history.messages ?? []) {
      if (!m.ts || m.subtype === "channel_join") continue;
      const text = [m.text, ...(m.attachments ?? []).map((a) => a.text ?? a.fallback ?? "")]
        .filter(Boolean)
        .join("\n");
      if (text.trim().length < 40) continue; // skip "nice!" style chatter
      posts.push({
        channel,
        channelName: info?.channel?.name,
        ts: m.ts,
        author: m.user ?? m.bot_profile?.name,
        text: clip(text),
        replyCount: m.reply_count ?? 0,
        reactionCount: (m.reactions ?? []).reduce((n, r) => n + (r.count ?? 0), 0),
      });
    }
  }

  posts.sort((a, b) => b.reactionCount + b.replyCount * 2 - (a.reactionCount + a.replyCount * 2));
  const top = posts.slice(0, 60);
  await Promise.all(
    top.map(async (p) => {
      const res = await bot.chat.getPermalink({ channel: p.channel, message_ts: p.ts }).catch(() => null);
      p.permalink = res?.permalink;
    }),
  );
  return top;
}

/** Full thread: launch announcements often carry FAQs, pricing, and caveats in replies. */
export async function readThread(opts: { channelId: string; ts: string }) {
  const res = await bot.conversations.replies({ channel: opts.channelId, ts: opts.ts, limit: 100 });
  return (res.messages ?? []).map((m) => ({ author: m.user, ts: m.ts, text: clip(m.text, 1_500) }));
}

/** Workspace-wide search (requires SLACK_USER_TOKEN with search:read). */
export async function searchMessages(opts: { query: string; days?: number }) {
  if (!user) return { error: "Slack search is not configured (set SLACK_USER_TOKEN)." };
  const after = lookbackStart(opts.days ?? 30).toISOString().slice(0, 10);
  const res = await user.search.messages({
    query: `${opts.query} after:${after}`,
    sort: "timestamp",
    count: 20,
  });
  return (res.messages?.matches ?? []).map((m) => ({
    channel: m.channel?.name,
    channelId: m.channel?.id,
    ts: m.ts,
    author: m.username,
    text: clip(m.text, 1_000),
    permalink: m.permalink,
  }));
}
