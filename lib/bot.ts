import { Chat, type Thread } from "chat";
import { createSlackAdapter } from "@chat-adapter/slack";
import { createRedisState } from "@chat-adapter/state-redis";
import { getDigest, getSentAt } from "./store";
import { getLeaderboard, getProfile, grantPoints, hasCompleted, recordAnswer, redeem } from "./game";
import { getSwagItem } from "./swag";
import { createAskAgent } from "./agent";
import {
  AnswerFeedbackCard,
  CompletionCard,
  DeepDiveCard,
  DigestHeaderCard,
  LaunchCard,
  LeaderboardCard,
  ProfileCard,
  QuizInviteCard,
  QuizQuestionCard,
  RedeemConfirmCard,
  ReminderCard,
  StoreCard,
  UpcomingCard,
} from "./cards";
import type { StoredDigest } from "./digest-schema";
import { config, weekId } from "./config";

export const bot = new Chat({
  userName: "nav",
  adapters: {
    // Explicit values so the app builds and /demo deploys without Slack configured.
    // An unset signing secret becomes a random value, so every Slack request is rejected.
    slack: createSlackAdapter({
      botToken: process.env.SLACK_BOT_TOKEN ?? "",
      signingSecret: process.env.SLACK_SIGNING_SECRET ?? crypto.randomUUID(),
    }),
  },
  // Connects lazily on first use; the fallback URL only lets the app build without Redis (/demo needs none).
  state: createRedisState({ url: process.env.REDIS_URL ?? "redis://localhost:6379" }),
});

type Postable = Pick<Thread, "post">;

// ---------- delivery ----------

/** Posts the full digest: header (with the rep's streak/points), launch cards, coming soon, quiz invite. */
export async function postDigest(target: Postable, digest: StoredDigest, userId?: string) {
  const profile = userId ? await getProfile(userId, digest.weekId) : undefined;
  await target.post(DigestHeaderCard({ digest, profile }));
  for (const [i, launch] of digest.launches.entries()) {
    await target.post(LaunchCard({ launch, index: i, week: digest.weekId }));
  }
  const upcoming = UpcomingCard({ digest });
  if (upcoming) await target.post(upcoming);
  if (digest.quiz.length) await target.post(QuizInviteCard({ digest, profile }));
}

