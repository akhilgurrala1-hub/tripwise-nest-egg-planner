# Progress

**2026-12-01, released.** Branch `transformation`, baseline tag `baseline-2026-12-01`.

Done: durable limits (0005, applied), trip validation, new identity and tokens, search-first home, `/plan` with edit, trip navigation, calmer pages, figures that add up, AI prompt hardening, docs.

Results: 565 unit tests, 40 data tests, lint 0 errors, build OK; 283 of 283 browser checks locally; 43 of 43 signed-in and tool checks on the production build; 59 of 59 journeys on the live site. Live-site lab speed, worst of five pages on a slow phone: LCP 1.5s, CLS 0.03, interaction 48ms. Lab only, no real-user data.

Found by testing signed in, and fixed: the AI planner always timed out when one Gemini model hung; one stuck restaurant server threw away a whole real-places plan; an empty form looked up "Your destination"; a late weather note pushed the itinerary down (LCP 3.5s to 1.5s).

Released: production promoted and migration 0006 applied on 2026-12-01.

Released after that: Contact page with a form, readable printing in dark mode, password reset fixes, AI limited to travel on the server, no provider details or secret names in the browser (565 unit tests).

Known: the old Lovable Google Maps browser key is in git history (public repo, not used by the app): revoke it in Lovable or Google Cloud.

Open: custom SMTP so reset emails reach travelers; leaked-password protection is off in Supabase; a few accounts can drain the daily app allowance; legal review.
