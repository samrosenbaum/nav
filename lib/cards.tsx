/** @jsxImportSource chat */
/**
 * Card components are plain functions returning Chat SDK JSX. Call them as
 * functions (FooCard({...})), not <FooCard />: Chat SDK only resolves its own
 * built-in elements.
 */
import { Actions, Button, Card, CardText, Divider, Field, Fields, LinkButton } from "chat";
import type { Launch, QuizQuestion, StoredDigest } from "./digest-schema";
import type { Completion, Profile } from "./game";
import { streakMultiplier } from "./game-rules";
import { MAX_FREEZES, SWAG, type SwagItem } from "./swag";

const flame = (streak: number) => (streak > 0 ? `🔥 ${streak}-week streak` : "🌱 No streak yet");
const statsLine = (p: Profile) =>
  `${flame(p.streak)} · 💰 ${p.balance} pts · 🧊 ${p.freezes}/${MAX_FREEZES} freezes${p.rank ? ` · #${p.rank} all-time` : ""}`;

const STAGE_LABEL: Record<Launch["releaseStage"], string> = {
  ga: "✅ GA",
  beta: "🧪 Beta",
  preview: "👀 Preview",
  private_beta: "🔒 Private beta",
  announced: "📣 Announced",
  internal_only: "🤫 Internal only",
  unknown: "❔ Stage unknown",
};

export function DigestHeaderCard({ digest, profile }: { digest: StoredDigest; profile?: Profile }) {
  return (
    <Card title={`🚀 New At Vercel · ${digest.weekId}`} subtitle={digest.headline}>
      {profile ? <CardText>{statsLine(profile)}</CardText> : null}
      <CardText>{digest.tldr.map((t) => `• ${t}`).join("\n")}</CardText>
      <CardText>
        {`${digest.launches.length} launches below. Reply here with any question ("how do I pitch this to a fintech CISO?") and I'll answer.`}
      </CardText>
    </Card>
  );
}

export function LaunchCard({ launch, index, week }: { launch: Launch; index: number; week: string }) {
  const internal = launch.publicStatus !== "public";
  return (
    <Card title={launch.name} subtitle={`${STAGE_LABEL[launch.releaseStage]} · ${launch.category}`}>
      {internal ? (
        <CardText style="bold">⚠️ Not public yet. Do not share with prospects.</CardText>
      ) : null}
      <CardText>{`**What it is:** ${launch.plainEnglish}\n_Think of it like:_ ${launch.analogy}`}</CardText>
      {launch.technicalValue ? <CardText>{`**Technical value:** ${launch.technicalValue}`}</CardText> : null}
      <CardText>{`**The pain it solves:** ${launch.problemItSolves}`}</CardText>
      <CardText>{`**Why customers care:**\n${launch.valueProps.map((v) => `• ${v}`).join("\n")}`}</CardText>
      <CardText>{`**🗣 Say this:** "${launch.talkTrack}"`}</CardText>
      <CardText>{`**❓ Ask this:**\n${launch.discoveryQuestions.map((q) => `• ${q}`).join("\n")}`}</CardText>
      <Fields>
        <Field label="Who cares" value={launch.whoCares.join(", ")} />
        <Field label="Availability" value={launch.availability} />
      </Fields>
      <Actions>
        <Button id="nav_deep_dive" value={`${week}|${index}`}>
          Objections & gotchas
        </Button>
        {launch.sources.slice(0, 2).map((s) => (
          <LinkButton url={s.url}>{s.title.slice(0, 30)}</LinkButton>
        ))}
      </Actions>
    </Card>
  );
}

export function DeepDiveCard({ launch }: { launch: Launch }) {
  return (
    <Card title={`${launch.name}: objections & gotchas`}>
      <CardText>
        {launch.objections.map((o) => `**"${o.objection}"**\n→ ${o.response}`).join("\n\n") ||
          "No common objections captured yet."}
      </CardText>
      {launch.competitiveAngle ? <CardText>{`**Competitive angle:** ${launch.competitiveAngle}`}</CardText> : null}
      <Divider />
      <CardText>
        {`**🚫 Don't say:**\n${launch.doNotSay.map((d) => `• ${d}`).join("\n") || "• Nothing flagged"}`}
      </CardText>
      {launch.internalContacts.length ? (
        <CardText>{`**Ask:** ${launch.internalContacts.join(", ")}`}</CardText>
      ) : null}
    </Card>
  );
}

