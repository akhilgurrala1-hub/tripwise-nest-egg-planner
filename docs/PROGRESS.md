# Progress

**2026-12-01, stage G (preview).** Branch `transformation`, baseline tag `baseline-2026-12-01`.

Done: durable limits (0005, applied), trip validation, new identity and tokens, search-first home, `/plan` with edit, trip navigation, calmer pages, figures that add up, AI prompt hardening, docs.

Results: 553 unit tests, 40 data tests, lint 0 errors, build OK; 283 of 283 browser checks on the production build (6 scenarios plus road trip edit flow, all outside services blocked, 14 routes at 6 widths in both themes, axe on phone and desktop). Lab speed, worst of five pages: LCP 0.7s, CLS 0.04 (phone, slow 4G, 4x CPU); slowest interaction 40ms. Lab only, no real-user data.

Bugs fixed late: booking totals counted budgets as spent; header photo shifted the page (CLS 0.16 to 0.001); weather placeholder overflowed phones; place list hid the exact match so "Paris, France" offered a district first; rounded figures didn't add up.

Open: signed-in flows, AI and live prices unverified in a browser; a few accounts can drain the daily app allowance; leaked-password protection is off in Supabase; legal review.

Next (owner): review the preview, approve production, approve migration 0006.
