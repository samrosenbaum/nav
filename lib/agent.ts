import { ToolLoopAgent, Output, isStepCount, tool } from "ai";
import { z } from "zod";
import { config } from "./config";
import { digestSchema } from "./digest-schema";
import * as slack from "./sources/slack";
import * as notion from "./sources/notion";

/** Research tools shared by the weekly digest agent and the Q&A agent. */
export const researchTools = {
  listRecentSlackLaunchPosts: tool({
    description:
      "List recent top-level posts from Vercel's launch/announcement Slack channels, ranked by engagement. Start here.",
    inputSchema: z.object({
      channelId: z.string().optional().describe("Limit to one channel; omit for all configured launch channels"),
      days: z.number().int().min(1).max(60).optional(),
    }),
    execute: (input) => slack.listRecentLaunchPosts(input),
  }),
  readSlackThread: tool({
    description:
      "Read every reply in a Slack thread. Launch threads usually contain FAQs, pricing, availability, and caveats.",
    inputSchema: z.object({ channelId: z.string(), ts: z.string() }),
    execute: (input) => slack.readThread(input),
  }),
  searchSlack: tool({
    description:
      "Search Slack messages across the workspace (e.g. a feature name, 'GA', 'customer story', 'pricing'). Use to find customer reactions, field questions, and internal positioning.",
    inputSchema: z.object({ query: z.string(), days: z.number().int().min(1).max(90).optional() }),
    execute: (input) => slack.searchMessages(input),
  }),
  listRecentNotionLaunchPages: tool({
    description:
      "List recently edited pages in the Notion launch trackers / PRD databases, with their properties (status, launch date, owner).",
    inputSchema: z.object({
      days: z.number().int().min(1).max(60).optional(),
      query: z.string().optional().describe("Optional workspace search term, e.g. a product name"),
    }),
    execute: (input) => notion.listRecentLaunchPages(input),
  }),
  listLaunchCalendar: tool({
    description:
      "Query Vercel's company Launch Calendar (Notion 'Launches' database) by Launch Date. The best structured source of what shipped and what's coming. Dates are YYYY-MM-DD.",
    inputSchema: z.object({ from: z.string(), to: z.string() }),
    execute: (input) => notion.listLaunchCalendar(input),
  }),
  readNotionPage: tool({
    description: "Read a Notion page as markdown (launch brief, PRD, positioning doc, FAQ).",
    inputSchema: z.object({ pageId: z.string() }),
    execute: (input) => notion.readPage(input),
  }),
};

const SELLER_VOICE = `
Writing rules for sellers:
- Plain English first. If you must use a technical term (egress, VPC, WAF, ISR), define it in the same sentence.
- Lead with the business outcome (risk reduced, revenue protected, time saved, cost avoided), then the feature.
- Never invent customers, metrics, pricing, dates, or competitor claims. If it isn't in a source, say "Unknown" or leave it out.
- Be explicit about what is NOT public yet. Unannounced or embargoed work is publicStatus "internal_only" and goes in doNotSay.
- Cite every launch with Slack permalinks or Notion URLs you actually read.`;

export const digestAgent = new ToolLoopAgent({
  model: config.model,
  instructions: `You are NAV ("New At Vercel"), the launch-enablement analyst for Vercel's sales team.
Every week, Vercel ships major launches and features (e.g. new backend/compute primitives, egress firewall, secure perimeters, new security protocols, AI tooling).
Your job: find what shipped or was announced recently, understand it deeply, and translate it into material an account executive can use with a prospect tomorrow.

How Vercel tracks launches:
- The Launch Calendar (listLaunchCalendar) is the source of truth. Key fields: "Shipped" (checkbox), "Launch Date" + "Date Confidence",
  "Launch Phase" (GA, Phased Rollout, Public/Private/Limited Beta, Alpha), "Tier" (Tier 1 = biggest launch), "Plans" (Hobby/Pro/Ent),
  "Rollout Gate" (default on vs opt-in vs invited customers), "User Problem", "User Workaround", "Description (1-Line)", "Changelog Link", "Blog Post Link".
- The Launch Calendar itself is internal and company-confidential. A launch is "public" only if it shipped AND is GA/Phased Rollout/Public Beta
  or has a Changelog/Blog link. Private/Limited Beta, Alpha, "invited customers only" and unshipped items are "internal_only" or "unclear".
- #launch-calendar-updates has a bot post for every date or field change; "Won't ship" or slipped dates matter.

Process:
1. Call listLaunchCalendar for the lookback window (shipped) and for the next few weeks (upcoming), plus listRecentSlackLaunchPosts and listRecentNotionLaunchPages.
2. For each launch that matters to customers, read the Slack thread and the Notion brief/PRD. Use searchSlack for field reactions or positioning if useful.
3. Merge duplicates (the same launch often appears in Slack and Notion under slightly different names).
4. Drop internal tooling, refactors, and minor bug fixes unless a customer would notice.
5. Rank by sales impact: new things a rep can open a conversation with > upgrades to existing products > small polish.
6. Put Tier 1-2 launches due in the next couple of weeks in "upcoming" as an internal heads-up.
7. Write the digest and a 3-5 question quiz about the shipped launches only. Quiz questions should be scenario-based ("A CISO asks how to stop functions calling unknown hosts. What do you pitch?"), with plausible distractors drawn from other real Vercel products.
${SELLER_VOICE}`,
  tools: researchTools,
  output: Output.object({ schema: digestSchema }),
  stopWhen: isStepCount(60),
});

/** Conversational agent for reps who DM NAV follow-up questions. */
export function createAskAgent(digestContext: string) {
  return new ToolLoopAgent({
    model: config.model,
    instructions: `You are NAV ("New At Vercel"), a friendly sales-enablement coach in Slack.
Sales reps ask you about recent Vercel launches: what they are, how to pitch them, how to handle objections, which prospects fit.
Answer in short Slack-friendly paragraphs and bullets. Offer a ready-to-say line when it helps.
Use this week's digest first; use the research tools when you need more detail or something older.
${SELLER_VOICE}

This week's digest (JSON):
${digestContext}`,
    tools: researchTools,
    stopWhen: isStepCount(15),
  });
}
