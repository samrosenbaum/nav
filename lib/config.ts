/**
 * Central config. Everything the agent scans and everyone it messages is
 * driven by env vars so you can tune sources without a redeploy of code.
 */
const list = (v?: string) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export const config = {
  /** AI Gateway model id. Verify against https://ai-gateway.vercel.sh/v1/models */
  model: process.env.NAV_MODEL ?? "anthropic/claude-opus-5.5",

  /** How far back each weekly run looks. */
  lookbackDays: Number(process.env.NAV_LOOKBACK_DAYS ?? 7),

  slack: {
    /** Channel IDs to scan, e.g. #launches, #changelog, #product-announcements, #ship-it */
    sourceChannels: list(process.env.SLACK_SOURCE_CHANNEL_IDS),
    /** Optional user token (xoxp-) enables search.messages across public channels. */
    userToken: process.env.SLACK_USER_TOKEN,
    /** Who receives the digest: a Slack user group (e.g. @sales-ae) and/or explicit user IDs. */
    recipientUsergroupId: process.env.SALES_USERGROUP_ID,
    recipientUserIds: list(process.env.SALES_REP_USER_IDS),
    /** Optional channel that also gets the digest (e.g. #sales-enablement). */
    digestChannelId: process.env.NAV_DIGEST_CHANNEL_ID,
    /** Where swag redemptions are posted for fulfillment. */
    swagFulfillmentChannelId: process.env.NAV_SWAG_CHANNEL_ID,
    /** Can run /nav grant. */
    adminUserIds: list(process.env.NAV_ADMIN_USER_IDS),
  },

  notion: {
    /** Notion data source IDs for launch trackers / PRDs / release notes databases. */
    dataSourceIds: list(process.env.NOTION_LAUNCH_DATA_SOURCE_IDS),
    /** The company Launch Calendar ("Launches") data source. Queried by Launch Date. */
    launchCalendarDataSourceId: process.env.NOTION_LAUNCH_CALENDAR_DATA_SOURCE_ID,
    /** Days ahead to include as "coming soon" (internal heads-up only). */
    upcomingDays: Number(process.env.NAV_UPCOMING_DAYS ?? 14),
  },
};

export function lookbackStart(days = config.lookbackDays): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

/** ISO week id like "2026-W50", used as the key for a digest + its quiz. */
export function weekId(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
