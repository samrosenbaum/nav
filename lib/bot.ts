import { Chat, type Thread } from "chat";
import { createSlackAdapter } from "@chat-adapter/slack";
import { createRedisState } from "@chat-adapter/state-redis";
import { getDigest, getLeaderboard, getStreak, recordAnswer, POINTS } from "./store";
import { createAskAgent } from "./agent";
import {
  DeepDiveCard,
  DigestHeaderCard,
  LaunchCard,
  LeaderboardCard,
  QuizInviteCard,
  QuizQuestionCard,
} from "./cards";
import type { StoredDigest } from "./digest-schema";
import { config } from "./config";

export const bot = new Chat({
  userName: "nav",
  adapters: { slack: createSlackAdapter() },
  state: createRedisState(), // reads REDIS_URL
});

// ---------- delivery ----------

/** Posts the full digest (header, one card per launch, quiz invite) into a thread/DM/channel. */
export async function postDigest(target: Pick<Thread, "post">, digest: StoredDigest) {
  await target.post(DigestHeaderCard({ digest }));
  for (const [i, launch] of digest.launches.entries()) {
    await target.post(LaunchCard({ launch, index: i, week: digest.weekId }));
  }
  if (digest.quiz.length) await target.post(QuizInviteCard({ digest }));
}

/** DMs every rep. Small concurrency to stay friendly with Slack rate limits. */
export async function deliverDigest(digest: StoredDigest, userIds: string[]) {
  await bot.initialize();
  const results = { sent: 0, failed: [] as string[] };
  const queue = [...userIds];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      try {
        await postDigest(await bot.openDM(id), digest);
        results.sent++;
      } catch (err) {
        console.error(`[nav] DM to ${id} failed`, err);
        results.failed.push(id);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  if (config.slack.digestChannelId) {
    await postDigest(bot.channel(`slack:${config.slack.digestChannelId}`), digest);
  }
  return results;
}

// ---------- quiz ----------

bot.onAction("nav_quiz_start", async (event) => {
  const digest = await getDigest(event.value);
  if (!digest?.quiz.length || !event.thread) return;
  await event.thread.post(
    QuizQuestionCard({ q: digest.quiz[0], index: 0, total: digest.quiz.length, week: digest.weekId }),
  );
});

bot.onAction("nav_quiz_answer", async (event) => {
  const [week, qStr, optStr] = (event.value ?? "").split("|");
  const qIndex = Number(qStr);
  const choice = Number(optStr);
  const digest = await getDigest(week);
  const q = digest?.quiz[qIndex];
  if (!digest || !q || !event.thread) return;

  const correct = choice === q.correctIndex;
  const result = await recordAnswer({
    week,
    userId: event.user.userId,
    questionIndex: qIndex,
    correct,
    totalQuestions: digest.quiz.length,
  });

  if (result.status === "already_answered") {
    await event.thread.post(`You already answered Q${qIndex + 1}. First answer counts! 😉`);
  } else {
    const answer = q.options[q.correctIndex];
    await event.thread.post(
      correct
        ? `✅ Correct! +${result.points} pts\n_${q.explanation}_`
        : `❌ Not quite. The answer was *${answer}*.\n_${q.explanation}_`,
    );
  }

  const next = digest.quiz[qIndex + 1];
  if (next) {
    await event.thread.post(
      QuizQuestionCard({ q: next, index: qIndex + 1, total: digest.quiz.length, week }),
    );
  } else if (result.status === "recorded") {
    const streak = await getStreak(event.user.userId);
    const board = await getLeaderboard("week", week, 5);
    await event.thread.post(
      result.perfectWeek
        ? `🎉 Perfect week! +${POINTS.perfectWeekBonus} bonus. Streak: ${streak} week${streak === 1 ? "" : "s"} 🔥`
        : "Quiz done! Review the launches above and try for a perfect score next week.",
    );
    await event.thread.post(LeaderboardCard({ title: `🏆 ${week} leaderboard`, rows: board }));
  }
});

bot.onAction("nav_deep_dive", async (event) => {
  const [week, idx] = (event.value ?? "").split("|");
  const launch = (await getDigest(week))?.launches[Number(idx)];
  if (launch && event.thread) await event.thread.post(DeepDiveCard({ launch }));
});

// ---------- slash command: /nav [latest|quiz|leaderboard|<question>] ----------

bot.onSlashCommand("/nav", async (event) => {
  const text = event.text.trim();
  const digest = await getDigest();
  const dm = await bot.openDM(event.user);

  if (!digest && text !== "leaderboard") {
    await event.channel.postEphemeral(event.user, "No digest yet. The first one lands Monday morning (scanned Friday).", {
      fallbackToDM: true,
    });
    return;
  }
  if (text === "" || text === "latest") return postDigest(dm, digest!);
  if (text === "quiz") return void dm.post(QuizInviteCard({ digest: digest! }));
  if (text === "leaderboard") {
    const [week, allTime] = await Promise.all([
      digest ? getLeaderboard("week", digest.weekId) : Promise.resolve([]),
      getLeaderboard("all-time"),
    ]);
    await event.channel.postEphemeral(event.user, LeaderboardCard({ title: "🏆 This week", rows: week }), {
      fallbackToDM: true,
    });
    await event.channel.postEphemeral(event.user, LeaderboardCard({ title: "👑 All time", rows: allTime }), {
      fallbackToDM: true,
    });
    return;
  }
  await answerQuestion(dm, text, digest!);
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
