import { Link } from "@tanstack/react-router";
import { useMemo } from "react";

import { CATEGORY_COLOR_VAR } from "@/components/app/bits";
import { formatDateRange } from "@/components/app/TripHeader";
import { bookingPlan } from "@/lib/booking";
import { CATEGORY_LABELS, categoriesFor, formatExact, formatMoney } from "@/lib/budget";
import { clock, scheduleDay } from "@/lib/itinerary-schedule";
import { useTrip } from "@/lib/trip-store";

/**
 * One trip as a statement: every cost on its own line, a day of the plan and what to book
 * first. Drawn from the trip on screen (the sample until the traveler plans their own), so
 * every number here is one the app worked out and matches the Budget page.
 */
export function Statement() {
  const { trip, dest, place, shape, totals } = useTrip();
  const rows = categoriesFor(trip.setup.tripType, trip.inputs.transportMode)
    .map((c) => ({ c, v: totals.categories[c] }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  const day = trip.itinerary?.days[0];
  const stops = useMemo(() => (day ? scheduleDay(day.items).slice(0, 4) : []), [day]);
  const items = useMemo(
    () => bookingPlan(trip, dest, shape, totals, "", []).slice(0, 4),
    [trip, dest, shape, totals],
  );
  const strong = "font-semibold text-foreground";

  return (
    <section className="border-t border-separator bg-card" aria-labelledby="statement-title">
      <div className="page-container py-16 sm:py-24">
        <h2 id="statement-title" className="title-display text-large-title">
          {trip.isSample ? "What a plan looks like" : "Your trip so far"}
        </h2>
        <p className="mt-2 text-muted-foreground">
          {trip.isSample ? "Sample trip: " : ""}
          {place}, {formatDateRange(trip.setup.startDate, trip.setup.endDate)}, {shape.travelers}{" "}
          {shape.travelers === 1 ? "traveler" : "travelers"}. Costs are estimates.
        </p>
        <div className="mt-8 grid gap-12 lg:grid-cols-12 lg:gap-x-12">
          <div className="lg:col-span-6">
            <h3 className="text-headline font-semibold">Budget</h3>
            <dl className="mt-2 text-body">
              {rows.map((x) => (
                <div key={x.c} className="ledger-row">
                  <dt className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="size-2 rounded-xs"
                      style={{ background: CATEGORY_COLOR_VAR[x.c] }}
                    />
                    {CATEGORY_LABELS[x.c]}
                  </dt>
                  <dd>{formatExact(x.v)}</dd>
                </div>
              ))}
              <div className={`ledger-row border-t-foreground ${strong}`}>
                <dt>Planned</dt>
                <dd>{formatExact(totals.planned)}</dd>
              </div>
              <div className="ledger-row">
                <dt>Emergency fund, left alone</dt>
                <dd>{formatExact(totals.emergencyFund)}</dd>
              </div>
              <div className={`ledger-row ${strong}`}>
                <dt>{totals.overBudget ? "Over budget" : "Left to spend"}</dt>
                <dd className={totals.overBudget ? "text-destructive" : undefined}>
                  {formatExact(Math.abs(totals.remaining))}
                </dd>
              </div>
              <div className="ledger-row border-t-foreground">
                <dt>Total budget</dt>
                <dd>{formatExact(trip.setup.totalBudget)}</dd>
              </div>
            </dl>
            <Link to="/budget" className="link-chevron mt-4 inline-flex min-h-11 items-center">
              Open the budget
            </Link>
          </div>
          <div className="lg:col-span-3">
            <h3 className="text-headline font-semibold">{day ? "Day 1" : "Day by day"}</h3>
            <ol className="mt-2">
              {stops.map((s) => (
                <li key={s.item.id} className="border-t border-separator py-2">
                  <p className="tabular text-caption text-muted-foreground">
                    {clock(s.start)} to {clock(s.end)}
                  </p>
                  <p className="text-footnote font-medium">{s.item.name}</p>
                </li>
              ))}
            </ol>
            <Link to="/itinerary" className="link-chevron mt-4 inline-flex min-h-11 items-center">
              Open the itinerary
            </Link>
          </div>
          <div className="lg:col-span-3">
            <h3 className="text-headline font-semibold">What to book</h3>
            <ul className="mt-2">
              {items.map((i) => (
                <li key={i.key} className="border-t border-separator py-2">
                  <p className="text-footnote font-medium">{i.title}</p>
                  <p className="tabular text-caption text-muted-foreground">
                    {i.budget > 0 ? `${formatMoney(i.budget)} budgeted` : "Not in the budget"}
                  </p>
                </li>
              ))}
            </ul>
            <Link to="/book" className="link-chevron mt-4 inline-flex min-h-11 items-center">
              Open the checklist
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
