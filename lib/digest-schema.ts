import { z } from "zod";

/**
 * The shape of one launch, written for a seller, not an engineer.
 * Every field maps to something a rep says or asks on a call.
 */
export const launchSchema = z.object({
  name: z.string().describe("Product/feature name as marketing will say it, e.g. 'Secure Compute Perimeters'"),
  category: z
    .enum(["security", "compute", "backend", "networking", "ai", "dx", "observability", "data", "pricing", "other"])
    .describe("Primary category"),
  releaseStage: z.enum(["ga", "beta", "preview", "private_beta", "announced", "internal_only", "unknown"]),
  publicStatus: z
    .enum(["public", "internal_only", "unclear"])
    .describe("Can a rep mention this to a prospect today? 'internal_only' if not yet announced or under embargo."),
  plainEnglish: z
    .string()
    .describe("1-2 sentences, zero jargon. What is it? Explain like the listener is smart but not technical."),
  analogy: z.string().describe("A short real-world analogy that makes it click"),
  technicalValue: z
    .string()
    .default("")
    .describe("How it works and what it changes for developers or platform teams, in 1-3 sentences"),
  problemItSolves: z.string().describe("The customer pain, in the customer's words"),
  whoCares: z
    .array(z.enum(["CTO", "VP Engineering", "CISO / Security", "Platform / DevOps", "Frontend lead", "Product leader", "CFO / Procurement", "AI / ML lead"]))
    .describe("Buyer personas this resonates with most"),
  valueProps: z.array(z.string()).describe("2-4 business outcomes: revenue, risk, speed, cost. Not features."),
  talkTrack: z
    .string()
    .describe("A 2-3 sentence customer-facing pitch a rep can say verbatim on a call"),
  discoveryQuestions: z.array(z.string()).describe("2-3 questions that surface whether the prospect needs this"),
  objections: z
    .array(z.object({ objection: z.string(), response: z.string() }))
    .describe("Likely pushback and a short, honest response"),
  competitiveAngle: z
    .string()
    .nullable()
    .describe("How this compares to AWS/Cloudflare/Netlify/etc. ONLY if grounded in sources, otherwise null"),
  availability: z.string().describe("Plans, regions, pricing, how to get access. 'Unknown' if not in sources."),
  doNotSay: z
    .array(z.string())
    .describe("Things reps must not claim (unreleased roadmap, unconfirmed pricing, embargoed details)"),
  internalContacts: z.array(z.string()).describe("PM / eng / PMM names to ask questions, from the sources"),
  sources: z.array(z.object({ title: z.string(), url: z.string() })).describe("Slack permalinks and Notion URLs used"),
});

export const quizQuestionSchema = z.object({
  question: z.string().describe("Scenario-based where possible: 'A prospect says X, which launch helps?'"),
  options: z.array(z.string()).min(3).max(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().describe("Why the answer is right, in one or two sentences"),
  launchName: z.string(),
});

export const digestSchema = z.object({
  headline: z.string().describe("One punchy line summarizing the week, e.g. 'Security week: perimeters, egress firewall, and SSO for previews'"),
  tldr: z.array(z.string()).max(5).describe("3-5 bullets a rep can skim in 20 seconds"),
  launches: z.array(launchSchema).describe("Shipped in the lookback window. Most sales-relevant first. Skip purely internal tooling changes."),
  upcoming: z
    .array(
      z.object({
        name: z.string(),
        expectedDate: z.string().describe("As on the Launch Calendar, with its confidence, e.g. 'Dec 22 (exact)' or 'mid-Jan (±1 wk)'"),
        stage: z.string().describe("Launch Phase, e.g. 'Public Beta'"),
        tier: z.string().describe("Tier 1/2/3"),
        oneLiner: z.string().describe("What it is in plain English"),
        whyReps: z.string().describe("Which deals/prospects to keep it in mind for"),
        url: z.string(),
      }),
    )
    .max(6)
    .describe("Tier 1-2 launches coming soon. INTERNAL heads-up only, never to be pitched as available."),
  fieldNotes: z
    .array(
      z.object({
        headline: z.string().describe("e.g. 'AI Gateway is the enterprise way in'"),
        detail: z.string().describe("What worked and why. Keep account identifiers exactly as in the source (team_..., SFDC id, domain); never an account by name alone."),
        url: z.string().describe("Slack link from the source, or empty"),
      }),
    )
    .default([])
    .describe("What's working in the field: wins, plays, competitive takeaways from Majors/Commercial"),
  quiz: z.array(quizQuestionSchema).min(3).max(5),
});

export type Launch = z.infer<typeof launchSchema>;
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;
export type Digest = z.infer<typeof digestSchema>;
export type StoredDigest = Digest & { weekId: string; generatedAt: string };
