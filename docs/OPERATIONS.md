# Operations

## Services

| Service | Used for | Key | Cost today | If it's down |
|---|---|---|---|---|
| Vercel | Hosting, server functions | account | Plan not changed | Site down; roll back or wait |
| Supabase | Accounts, saved trips, usage limits | public + service role | Free project pauses when idle | Planning keeps working signed out |
| Gemini | AI planner and chat | `GEMINI_API_KEY` | Free tier | Own engine and example/real-places plans |
| SerpApi | Flights, hotels | `SERPAPI_API_KEY` | Free monthly searches | Estimates, labeled |
| EIA | US gas price | `EIA_API_KEY` | Free | Estimate, labeled |
| Open-Meteo, Wikipedia, Wikivoyage, Overpass, OSRM, OpenFreeMap, Nager.Date, Frankfurter, BigDataCloud | Weather, places, maps, holidays, rates | none | Free, best effort | The page says so and stays usable |

Open-Meteo's free tier is for non-commercial use, and Vercel's Hobby plan is too: earning money (partners included) needs both reviewed first.

## Usage limits (migrations 0005, 0008 and 0009, table `usage_limits`)

| Feature | Account/hour | Account/day (first day) | Account/month | App/day | App/month |
|---|---|---|---|---|---|
| AI plan | 60 | 60 (45) | 600 | 400 | 8,000 |
| AI chat | 80 | 100 (60) | 1,500 | 900 | 18,000 |
| Price searches | 20 | 15 (12) | 40 | 60 | 200 |
| Key test | 10 | 10 (5) | 60 | 100 | 1,000 |

One network, and all accounts under a day old together, can each use at most half of the app's day and month (`shared_part`). For a class or event on one Wi-Fi, raise it for the day: `UPDATE usage_limits SET shared_part = 1;` then set it back to 0.5.

Kill switch: `UPDATE usage_limits SET enabled = false WHERE feature = 'aiPlan';` Only the server can count a use (`count_usage`, service role). Counters hold keyed or hashed account and network ids and a number, removed after about a month. Known limit: several accounts over a day old, on more than one network, could still use up a day together; travelers then get estimates and Waypoint's own planner.

## Cost model

Assumptions: 3 visits a month per user; about 3 MB from Waypoint per uncached visit of five pages (measured); 15% sign in; caps above hold.

| Monthly users | Transfer, uncached | Accounts | AI and prices | Where it strains first |
|---|---|---|---|---|
| 100 | about 1 GB | 15 | within caps | nothing |
| 1,000 | about 9 GB | 150 | price cap (200 searches) reached | SerpApi free searches |
| 7,500 | about 68 GB | 1,125 | AI daily caps reached on busy days | Gemini free quota, Overpass/OSRM politeness |
| 18,000 | about 162 GB | 2,700 | caps reached daily | Hosting transfer, then all of the above |

With the caps, AI and price spend stays at $0 and travelers get estimates instead; growth costs show up as hosting. Plan prices aren't quoted here: check them before deciding. These are estimates, not bills.

## Deploy and roll back

- Live: deployed from GitHub `main` (first release deploy `dpl_CV55r7v6PLSKi3fHyD9iHpzTXZh4`, 2026-12-01). Pushing to `main` deploys to production.
- Preview: `vercel deploy`. Safe release: `vercel deploy --prod --skip-domain`, test it, `vercel promote <id>`. Only after `bun run check` passes.
- Code rollback: promote deployment `dpl_4L5CtvBPcYUYy448nMoqdVASyaQu` (commit `ed64641`) in Vercel. Git tag `baseline-2026-12-01`.
- Migrations 0008 and 0009: to run an app from before them, `GRANT EXECUTE ON FUNCTION take_usage(text, integer) TO authenticated;` (without it the older app falls back to its in-memory limits).
- Migration 0005: drop function `take_usage`, tables `usage_counters` and `usage_limits`, constraint `trips_data_size`. The older app ignores them, so a code rollback needs no database change.
- Migration 0007 (`contact_messages`, applied 2026-12-01; read messages in the Supabase table editor, nothing notifies you). Migration 0006 (applied 2026-12-01): re-run `strip_private_trip` from 0004.
