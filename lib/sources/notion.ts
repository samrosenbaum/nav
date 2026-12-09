import { Client, isFullPage } from "@notionhq/client";
import { config, lookbackStart } from "../config";

const notion = new Client({ auth: process.env.NOTION_TOKEN });

type PageSummary = { id: string; title: string; url: string; lastEdited: string; properties: Record<string, string> };

/** Flattens Notion property values into short strings (status, owner, launch date, etc.). */
function summarizeProperties(props: Record<string, any>): { title: string; properties: Record<string, string> } {
  let title = "Untitled";
  const out: Record<string, string> = {};
  for (const [name, p] of Object.entries(props)) {
    const v = (() => {
      switch (p.type) {
        case "title":
          title = p.title.map((t: any) => t.plain_text).join("") || title;
          return null;
        case "rich_text":
          return p.rich_text.map((t: any) => t.plain_text).join("");
        case "select":
          return p.select?.name;
        case "status":
          return p.status?.name;
        case "multi_select":
          return p.multi_select.map((s: any) => s.name).join(", ");
        case "date":
          return p.date?.start;
        case "people":
          return p.people.map((u: any) => u.name).filter(Boolean).join(", ");
        case "url":
          return p.url;
        case "checkbox":
          return String(p.checkbox);
        default:
          return null;
      }
    })();
    if (v) out[name] = String(v).slice(0, 300);
  }
  return { title, properties: out };
}

/**
 * Pages edited within the lookback window from configured launch trackers
 * (e.g. "Launch Calendar", "PRDs", "Changelog drafts"), plus a workspace search
 * fallback when no data sources are configured.
 */
export async function listRecentLaunchPages(opts: { days?: number; query?: string } = {}) {
  const since = lookbackStart(opts.days).toISOString();
  const pages: PageSummary[] = [];

  for (const data_source_id of config.notion.dataSourceIds) {
    const res = await notion.dataSources.query({
      data_source_id,
      filter: { timestamp: "last_edited_time", last_edited_time: { on_or_after: since } },
      sorts: [{ timestamp: "last_edited_time", direction: "descending" }],
      page_size: 50,
    });
    for (const r of res.results) {
      if (!isFullPage(r)) continue;
      pages.push({ id: r.id, url: r.url, lastEdited: r.last_edited_time, ...summarizeProperties(r.properties) });
    }
  }

  if (!config.notion.dataSourceIds.length || opts.query) {
    const res = await notion.search({
      query: opts.query ?? "launch",
      filter: { property: "object", value: "page" },
      sort: { timestamp: "last_edited_time", direction: "descending" },
      page_size: 30,
    });
    for (const r of res.results) {
      if (!isFullPage(r) || r.last_edited_time < since) continue;
      pages.push({ id: r.id, url: r.url, lastEdited: r.last_edited_time, ...summarizeProperties(r.properties) });
    }
  }
  return pages;
}

/**
 * Vercel's company Launch Calendar ("Launches" database). Returns launches whose
 * Launch Date falls in [from, to], with the fields sellers care about:
 * Launch Phase, Tier, Shipped, Plans, Rollout Gate, User Problem, Changelog/Blog links.
 */
export async function listLaunchCalendar(opts: { from: string; to: string }) {
  const data_source_id = config.notion.launchCalendarDataSourceId;
  if (!data_source_id) return { error: "NOTION_LAUNCH_CALENDAR_DATA_SOURCE_ID is not set." };
  const pages: PageSummary[] = [];
  let cursor: string | undefined;
  do {
    const res = await notion.dataSources.query({
      data_source_id,
      filter: {
        and: [
          { property: "Launch Date", date: { on_or_after: opts.from } },
          { property: "Launch Date", date: { on_or_before: opts.to } },
        ],
      },
      sorts: [{ property: "Launch Date", direction: "ascending" }],
      page_size: 100,
      start_cursor: cursor,
    });
    for (const r of res.results) {
      if (!isFullPage(r)) continue;
      const s = summarizeProperties(r.properties);
      if (s.properties["Tier"] === "Internal" || s.properties["Launch Phase"] === "Dogfood / Vercel Internal") continue;
      pages.push({ id: r.id, url: r.url, lastEdited: r.last_edited_time, ...s });
    }
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor && pages.length < 300);
  return pages;
}

/** Full page body as markdown (PRDs, launch briefs, FAQ docs). */
export async function readPage(opts: { pageId: string }) {
  const res = await notion.pages.retrieveMarkdown({ page_id: opts.pageId });
  const markdown = "markdown" in res ? String(res.markdown) : JSON.stringify(res);
  return { pageId: opts.pageId, markdown: markdown.slice(0, 20_000) };
}
