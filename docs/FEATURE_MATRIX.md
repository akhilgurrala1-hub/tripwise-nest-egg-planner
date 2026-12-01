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
| Real road-trip stops and map | Verified | Live search and map; failure message too. Depends on public services |
| Real-places itinerary | Verified | One and two cities; "not listed" prices shown. Meals can be generic when both restaurant servers are down |
| Weather, holidays, exchange rates | Limited | Free public services; pages work with all of them blocked |
| Multi-city, business cabin, nonstop, entry rules | Verified | Rome and Florence |
| Own stops, share link, calendar, spreadsheet | Verified | Shared copy has no bookings, spending or exact start |
| Coverage ("what you pay for"), layover advice, print | Verified | Print uses the light palette in dark mode too |
| Password reset | Limited | Link to new password verified; email delivery untested. Supabase's built-in mailer only reaches the project's team, so travelers need custom SMTP |
| Contact form | Verified | A real message was saved (then removed). Nothing notifies the owner; read them in Supabase |
| AI limited to travel | Verified | 4 off-topic chats and 2 off-topic plan edits refused with the real model; no model text reached the browser |
| No secrets in the browser | Verified | Live files, git history and anonymous database access scanned 2026-12-01 |
| Sign-up, sign-in, save, copy, soft delete, restore, profile | Verified | Throwaway accounts, deleted afterwards |
| Invite, join, private member view, remove member | Verified | No private field in the member response |
| Export data, delete account | Verified | Deleted accounts can't sign in |
| AI planner | Verified | 5 of 5 after the fix, 10 to 44s; slower when Gemini is busy |
| AI chat | Verified | Answered; an instruction to print its prompt was ignored |
| Live gas, hotel and flight prices | Verified | JFK to Rome. Google had no result for nonstop business multi-city; estimates stay |
| Payments, real bookings, partner commissions | Not built | By design; the page says so |
