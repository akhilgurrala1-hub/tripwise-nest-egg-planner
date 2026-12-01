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

## Usage limits (migration 0005, table `usage_limits`)

| Feature | Account/hour | Account/day | App/day | App/month |
|---|---|---|---|---|
| AI plan | 60 | 120 | 400 | 8,000 |
| AI chat | 80 | 240 | 900 | 18,000 |
| Price searches | 20 | 30 | 60 | 200 |
| Key test | 10 | 20 | 100 | 1,000 |

Kill switch: `UPDATE usage_limits SET enabled = false WHERE feature = 'aiPlan';` Counters hold a hashed account id and a count, and account rows are removed after about two days. Known limit: a few signed-in accounts could use up the app's daily allowance for everyone.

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
- Migration 0005: drop function `take_usage`, tables `usage_counters` and `usage_limits`, constraint `trips_data_size`. The older app ignores them, so a code rollback needs no database change.
- Migration 0007 (`contact_messages`, NOT applied: apply it before releasing the Contact page; read messages in the Supabase table editor, nothing notifies you). Migration 0006 (applied 2026-12-01): re-run `strip_private_trip` from 0004.
