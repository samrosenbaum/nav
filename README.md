# NAV: New At Vercel

A weekly launch-enablement agent for Vercel sales. Every Friday, NAV scans Vercel's Slack launch channels and Notion launch trackers and works out what shipped that week. On Monday morning it DMs each rep a briefing they can use with a prospect that day. It covers what each launch is in plain English, why a customer cares, a talk track, discovery questions, objections, and what *not* to say. A quiz with points, streaks and a leaderboard comes with it.

```
  Fri 22:00 UTC ─► /api/cron/scan-launches ──► digestAgent (AI SDK ToolLoopAgent, AI Gateway)
                                │  tools: listRecentSlackLaunchPosts, readSlackThread,
                                │         searchSlack, listRecentNotionLaunchPages, readNotionPage
                                ▼
                     structured Digest (zod) ──► Redis (digest, covered launches)
                                                          │
  Mon 14:00 UTC ─► /api/cron/send-digest ◄────────────────┘
                                ▼
                 Chat SDK → Slack DMs to @sales group (+ optional #channel)
                                ▼
 /api/webhooks/slack ◄── quiz buttons · "Objections & gotchas" · /nav · DMs/@mentions (Q&A agent)
```

## What a rep gets

1. **Header card**: the week's headline and a 20-second TL;DR.
2. **One card per launch**:
   - What it is (no jargon) and an analogy
   - The pain it solves
   - Business value props
   - 🗣 *Say this* talk track
   - ❓ *Ask this* discovery questions
   - Who cares (personas) and availability
   - Source links
   - An **Objections & gotchas** button that reveals objection handling, the competitive angle (only when a source backs it), 🚫 *don't say*, and who to ask internally
3. **Weekly quiz**: scenario-based multiple choice ("A CISO asks how to stop functions calling unknown hosts…"). Points per answer, a bonus for a perfect week, a streak, and weekly and all-time leaderboards.
4. **Ask NAV anything**: DM the bot or @mention it, e.g. "how do I pitch perimeters to a fintech?". The Q&A agent answers from this week's digest and can pull more from Slack and Notion.

Guardrails written into the prompt and schema:
- Every launch is tagged `publicStatus`. Cards for unannounced work show a "⚠️ Not public yet" banner.
- The agent may not invent customers, metrics, pricing or competitor claims.
- Every launch must cite the sources it used.

## Project layout

| Path | Purpose |
|---|---|
| `lib/agent.ts` | `digestAgent` (weekly research → structured digest) and `createAskAgent` (Q&A), plus the shared research tools |
| `lib/digest-schema.ts` | Zod schema for the sales-ready launch format and the quiz. **Edit this to change what reps get.** |
| `lib/sources/slack.ts` | Slack reads: channel history ranked by engagement, threads, optional workspace search |
| `lib/sources/notion.ts` | Notion reads: recently edited pages in launch data sources (search as fallback), page → markdown |
| `lib/digest.ts` | Runs the agent, de-dupes against launches covered in past weeks, stores the digest |
| `lib/bot.ts` | Chat SDK Slack bot: delivery, quiz flow, deep dives, `/nav`, DM and @mention Q&A |
| `lib/cards.tsx` | Slack cards (Chat SDK JSX → Block Kit). Call them as functions, e.g. `LaunchCard({...})` |
| `lib/store.ts` | Redis: digests, quiz answers, points, streaks, leaderboards |
| `app/api/cron/scan-launches` | Friday cron: research and store the digest (`?dryRun=1` returns JSON without storing) |
| `app/api/cron/send-digest` | Monday cron: DM the stored digest to reps (`?to=U123` tests on one person, `?force=1` re-sends) |
| `app/api/webhooks/slack` | Slack events, interactivity and slash command |
| `app/page.tsx` | Simple web view of the latest digest |
| `slack-manifest.yaml` | Slack app manifest (scopes, events, `/nav`) |

## Setup

1. **Deploy** to Vercel. Add **Redis** from the Marketplace, which sets `REDIS_URL`. AI Gateway authenticates through OIDC on Vercel. Locally, set `AI_GATEWAY_API_KEY`.
2. **Slack app**: create it from `slack-manifest.yaml` with your deployment URL, then install it.
   - Invite `@NAV` to each launch channel, e.g. `#launches`, `#changelog`, `#ship` and the product-announcement channels.
   - Set `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_SOURCE_CHANNEL_IDS`, and `SALES_USERGROUP_ID` and/or `SALES_REP_USER_IDS`.
   - Optional: `SLACK_USER_TOKEN` with `search:read` turns on workspace-wide search.
3. **Notion**: create an internal integration and share the launch calendar, PRD and release-notes databases with it. Then set `NOTION_TOKEN` and `NOTION_LAUNCH_DATA_SOURCE_IDS`.
4. Set `CRON_SECRET`. All variables are listed in `.env.example`.
5. **Test before turning it on for the team:**
   ```bash
   npm run preview-digest   # local: prints the digest JSON, stores and sends nothing
   ```
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" "https://YOUR-APP.vercel.app/api/cron/scan-launches"
   ```
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" "https://YOUR-APP.vercel.app/api/cron/send-digest?to=UYOURID"
   ```
   The second command runs a real scan and stores the result. The third sends the stored digest only to you.

**Schedule:** the scan runs Fridays at 22:00 UTC (2pm PT), so it includes Friday launches. The send runs Mondays at 14:00 UTC (6am PT / 9am ET / 2pm UK). Change both in `vercel.json`. The Monday job sends each digest only once. It also won't send a digest more than 6 days old, so if Friday's scan fails, reps don't get last week's digest again.

The model is set by `NAV_MODEL`, default `anthropic/claude-opus-5.5` through AI Gateway. Check the ID against `https://ai-gateway.vercel.sh/v1/models` before deploying.

## Gamification roadmap (ideas)

- **Pitch practice**: NAV plays a skeptical prospect persona (e.g. a CISO) and grades the rep's pitch for a launch against the value props.
- **Monthly champion**: post the all-time leaderboard to `#sales` on the first Monday of each month and tag managers.
- **Badges**: "Security Specialist" after 5 correct security answers, "Perfect Month", and so on. Store them next to the streaks in `lib/store.ts`.
- **Manager view**: show quiz completion by team in `app/page.tsx`, so enablement can see who is falling behind.
- **Deal tie-in**: link launches to open opportunities in the CRM ("3 of your accounts use AWS NAT gateways, so pitch the egress firewall").
- **Reminder nudge**: a Thursday cron that DMs reps who haven't taken the quiz yet.
