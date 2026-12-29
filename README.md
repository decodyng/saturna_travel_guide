# Saturna guide

Travel planner for the June 19, 2027 wedding on Saturna Island, with a Claude chat.
Serves at `private.codywild.com/saturna_guide`.

## Run it

```bash
npm install
bash start.sh      # asks for a Claude API key, replaces any running preview, chat on
npm start          # http://localhost:8787/saturna_guide/  (chat needs ANTHROPIC_API_KEY)
npm run dev:fake   # http://localhost:8788/saturna_guide/  (chat with canned replies)
npm test
```

Settings can also go in a `.env` file here, which git ignores.

## Change the facts

Everything factual is in `public/data.js`: wedding time, timetables, fares and
estimates. The page and Claude both read it. When BC Ferries publishes June 2027,
replace the `summer2025` timetable there. When the ceremony time is known, set it
and `ceremonyConfirmed: true` in `TRIP`.

## Look

Styled after the couple's site. `node dev/draw-chart.mjs` redraws the backdrop and torn
edges. IM Fell stands in for their licensed title font, Geographica Hand.

## Deploy (as root on the server)

1. From an up-to-date checkout: `bash deploy/install.sh`
2. Fill in `/etc/saturna_guide.env`, then `systemctl restart saturna-guide`
3. Add this line inside the HTTPS `server` block for private.codywild.com, then
   `nginx -t && systemctl reload nginx`:

       include snippets/saturna_guide.conf;

The guide uses the login already protecting that site (`/etc/nginx/.htpasswd`).

Update: pull, then run step 1 again. The previous version stays in `/opt/saturna_guide/app.old`.
Logs: `journalctl -u saturna-guide`.

## Spending limits

15 requests per visitor per 10 minutes and `DAILY_LIMIT` (default 200) per day.
The daily count resets when the service restarts, so also set a monthly spend
limit in the Claude Console.

| Variable | Default |
|---|---|
| `ANTHROPIC_API_KEY` | none; chat is off without it |
| `WEDDING_SITE_URL`, `WEDDING_NAMES` | none; adds a menu link to the wedding site |
| `CLAUDE_MODEL` | `claude-opus-5-6` |
| `DAILY_LIMIT` | 200 |
| `PORT` | 8787 |
| `FARE_CACHE` | none; path to keep looked-up fares between restarts |
