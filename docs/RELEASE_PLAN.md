# Release plan

**Goal**: the strongest working release for the BPP presentation, at no added cost, with nothing lost.

| Priority | Requirement | Accepted when |
|---|---|---|
| 1 | Nothing existing breaks | Full test suite green; journeys for every trip type pass |
| 1 | Money is right | One engine (`budget.ts`); totals match on Overview, Budget, Spending; strict budgets never raised; zero reserve allowed |
| 1 | Usage can't run away | Durable per-account and app-wide limits with kill switches |
| 1 | Private data stays private | RLS isolation checked; share links and member views leave out bookings, spending, passport, exact location |
| 2 | One coherent identity, light and dark | Design tests; screenshots at 390 and 1440 |
| 2 | Search-first home; planning apart from managing | `/`, `/plan`, trip sections |
| 2 | WCAG 2.2 AA | axe has no violations on 14 routes, light and dark, phone and desktop |
| 2 | Fast | LCP <= 2.5s, CLS <= 0.1, interactions <= 200ms (lab) |
| 3 | BPP walkthrough with an offline fallback | `docs/BPP_DEMO.md` |

Needs the owner: production promotion, migration 0006, any paid plan, any partner agreement, legal review.
