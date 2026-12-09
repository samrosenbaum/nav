import { after } from "next/server";
import { bot } from "@/lib/bot";

export const maxDuration = 300;

/** Slack Events, Interactivity (quiz buttons) and the /nav slash command all point here. */
export async function POST(request: Request): Promise<Response> {
  return bot.webhooks.slack(request, { waitUntil: (task) => after(() => task) });
}
