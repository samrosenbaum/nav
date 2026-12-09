import { redeem, getProfile } from "@/lib/game";
import { getSwagItem } from "@/lib/swag";
import { webUserId } from "@/lib/web-user";
import { config } from "@/lib/config";

export async function POST(request: Request) {
  const { name, itemId } = await request.json();
  if (!name || !getSwagItem(itemId)) return Response.json({ error: "Unknown item" }, { status: 400 });
  const userId = webUserId(name);
  const result = await redeem(userId, itemId);
  const item = getSwagItem(itemId)!;
  if (result.ok && item.kind === "physical" && config.slack.swagFulfillmentChannelId && process.env.SLACK_BOT_TOKEN) {
    // Best effort: notify fulfillment in Slack if the bot is configured.
    const { WebClient } = await import("@slack/web-api");
    await new WebClient(process.env.SLACK_BOT_TOKEN).chat
      .postMessage({
        channel: config.slack.swagFulfillmentChannelId,
        text: `🛍 ${name} redeemed ${item.emoji} ${item.name} (${item.cost} pts) on the NAV web app. Ref ${result.redemptionId}`,
      })
      .catch((e) => console.error("[nav] swag notify failed", e));
  }
  return Response.json({ ...result, profile: await getProfile(userId) });
}
