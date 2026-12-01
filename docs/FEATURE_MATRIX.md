# Feature matrix

**Verified**: exercised in a browser on the production build, 2026-12-01. **Limited**: works, with the limit named. **Unverified**: not exercised this release (unit tests may exist).

| Feature | Status | How / limit |
|---|---|---|
| Road trip, fly-away, cruise, train & bus, staycation | Verified | Planned end to end, two of them at phone size |
| Structured search, idea gallery and filters | Verified | Includes the empty state |
| Sentence search (signed out) | Verified | Browser engine; 10,000-case corpus in tests |
| Strict budget, zero reserve, over-budget note | Verified | $900 group of 5 stays $900 |
| Same totals on Overview, Budget, Spending | Verified | Six scenarios |
| Edit trip keeps id, spending, strict budget | Verified | Plus unit tests for inputs, amounts, plan |
| Start over, then bring the last trip back | Verified | |
| Reload keeps the trip | Verified | |
| Itinerary and booking checklist pages | Verified | Pages load per scenario; item editing covered by unit tests |
| Real road-trip stops and map | Limited | Failure message verified; a live search depends on public OSM services |
| Real-places itinerary, weather, holidays, exchange rates | Limited | Free public services; pages work with all of them blocked |
| Multi-city, cabins, stops, coverage, layovers | Unverified in browser | Unit tested |
| Share links, print, calendar, CSV | Unverified in browser | Unit tested |
| Accounts, saved trips, profile, invites, member view | Unverified in browser | Needs a real test account; RLS isolation checked in SQL with two made-up accounts, rolled back |
| AI planner, AI chat | Unverified | Needs a signed-in session and the Gemini key; fallbacks and limits unit tested |
| Live flight, hotel and gas prices | Unverified | Needs a signed-in session and keys |
| Payments, real bookings, partner commissions | Not built | By design; the page says so |
