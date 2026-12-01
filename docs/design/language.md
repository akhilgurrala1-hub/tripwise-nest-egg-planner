# Design language

Waypoint's promise is knowing what a trip costs before you go, so the product looks like a well-kept statement: clear rows, aligned figures, nothing that competes with the numbers. The wordmark and mark (a double blaze, the painted trail sign for "turn ahead") say guidance without a map pin, compass or plane.

| | Light | Dark |
|---|---|---|
| Canvas / surface | `#fafaf9` / `#ffffff` | `#101714` / `#17201c` |
| Text / quiet text | `#17231f` / `#535f59` | `#f2f5f3` family / `#a7b3ac` |
| Accent text / filled button | `#285b49` | `#8fc7ae` / `#2f6f59` |
| Field edge | `#858e89` | `#69756f` |
| Destructive | `#a3283a` | `#f08a98` |

Every text pair is at least 4.5:1 and field edges 3:1 (computed in `src/test/design-system.test.ts`).

- **Type**: Instrument Sans, self-hosted, tabular figures for money.
- **Shape**: 8px controls, 10px surfaces, 12px dialogs. Hairlines before boxes. No pills, glass or gradients.
- **Action**: one filled button per decision. Everything else is outlined or a link.
- **Color**: green means "Waypoint action or selected". Trip types and budget categories keep data hues. No coral or orange.
- **Photography**: real places, credited. The home photo is the Linn Cove Viaduct (Ashley Knedler, CC0).
- **States**: loading holds the final shape, empty says what will appear, errors say what to do, offline keeps the plan usable.
- **Words**: plain, sentence case, no em dashes. Estimates are called estimates.

Evidence used: NN/g, "Show Prices for Common Scenarios" (representative priced cases help when pricing is complicated) and NN/g, "The Custodial Era of UX" (guardrails over generic AI output).
