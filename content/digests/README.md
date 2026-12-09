# V digests

V (Vercel's Slack agent) commits its weekly sales digest here every Friday as
`YYYY-MM-DD.md` (markdown, exactly as it would post it in Slack).

After the redeploy, NAV picks up the newest file automatically: on the first app
visit, or at the Friday cron. It turns the file into launch cards, talk tracks,
field notes and the weekly quiz. Only files whose names start with a date are read.
