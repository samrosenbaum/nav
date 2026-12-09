# NAV: New At Vercel

A weekly launch-enablement agent for Vercel sales. Every Friday, NAV scans Vercel's Slack launch channels and Notion launch trackers and works out what shipped that week. On Monday morning it DMs each rep a briefing they can use with a prospect that day. It covers what each launch is in plain English, why a customer cares, a talk track, discovery questions, objections, and what *not* to say. It's built like Duolingo: a weekly quiz keeps your 🔥 streak alive, and the points you earn buy real Vercel swag.

```
  Fri 22:00 UTC ─► /api/cron/scan-launches ──► digestAgent (AI SDK ToolLoopAgent, AI Gateway)
                                │  tools: listLaunchCalendar (Notion "Launches" DB), listRecentSlackLaunchPosts,
                                │         readSlackThread, searchSlack, listRecentNotionLaunchPages, readNotionPage
                                ▼
                     structured Digest (zod) ──► Redis (digest, covered launches)
                                                          │
  Mon 14:00 UTC ─► /api/cron/send-digest ◄────────────────┘
                                ▼
                 Chat SDK → Slack DMs to @sales group (+ optional #channel)
                                ▼
 /api/webhooks/slack ◄── quiz · streaks · swag store · "Objections & gotchas" · /nav · DM Q&A agent
  Thu 17:00 UTC ─► /api/cron/streak-reminder  ("🔥 your 3-week streak is on the line")
```

## V integration: V commits the digest, NAV gamifies it

V's weekly "new Vercel ships" workflow runs Fridays at 9am PT. Ask V to also commit its output to this repo as `content/digests/YYYY-MM-DD.md`.

1. V commits the file, and Vercel redeploys.
2. The first app visit after that, or the Friday 17:30 UTC cron on `/api/pull-from-v`, turns it into launch cards, talk tracks, field notes and the quiz.
3. Reps learn it, take the quiz, keep their 🔥 streak and spend points on swag.

V can only write to repos in Vercel GitHub orgs (e.g. `vercel-internal-playground`), so this repo has to live there. There's also a backup: with `SLACK_USER_TOKEN` and `V_DIGEST_CHANNEL_ID` set, NAV reads V's Slack post directly.

The digest includes account identifiers and deal details, so turn on **Vercel Authentication** under the project's Deployment Protection settings before sharing the URL.

## Demo mode (`/demo`)

`/demo` runs the whole game with no Slack, Redis or API keys: progress is saved in the browser's localStorage, and "Reset demo" starts over. The content is the ships from V's Nov 28 – Dec 5 test run, limited to public changelog facts; field notes are labeled examples. The real app (`/`) shows V's full digest and should sit behind Vercel Authentication.

## Fast path: paste or POST launch data

If the V agent already pulls launches, skip the Slack and Notion research and just send NAV the agent's output:

- **Paste** it at `/admin` (any format: markdown, JSON or a Slack message), or
- **POST** it from the V agent:
  ```bash
  curl -X POST https://YOUR-APP.vercel.app/api/ingest -H "Authorization: Bearer $NAV_INGEST_SECRET" --data-binary @launches.md
  ```

NAV turns it into explainers, talk tracks and a quiz in one model call. Reps then use the web app at `/`, which has Learn, a Duolingo-style quiz, streaks, the swag store, leaderboards and a profile page. It only needs `REDIS_URL` and AI Gateway: no Slack app and no Notion integration.

Reps sign in by typing a name. That's an honor system, fine for a demo; put Vercel SSO in front before a real rollout.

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
3. **👀 Coming soon**: Tier 1–2 launches due in the next two weeks, marked as an internal heads-up that reps must not pitch yet.
4. **Weekly quiz**: scenario-based multiple choice, e.g. "A CISO asks how to stop functions calling unknown hosts…".
5. **Ask NAV anything**: DM the bot or @mention it, e.g. "how do I pitch perimeters to a fintech?". The Q&A agent answers from this week's digest and can pull more from Slack and Notion.

Guardrails written into the prompt and schema:
- Every launch is tagged `publicStatus`. Cards for unannounced work show a "⚠️ Not public yet" banner.
- The agent may not invent customers, metrics, pricing or competitor claims.
- Every launch must cite the sources it used.

## The game (Duolingo for launches)