export function QuizInviteCard({ digest, profile }: { digest: StoredDigest; profile?: Profile }) {
  const next = (profile?.streak ?? 0) + 1;
  const pitch = profile?.completedThisWeek
    ? "✅ You've already finished this week's quiz. Nice."
    : profile && profile.streak > 0
      ? `Finish it to make it a 🔥 ${next}-week streak and earn a ${streakMultiplier(next).toFixed(1)}x weekly bonus.`
      : "Finish it to start your 🔥 streak. Do it today for the 🐦 Early Bird bonus.";
  return (
    <Card title="🧠 Weekly NAV Quiz" subtitle={`${digest.quiz.length} questions · ~2 minutes`}>
      <CardText>{pitch}</CardText>
      <CardText>10 pts per correct answer · +20 perfect week · +10 if done within 24h · streak milestones unlock badges and bonus points.</CardText>
      <Actions>
        <Button id="nav_quiz_start" value={digest.weekId} style="primary">
          Start quiz
        </Button>
      </Actions>
    </Card>
  );
}

export function QuizQuestionCard({ q, index, total, week }: { q: QuizQuestion; index: number; total: number; week: string }) {
  return (
    <Card title={`Question ${index + 1} of ${total}`}>
      <CardText>{q.question}</CardText>
      <Actions>
        {q.options.map((opt, i) => (
          <Button id="nav_quiz_answer" value={`${week}|${index}|${i}`}>
            {`${String.fromCharCode(65 + i)}. ${opt}`.slice(0, 75)}
          </Button>
        ))}
      </Actions>
    </Card>
  );
}

export function LeaderboardCard({
  title,
  rows,
}: {
  title: string;
  rows: { value: string; score: number }[];
}) {
  const medals = ["🥇", "🥈", "🥉"];
  const body = rows.length
    ? rows.map((r, i) => `${medals[i] ?? `${i + 1}.`} <@${r.value}> · ${r.score} pts`).join("\n")
    : "No scores yet. Be the first!";
  return (
    <Card title={title}>
      <CardText>{body}</CardText>
    </Card>
  );
}

export function UpcomingCard({ digest }: { digest: StoredDigest }) {
  if (!digest.upcoming?.length) return null;
  return (
    <Card title="👀 Coming soon" subtitle="Internal heads-up only. Don't pitch these as available yet.">
      <CardText>
        {digest.upcoming
          .map((u) => `*<${u.url}|${u.name}>* · ${u.tier} · ${u.stage} · ${u.expectedDate}\n${u.oneLiner}\n_Keep in mind for:_ ${u.whyReps}`)
          .join("\n\n")}
      </CardText>
    </Card>
  );
}

export function AnswerFeedbackCard({ correct, q, points }: { correct: boolean; q: QuizQuestion; points: number }) {
  return (
    <Card title={correct ? `✅ Correct! +${points} pts` : `❌ Not quite. +${points} pts for showing up`}>
      {correct ? null : <CardText>{`The answer was *${q.options[q.correctIndex]}*.`}</CardText>}
      <CardText>{`_${q.explanation}_`}</CardText>
    </Card>
  );
}

