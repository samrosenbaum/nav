import { WebClient } from "@slack/web-api";
import { config } from "./config";

const slack = new WebClient(process.env.SLACK_BOT_TOKEN);

/** Sales reps who get the weekly DM: members of a user group (e.g. @sales) plus any explicit IDs. */
export async function getRecipientUserIds(): Promise<string[]> {
  const ids = new Set(config.slack.recipientUserIds);
  if (config.slack.recipientUsergroupId) {
    const res = await slack.usergroups.users.list({ usergroup: config.slack.recipientUsergroupId });
    for (const id of res.users ?? []) ids.add(id);
  }
  return [...ids];
}
