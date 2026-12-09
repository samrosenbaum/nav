import type { StoredDigest } from "./digest-schema";

/**
 * Demo digest: the ships from V's Nov 28 – Dec 5, 2026 test run, limited to what the
 * public Vercel changelog says. "What's working in the field" items are fictional
 * examples. No internal metrics, customers, deals or unreleased items: this file ships
 * in the repo and the client bundle. The real app gets V's full digest behind Vercel
 * Authentication.
 */
export const DEMO_DIGEST: StoredDigest = {
  weekId: "2026-W49",
  generatedAt: "2026-12-05T17:00:00.000Z",
  headline: "Security week at re:Invent: lock down outbound traffic, scan code, and keep customer keys",
  tldr: [
    "Egress Firewall (private beta) gives security teams control of where Functions and Sandboxes can send data.",
    "Centralized Firewall (public beta) manages firewall rules for every project in one place.",
    "Security Deep Scans find vulnerabilities across a whole project, with a cost estimate up front.",
    "AI Gateway BYOK teams can now turn off fallback to Vercel's keys, which answers the \"we'll call providers directly\" objection.",
    "Vercel Board now supports bringing your own backend on your own Postgres.",
  ],
  launches: [
    {
      name: "Egress Firewall",
      category: "security",
      releaseStage: "private_beta",
      publicStatus: "public",
      plainEnglish:
        "Controls which outside services your Vercel Functions and Sandboxes are allowed to talk to. You allowlist the domains or IPs an app needs and everything else is blocked.",
      analogy: "A guest list for your app's outbound traffic.",
      technicalValue:
        "One policy covers many projects with no code changes, and traffic can route through Secure Compute for stable outbound IPs. Builds aren't covered yet.",
      problemItSolves:
        "Security reviewers ask \"how do you stop this AI agent or untrusted code from sending data somewhere it shouldn't?\" and teams have no good answer without building VPC egress rules on AWS.",
      whoCares: ["CISO / Security", "Platform / DevOps", "AI / ML lead"],
      valueProps: [
        "Pass security reviews for AI agents and untrusted code faster",
        "Reduce data-exfiltration risk without running network infrastructure",
        "Replace hand-built AWS VPC egress rules",
      ],
      talkTrack:
        "If you're running AI agents or customer code, Egress Firewall lets you decide exactly where that code can send data, and everything else is blocked. You get the outbound controls your security team asks for without building VPC egress rules on AWS.",
      discoveryQuestions: [
        "How do you control where your functions or agents can send data today?",
        "Has a security review ever slowed down an AI or agent project?",
      ],
      objections: [
        {
          objection: "We already do egress control in our AWS VPC.",
          response: "That works, but you maintain it per network. Here one policy covers many projects with no code changes, and you can still get stable IPs through Secure Compute.",
        },
        {
          objection: "Does it cover builds?",
          response: "Not yet. It covers Functions and Sandboxes today. Be upfront about that.",
        },
      ],
      competitiveAngle: null,
      availability: "Private beta",
      doNotSay: ["Don't say it covers builds", "Don't promise a GA date"],
      internalContacts: [],
      sources: [
        { title: "Changelog: Egress Firewall", url: "https://vercel.com/changelog/vercel-egress-firewall-is-available-in-private-beta" },
        { title: "re:Invent releases", url: "https://vercel.com/reinvent#releases" },
      ],
    },
    {
      name: "Centralized Firewall + managed AWS connector",
      category: "security",
      releaseStage: "beta",
      publicStatus: "public",
      plainEnglish:
        "Centralized Firewall lets a team manage firewall rules for every project in one place. Separately, a managed AWS connector on Vercel Connect issues short-lived, scoped AWS credentials.",
      analogy: "One security desk for the whole building instead of a guard at every door.",
      technicalValue:
        "Rules apply across projects from one place, and agents can manage the OWASP, Bot Protection and AI Bots rulesets from the CLI. The AWS connector replaces long-lived AWS keys with short-lived, scoped credentials.",
      problemItSolves: "Platform and security teams with dozens of projects can't keep firewall rules consistent, and long-lived cloud keys are an audit finding.",
      whoCares: ["CISO / Security", "Platform / DevOps"],
      valueProps: ["Consistent security policy across every project", "Fewer long-lived cloud credentials to rotate and audit"],
      talkTrack:
        "As you add projects, you don't want a different firewall setup on each one. Centralized Firewall gives your security team one place to set the rules, and the AWS connector means no more long-lived AWS keys sitting in environment variables.",
      discoveryQuestions: ["How many Vercel projects does your team run, and who owns their security settings?", "How do your apps authenticate to AWS today?"],
      objections: [{ objection: "Is it production-ready?", response: "Centralized Firewall is in public beta. Position it as early access with the product team behind it." }],
      competitiveAngle: null,
      availability: "Centralized Firewall: public beta",
      doNotSay: ["Don't call Centralized Firewall GA"],
      internalContacts: [],
      sources: [
        { title: "Changelog: Centralized Firewall", url: "https://vercel.com/changelog/centralized-firewall-management-now-in-public-beta" },
        { title: "Changelog: managed AWS connector", url: "https://vercel.com/changelog/vercel-connect-adds-a-managed-aws-connector" },
      ],
    },
    {
      name: "Security Deep Scans",
      category: "security",
      releaseStage: "ga",
      publicStatus: "public",
      plainEnglish: "Checks a whole project or repo for vulnerabilities, from the dashboard or the CLI.",
      analogy: "A home inspection for your codebase before you move in.",
      technicalValue:
        "You see a cost estimate before the scan starts. Findings show on the scan page, the vulnerabilities page and in the CLI.",
      problemItSolves: "Security and regulated buyers want code scanning but don't want to buy and wire up another tool.",
      whoCares: ["CISO / Security", "VP Engineering"],
      valueProps: ["Code scanning without another vendor", "An easy add-on for renewals"],
      talkTrack:
        "Your team can scan an entire project for vulnerabilities right from Vercel and see the cost before it runs. No separate scanning tool to buy or integrate.",
      discoveryQuestions: ["What do you use for code or dependency scanning today?", "Is security scanning part of your renewal or audit checklist?"],
      objections: [{ objection: "We already have a scanner.", response: "Great. Deep Scans runs where you deploy, so it's an easy second opinion without another integration." }],
      competitiveAngle: null,
      availability: "Unknown (check the changelog for plan details)",
      doNotSay: [],
      internalContacts: [],
      sources: [{ title: "Changelog: Deep Scans", url: "https://vercel.com/changelog/vercel-security-deep-scans" }],
    },
    {
      name: "AI Gateway: BYOK fallback control, new models, Gateway in Vercel MCP",
      category: "ai",
      releaseStage: "ga",
      publicStatus: "public",
      plainEnglish:
        "Teams that bring their own provider keys can now turn off fallback to Vercel's keys. GLM 5.4 and Ergo 1.0 (both with 1M-token context) are now available, and Vercel MCP can call Gateway models.",
      analogy: "Use your own credit card, but keep the concierge who reroutes you when a flight is cancelled.",
      technicalValue:
        "Retries can use only the customer's own keys, at $0.20 per 1,000 successful requests. The MCP release adds tools for text, images, classification, routing and typed extraction, billed to existing Gateway credits.",
      problemItSolves: "Enterprises with their own model contracts think they don't need a gateway and will just call providers directly.",
      whoCares: ["AI / ML lead", "CTO", "CFO / Procurement"],
      valueProps: ["Keep existing provider contracts and keys", "Still get routing, failover and spend controls", "Access to new long-context models"],
      talkTrack:
        "You can keep your own contracts and keys with every model provider and still get routing, failover and controls from AI Gateway. And if you want, retries only ever use your keys.",
      discoveryQuestions: ["Do you have direct contracts with model providers today?", "What happens in your app when a provider has an outage?"],
      objections: [
        {
          objection: "We'll just call the providers directly.",
          response: "You can keep your keys and contracts. The Gateway adds routing, failover and controls on top, and with fallback turned off retries never use Vercel's keys.",
        },
      ],
      competitiveAngle: null,
      availability: "Available on AI Gateway",
      doNotSay: [],
      internalContacts: [],
      sources: [
        { title: "Changelog: BYOK fallback control", url: "https://vercel.com/changelog/byok-teams-on-ai-gateway-can-now-use-their-own-keys-for-fallback" },
        { title: "Changelog: Vercel MCP runs Gateway models", url: "https://vercel.com/changelog/vercel-mcp-can-now-run-ai-gateway-models" },
      ],
    },
    {
      name: "Vercel Board + bring your own backend",
      category: "dx",
      releaseStage: "ga",
      publicStatus: "public",
      plainEnglish: "A real-time event and thread system with a CLI-first interface. You can now mount Board in your own app on your own Postgres.",
      analogy: "A shared whiteboard your team and your agents can both write on.",
      technicalValue: "CLI-first, real-time events and threads. With bring your own backend, Board runs inside your app on your own Postgres.",
      problemItSolves: "Teams want a shared, real-time place for people and agents to coordinate without building one from scratch.",
      whoCares: ["VP Engineering", "Frontend lead"],
      valueProps: ["Real-time coordination for teams and agents out of the box", "Keep the data in your own database"],
      talkTrack: "Board gives your team and your agents a real-time shared space, and now you can run it inside your own app on your own Postgres.",
      discoveryQuestions: ["How fast does your team get new platform capabilities today?"],
      objections: [],
      competitiveAngle: null,
      availability: "Available now",
      doNotSay: [],
      internalContacts: [],
      sources: [{ title: "Changelog: bring your own backend", url: "https://vercel.com/changelog/bring-your-own-backend-for-vercel-board" }],
    },
    {
      name: "Tinsel Alpha: free stealth model on AI Gateway",
      category: "ai",
      releaseStage: "preview",
      publicStatus: "public",
      plainEnglish: "A small model built for coding agents, repeated subtasks and tool calling, free during its stealth period. Model ID: stealth/tinsel-alpha.",
      analogy: "A free trial for the busywork part of an AI agent.",
      technicalValue: "Customer data isn't used for training. It doesn't support zero data retention (ZDR).",
      problemItSolves: "Agent builders want cheap capacity for repetitive tool calls.",
      whoCares: ["AI / ML lead"],
      valueProps: ["Try agent tool-calling capacity at no cost"],
      talkTrack: "If you're building agents, you can try Tinsel Alpha on AI Gateway for free for the repetitive tool-calling steps.",
      discoveryQuestions: ["Are you building agents that make lots of small tool calls?"],
      objections: [{ objection: "We need zero data retention.", response: "Then Tinsel isn't a fit: it doesn't support ZDR. Point them to ZDR-supported models on the Gateway." }],
      competitiveAngle: null,
      availability: "Free during the stealth period",
      doNotSay: ["Don't pitch it to ZDR-sensitive accounts"],
      internalContacts: [],
      sources: [{ title: "Changelog: Tinsel Alpha", url: "https://vercel.com/changelog/tinsel-alpha-is-now-available-in-stealth-for-free-on-ai-gateway" }],
    },
  ],
  fieldNotes: [
    {
      headline: "Example: compliance controls open the enterprise conversation",
      detail: "Illustrative field note. In V's real digest this section lists what Majors and Commercial reps say is working this week, with Slack links and account identifiers.",
      url: "",
    },
    {
      headline: "Example: tie a new ship to an open deal",
      detail: "Illustrative field note. A rep uses Egress Firewall to clear a security review that was blocking an AI agent rollout.",
      url: "",
    },
  ],
  upcoming: [],
  quiz: [
    {
      question: "A CISO says: \"We can't let our AI agents call arbitrary hosts on the internet.\" What do you pitch?",
      options: ["Egress Firewall", "Security Deep Scans", "Vercel Board", "Tinsel Alpha"],
      correctIndex: 0,
      explanation: "Egress Firewall allowlists the domains or IPs Functions and Sandboxes can reach and blocks everything else.",
      launchName: "Egress Firewall",
    },
    {
      question: "A prospect says: \"We have our own OpenAI and Anthropic contracts, so we'll just call them directly.\" Best response?",
      options: [
        "Switch to Vercel's keys to save money",
        "Keep your keys and contracts; AI Gateway adds routing, failover and controls, and can retry on your keys only",
        "Use Tinsel Alpha instead",
        "Gateway only works with Vercel-hosted models",
      ],
      correctIndex: 1,
      explanation: "BYOK teams can now turn off fallback to Vercel's keys, so customers keep their contracts and still get Gateway's routing and controls.",
      launchName: "AI Gateway",
    },
    {
      question: "A bank requires zero data retention (ZDR) for every model. Which launch should you NOT pitch?",
      options: ["Egress Firewall", "Centralized Firewall", "Tinsel Alpha", "Security Deep Scans"],
      correctIndex: 2,
      explanation: "Tinsel Alpha doesn't support ZDR, so it doesn't fit ZDR-sensitive accounts.",
      launchName: "Tinsel Alpha",
    },
    {
      question: "A platform team runs 40 Vercel projects and can't keep firewall rules consistent. What helps most?",
      options: ["Tinsel Alpha", "Centralized Firewall", "Vercel Board", "Security Deep Scans"],
      correctIndex: 1,
      explanation: "Centralized Firewall (public beta) manages firewall rules for every project in one place.",
      launchName: "Centralized Firewall",
    },
  ],
};