| Mechanic | How it works |
|---|---|
| 🔥 **Weekly streak** | Finish each week's quiz to grow your streak. A week is missed if you don't finish its quiz before the next one. |
| ⚡ **Streak boost** | The weekly bonus is multiplied by 1.1× per streak week, up to 2× |
| 💰 **Points** | 10 per correct answer and 2 per wrong one (for showing up). The weekly bonus is 10 for finishing, +20 for a perfect week, +10 for finishing within 24h of the Monday send, then × the streak boost. |
| 🏅 **Badges** | First Quiz, Sharpshooter (perfect week), Early Bird, and streak milestones at 4, 8, 12, 26 and 52 weeks. Milestones also give +50 to +500 bonus points. |
| 🧊 **Streak Freeze** | Costs 50 pts and you can hold 2. One is used automatically for each week you miss. |
| 🛍 **Swag store** | Spend points on stickers, socks, a tee, a bottle or a hoodie (`lib/swag.ts`). Redemptions are posted to `NAV_SWAG_CHANNEL_ID` so enablement can ship them. NAV never collects addresses. |
| 🏆 **Leaderboards** | Weekly and all-time, ranked by lifetime XP. Spending points never lowers XP. |
| ⏰ **Thursday nudge** | Reps who haven't finished the quiz get "your streak is on the line". |
| 🛠 **Admin** | `/nav grant @user 100` for contests, demos or manager shout-outs (`NAV_ADMIN_USER_IDS`) |

Slash commands: `/nav latest`, `/nav quiz`, `/nav me`, `/nav store`, `/nav leaderboard`, or `/nav <question>`.

The game logic is in `lib/game.ts` and covered by `tests/game.test.ts`: streaks, freezes, milestones, double-click races and overspending. Run it with:

```bash
REDIS_URL=redis://localhost:6379 npm test
```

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
| `lib/store.ts` | Redis: digests, sent markers, covered launches |
| `lib/game.ts` | Points, streaks, freezes, badges, leaderboards, atomic redemptions |
| `lib/swag.ts` | Swag catalog and prices. **Edit this to change the store.** |
| `app/api/cron/streak-reminder` | Thursday cron: nudge reps whose quiz isn't done (`?to=U123` for testing) |
| `scripts/load-digest.ts` | Store a reviewed or edited digest JSON as this week's digest |
| `app/api/cron/scan-launches` | Friday cron: research and store the digest (`?dryRun=1` returns JSON without storing) |
| `app/api/cron/send-digest` | Monday cron: DM the stored digest to reps (`?to=U123` tests on one person, `?force=1` re-sends) |
| `app/api/webhooks/slack` | Slack events, interactivity and slash command |
| `app/page.tsx` | Simple web view of the latest digest |
| `slack-manifest.yaml` | Slack app manifest (scopes, events, `/nav`) |

## Setup

1. **Deploy** to Vercel. Add **Redis** from the Marketplace, which sets `REDIS_URL`. AI Gateway authenticates through OIDC on Vercel. Locally, set `AI_GATEWAY_API_KEY`.
2. **Slack app**: create it from `slack-manifest.yaml` with your deployment URL, then install it.
   - Invite `@NAV` to each launch channel. `#launch-calendar-updates` matters most, plus `#vercel-changelog` and `#vercel-ship`. Channel IDs are in `.env.example`.
   - Set `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_SOURCE_CHANNEL_IDS`, and `SALES_USERGROUP_ID` and/or `SALES_REP_USER_IDS`.
   - Optional: `SLACK_USER_TOKEN` with `search:read` turns on workspace-wide search.
3. **Notion**: create an internal integration and share the **Launch Calendar → Launches** database with it. Then set `NOTION_TOKEN`. `NOTION_LAUNCH_CALENDAR_DATA_SOURCE_ID` is pre-filled in `.env.example`.
4. Set `CRON_SECRET`, `NAV_SWAG_CHANNEL_ID` and `NAV_ADMIN_USER_IDS`. All variables are listed in `.env.example`.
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
- **Daily bite**: one question a day from Tuesday to Thursday, for a true Duolingo-style daily streak.
- **Leagues**: bronze, silver and gold weekly leagues with promotion and relegation, like Duolingo.
- **Category badges**: "Security Specialist" after 5 correct security answers, "Perfect Month", and so on.
- **Manager view**: show quiz completion by team in `app/page.tsx`, so enablement can see who is falling behind.
- **Deal tie-in**: link launches to open opportunities in the CRM ("3 of your accounts use AWS NAT gateways, so pitch the egress firewall").
- **Review before send**: Friday's scan sends a preview to enablement, and Monday's send waits for an "Approve" click.