export function CompletionCard({ c, profile }: { c: Completion; profile: Profile }) {
  const lines = [
    `You got *${c.correctCount}/${c.total}* right.`,
    c.streakReset ? "💔 Your old streak ended, but a new one starts today." : null,
    c.freezesUsed ? `🧊 Used ${c.freezesUsed} streak freeze${c.freezesUsed > 1 ? "s" : ""} to save your streak.` : null,
    `*Weekly bonus: +${c.bonus} pts* (${[
      "completion",
      c.perfect ? "perfect week" : null,
      c.earlyBird ? "early bird" : null,
    ]
      .filter(Boolean)
      .join(" + ")} × ${c.multiplier.toFixed(1)} streak boost)`,
    c.newBadges.length ? `🏅 New badge${c.newBadges.length > 1 ? "s" : ""}: ${c.newBadges.join(", ")}` : null,
    statsLine(profile),
  ].filter(Boolean);
  return (
    <Card title={c.streak > 1 ? `🔥 ${c.streak}-week streak!` : "🔥 Streak started!"} subtitle="See you next Monday.">
      <CardText>{lines.join("\n")}</CardText>
      <Actions>
        <Button id="nav_store" style="primary">🛍 Swag store</Button>
        <Button id="nav_leaderboard">🏆 Leaderboard</Button>
        <Button id="nav_profile">👤 My profile</Button>
      </Actions>
    </Card>
  );
}

export function ProfileCard({ profile }: { profile: Profile }) {
  return (
    <Card title="👤 Your NAV profile">
      <Fields>
        <Field label="Streak" value={`${flame(profile.streak)}${profile.streakAtRisk ? " (at risk ⚠️)" : ""}`} />
        <Field label="Best streak" value={`${profile.bestStreak} weeks`} />
        <Field label="Points to spend" value={`💰 ${profile.balance}`} />
        <Field label="Lifetime XP" value={`${profile.xp}${profile.rank ? ` (#${profile.rank})` : ""}`} />
        <Field label="Streak freezes" value={`🧊 ${profile.freezes}/${MAX_FREEZES}`} />
        <Field label="This week" value={profile.completedThisWeek ? "✅ Quiz done" : "⏳ Quiz waiting"} />
      </Fields>
      <CardText>{profile.badges.length ? `🏅 ${profile.badges.join(" · ")}` : "🏅 No badges yet. Finish a quiz to earn your first."}</CardText>
      <Actions>
        <Button id="nav_store" style="primary">🛍 Swag store</Button>
        <Button id="nav_leaderboard">🏆 Leaderboard</Button>
      </Actions>
    </Card>
  );
}

export function StoreCard({ balance }: { balance: number }) {
  return (
    <Card title="🛍 NAV Swag Store" subtitle={`You have 💰 ${balance} pts`}>
      {SWAG.map((item) => (
        <CardText>{`${item.emoji} *${item.name}* · ${item.cost} pts${balance >= item.cost ? "" : ` (${item.cost - balance} to go)`}\n${item.description}`}</CardText>
      ))}
      <Actions>
        {SWAG.map((item) => (
          <Button id="nav_redeem" value={item.id}>{`${item.emoji} ${item.name}`}</Button>
        ))}
      </Actions>
    </Card>
  );
}

export function RedeemConfirmCard({ item, balance }: { item: SwagItem; balance: number }) {
  return (
    <Card title={`Redeem ${item.emoji} ${item.name}?`}>
      <CardText>{`This costs *${item.cost} pts*. You'll have ${balance - item.cost} left.`}</CardText>
      <Actions>
        <Button id="nav_redeem_confirm" value={item.id} style="primary">Yes, redeem</Button>
        <Button id="nav_redeem_cancel">Cancel</Button>
      </Actions>
    </Card>
  );
}

export function ReminderCard({ profile, digest }: { profile: Profile; digest: StoredDigest }) {
  const title =
    profile.streak > 0 ? `🔥 Your ${profile.streak}-week streak is on the line!` : "🌱 Start your NAV streak this week";
  const body =
    profile.streak > 0
      ? `This week's ${digest.quiz.length}-question quiz takes about 2 minutes. Finish it by Sunday to keep your streak${profile.freezes ? ` (you have 🧊 ${profile.freezes} freeze${profile.freezes > 1 ? "s" : ""} as backup)` : ""}.`
      : `${digest.quiz.length} quick questions on this week's launches. Points go toward Vercel swag.`;
  return (
    <Card title={title}>
      <CardText>{body}</CardText>
      <Actions>
        <Button id="nav_quiz_start" value={digest.weekId} style="primary">Start quiz</Button>
      </Actions>
    </Card>
  );
}
