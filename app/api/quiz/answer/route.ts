import { getDigest } from "@/lib/store";
import { getProfile, recordAnswer } from "@/lib/game";
import { webUserId } from "@/lib/web-user";

export async function POST(request: Request) {
  const { name, week, questionIndex, choice } = await request.json();
  const digest = await getDigest(week);
  const q = digest?.quiz[questionIndex];
  if (!name || !digest || !q) return Response.json({ error: "Unknown question" }, { status: 400 });
  const userId = webUserId(name);
  const correct = Number(choice) === q.correctIndex;
  const result = await recordAnswer({
    week,
    userId,
    questionIndex,
    correct,
    totalQuestions: digest.quiz.length,
    // Web MVP: early bird counts from when the digest was generated.
    sentAt: digest.generatedAt,
  });
  return Response.json({
    ...result,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    profile: await getProfile(userId, week),
  });
}
