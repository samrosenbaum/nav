/** @jsxImportSource chat */
/**
 * Card components are plain functions returning Chat SDK JSX. Call them as
 * functions (FooCard({...})), not <FooCard />: Chat SDK only resolves its own
 * built-in elements.
 */
import { Actions, Button, Card, CardText, Divider, Field, Fields, LinkButton } from "chat";
import type { Launch, QuizQuestion, StoredDigest } from "./digest-schema";

const STAGE_LABEL: Record<Launch["releaseStage"], string> = {
  ga: "✅ GA",
  beta: "🧪 Beta",
  preview: "👀 Preview",
  private_beta: "🔒 Private beta",
  announced: "📣 Announced",
  internal_only: "🤫 Internal only",
  unknown: "❔ Stage unknown",
};

export function DigestHeaderCard({ digest }: { digest: StoredDigest }) {
  return (
    <Card title={`🚀 New At Vercel · ${digest.weekId}`} subtitle={digest.headline}>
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

export function QuizInviteCard({ digest }: { digest: StoredDigest }) {
  return (
    <Card title="🧠 Weekly NAV Quiz" subtitle={`${digest.quiz.length} questions · ~2 minutes`}>
      <CardText>15 pts per correct answer, +20 for a perfect week. Keep your streak alive. 🔥</CardText>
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