/** Runs `fn` for each user with small concurrency, to stay friendly with Slack rate limits. */
async function forEachUser(userIds: string[], fn: (id: string) => Promise<void>) {
  const results = { sent: 0, failed: [] as string[] };
  const queue = [...userIds];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      try {
        await fn(id);
        results.sent++;
      } catch (err) {
        console.error(`[nav] message to ${id} failed`, err);
        results.failed.push(id);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return results;
}

/** Monday: DM the digest to every rep. */
export async function deliverDigest(digest: StoredDigest, userIds: string[]) {
  await bot.initialize();
  const results = await forEachUser(userIds, async (id) => postDigest(await bot.openDM(id), digest, id));
  if (config.slack.digestChannelId) {
    await postDigest(bot.channel(`slack:${config.slack.digestChannelId}`), digest);
  }
  return results;
}

/** Thursday: nudge reps who haven't finished this week's quiz ("your streak is on the line"). */
export async function sendStreakReminders(digest: StoredDigest, userIds: string[]) {
  await bot.initialize();
  const pending: string[] = [];
  for (const id of userIds) if (!(await hasCompleted(digest.weekId, id))) pending.push(id);
  const results = await forEachUser(pending, async (id) => {
    const profile = await getProfile(id, digest.weekId);
    await (await bot.openDM(id)).post(ReminderCard({ profile, digest }));
  });
  return { ...results, alreadyDone: userIds.length - pending.length };
}

// ---------- quiz ----------

bot.onAction("nav_quiz_start", async (event) => {
  const digest = await getDigest(event.value);
  if (!digest?.quiz.length || !event.thread) return;
  if (await hasCompleted(digest.weekId, event.user.userId)) {
    await event.thread.post("✅ You've already finished this week's quiz. See you Monday!");
    return;
  }
  await event.thread.post(
    QuizQuestionCard({ q: digest.quiz[0], index: 0, total: digest.quiz.length, week: digest.weekId }),
  );
});

bot.onAction("nav_quiz_answer", async (event) => {
  const [week, qStr, optStr] = (event.value ?? "").split("|");
  const qIndex = Number(qStr);
  const digest = await getDigest(week);
  const q = digest?.quiz[qIndex];
  if (!digest || !q || !event.thread) return;

  const correct = Number(optStr) === q.correctIndex;
  const result = await recordAnswer({
    week,
    userId: event.user.userId,
    questionIndex: qIndex,
    correct,
    totalQuestions: digest.quiz.length,
    sentAt: await getSentAt(week),
  });

  if (result.status === "already_answered") {
    await event.thread.post(`You already answered Q${qIndex + 1}. First answer counts! 😉`);
  } else {
    await event.thread.post(AnswerFeedbackCard({ correct, q, points: result.points }));
  }

  const next = digest.quiz[qIndex + 1];
  if (next && result.status === "recorded") {
    await event.thread.post(QuizQuestionCard({ q: next, index: qIndex + 1, total: digest.quiz.length, week }));
  } else if (result.status === "recorded" && result.completion) {
    const profile = await getProfile(event.user.userId, week);
    await event.thread.post(CompletionCard({ c: result.completion, profile }));
  }
});

bot.onAction("nav_deep_dive", async (event) => {
  const [week, idx] = (event.value ?? "").split("|");
  const launch = (await getDigest(week))?.launches[Number(idx)];
  if (launch && event.thread) await event.thread.post(DeepDiveCard({ launch }));
});

// ---------- profile, leaderboard, store ----------

async function currentWeek() {
  return (await getDigest())?.weekId ?? weekId();
}

async function postLeaderboards(target: Postable) {
  const week = await currentWeek();
  const [thisWeek, allTime] = await Promise.all([getLeaderboard("week", week), getLeaderboard("all-time")]);
  await target.post(LeaderboardCard({ title: `🏆 This week (${week})`, rows: thisWeek }));
  await target.post(LeaderboardCard({ title: "👑 All time", rows: allTime }));
}

bot.onAction("nav_profile", async (event) => {
  if (!event.thread) return;
  await event.thread.post(ProfileCard({ profile: await getProfile(event.user.userId, await currentWeek()) }));
});

bot.onAction("nav_leaderboard", async (event) => {
  if (event.thread) await postLeaderboards(event.thread);
});

bot.onAction("nav_store", async (event) => {
  if (!event.thread) return;
  const { balance } = await getProfile(event.user.userId);
  await event.thread.post(StoreCard({ balance }));
});

bot.onAction("nav_redeem", async (event) => {
  const item = getSwagItem(event.value ?? "");
  if (!item || !event.thread) return;
  const { balance } = await getProfile(event.user.userId);
  if (balance < item.cost) {
    await event.thread.post(`You need ${item.cost - balance} more pts for ${item.emoji} ${item.name}. Keep that streak going! 🔥`);
    return;
  }
  await event.thread.post(RedeemConfirmCard({ item, balance }));
});

bot.onAction("nav_redeem_cancel", async (event) => {
  await event.thread?.post("No problem, your points are safe. 💰");
});

bot.onAction("nav_redeem_confirm", async (event) => {
  const item = getSwagItem(event.value ?? "");
  if (!item || !event.thread) return;
  const result = await redeem(event.user.userId, item.id);
  if (!result.ok) {
    const why = {
      insufficient_points: `Not enough points (you have ${result.balance}).`,
      freeze_cap: "You already hold the maximum number of streak freezes. 🧊",
      unknown_item: "That item isn't in the store anymore.",
    }[result.reason];
    await event.thread.post(`❌ ${why}`);
    return;
  }
  if (item.kind === "freeze") {
    await event.thread.post(`🧊 Streak Freeze equipped! If you miss a week it saves your streak. 💰 ${result.balance} pts left.`);
    return;
  }
  await event.thread.post(
    `🎉 Redeemed ${item.emoji} *${item.name}*! The enablement team will DM you for size and shipping details. 💰 ${result.balance} pts left.`,
  );
  if (config.slack.swagFulfillmentChannelId) {
    await bot
      .channel(`slack:${config.slack.swagFulfillmentChannelId}`)
      .post(`🛍 <@${event.user.userId}> redeemed ${item.emoji} *${item.name}* (${item.cost} pts). Ref \`${result.redemptionId}\`. Please reach out for size + shipping.`);
  }
});

// ---------- slash command ----------
// /nav [latest | quiz | me | store | leaderboard | grant @user 100 | <question>]

const HELP = [
  "*/nav* commands:",
  "• `/nav latest`: this week's launches",
  "• `/nav quiz`: take this week's quiz",
  "• `/nav me`: your streak, points and badges",
  "• `/nav store`: spend points on Vercel swag",
  "• `/nav leaderboard`: who's on top",
  "• `/nav <any question>`: ask about a launch, e.g. `/nav how do I pitch perimeters to a bank?`",
].join("\n");

bot.onSlashCommand("/nav", async (event) => {
  const text = event.text.trim();
  const [cmd, ...rest] = text.split(/\s+/);
  const userId = event.user.userId;
  const dm = await bot.openDM(event.user);
  const digest = await getDigest();

  switch (cmd.toLowerCase()) {
    case "help":
      return void (await dm.post(HELP));
    case "me":
    case "profile":
      return void (await dm.post(ProfileCard({ profile: await getProfile(userId, digest?.weekId) })));
    case "store":
    case "shop":
      return void (await dm.post(StoreCard({ balance: (await getProfile(userId)).balance })));
    case "leaderboard":
      return postLeaderboards(dm);
    case "grant": {
      if (!config.slack.adminUserIds.includes(userId)) return void (await dm.post("Only NAV admins can grant points."));
      const target = rest[0]?.match(/[UW][A-Z0-9]{6,}/)?.[0];
      const amount = Number(rest[1]);
      if (!target || !Number.isFinite(amount)) return void (await dm.post("Usage: `/nav grant @user 100`"));
      await grantPoints(target, amount, digest?.weekId ?? weekId());
      return void (await dm.post(`Granted ${amount} pts to <@${target}>.`));
    }
  }

  if (!digest) return void (await dm.post("No digest yet. Launches are scanned Friday and land here Monday morning."));
  if (text === "" || cmd === "latest") return postDigest(dm, digest, userId);
  if (cmd === "quiz") return void (await dm.post(QuizInviteCard({ digest, profile: await getProfile(userId, digest.weekId) })));
  await answerQuestion(dm, text, digest);
});

// ---------- conversational Q&A (DMs and @mentions) ----------

async function answerQuestion(thread: Thread, question: string, digest: StoredDigest | null) {
  const agent = createAskAgent(digest ? JSON.stringify(digest) : "No digest generated yet.");
  const result = await agent.stream({ prompt: question, abortSignal: thread.signal });
  await thread.post(result.fullStream);
}

bot.onDirectMessage(async (thread, message) => {
  await answerQuestion(thread, message.text, await getDigest());
});

bot.onNewMention(async (thread, message) => {
  await thread.subscribe();
  await answerQuestion(thread, message.text, await getDigest());
});

bot.onSubscribedMessage(async (thread, message) => {
  await answerQuestion(thread, message.text, await getDigest());
});
