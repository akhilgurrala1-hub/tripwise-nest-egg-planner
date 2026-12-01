import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

import { FieldError, InterestChips, NumberField } from "@/components/app/bits";
import { CabinPicker } from "@/components/app/plan/CabinPicker";
import { CitiesEditor } from "@/components/app/plan/CitiesEditor";
import { CoveragePicker } from "@/components/app/plan/CoveragePicker";
import { OriginField } from "@/components/app/plan/OriginField";
import { StopsPicker } from "@/components/app/plan/StopsPicker";
import { StylePicker } from "@/components/app/plan/StylePicker";
import { TripFields } from "@/components/app/plan/TripFields";
import { EmptyPreview, TripPreview } from "@/components/app/plan/TripPreview";
import { usePlanForm } from "@/components/app/plan/use-plan-form";
import { TripTypePicker } from "@/components/app/TripTypePicker";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/budget";
import { tripTypeInfo } from "@/lib/demo-data";
import { useTrip } from "@/lib/trip-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/plan")({
  validateSearch: (s: Record<string, unknown>): { edit?: true } =>
    s["edit"] === true || s["edit"] === "1" || s["edit"] === 1 ? { edit: true } : {},
  head: () => ({
    meta: [
      { title: "Plan a trip | Waypoint" },
      {
        name: "description",
        content:
          "Choose the kind of trip, route, dates, group and budget, and see the estimated cost as you go.",
      },
    ],
  }),
  component: Plan,
});

function Plan() {
  const { edit } = Route.useSearch();
  const { trip } = useTrip();
  const navigate = useNavigate();
  // The sample has nothing of the traveler's to edit: planning it is a new trip.
  const editing = !!edit && !trip.isSample;
  const plan = usePlanForm(editing ? "edit" : "new");
  const { form, shape } = plan;
  const [more, setMore] = useState(false);
  const action = editing ? "Save changes" : "Plan this trip";

  return (
    <div className="page-container pt-8 pb-16 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="title-display text-large-title">
            {editing ? "Edit trip" : "Plan a trip"}
          </h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            {editing
              ? "Your own stops, bookings, spending and amounts you typed stay with the trip."
              : trip.isSample
                ? "The estimate updates as you go. Nothing is booked."
                : "This starts a new trip. Your current one is kept so you can bring it back."}
          </p>
        </div>
        {editing && (
          <Button
            variant="ghost"
            onClick={() => {
              plan.discard();
              void navigate({ to: "/dashboard" });
            }}
          >
            Cancel
          </Button>
        )}
      </div>

      <div className="layout-main-aside mt-8 lg:gap-x-12">
        <form id="plan-form" onSubmit={plan.submit} noValidate aria-label={action}>
          <TripFields plan={plan} />

          <Section title="Kind of trip">
            <TripTypePicker
              tripType={form.tripType}
              mode={form.transportMode}
              onTripType={plan.setTripType}
              onMode={(transportMode) => plan.update({ transportMode })}
            />
            {form.transportMode === "flight" && (
              <>
                <CabinPicker value={form.cabin} onChange={(cabin) => plan.update({ cabin })} />
                <StopsPicker
                  value={form.flightStops}
                  onChange={(flightStops) => plan.update({ flightStops })}
                />
              </>
            )}
          </Section>

          <Section title={form.tripType === "cruise" ? "Cruise" : "Route"}>
            <OriginField
              id="origin"
              value={form.origin}
              approximate={plan.approximate}
              found={plan.typedMatch}
              label={form.tripType === "staycation" ? "Your home city" : "Starting from"}
              onChange={(origin, originPoint) => plan.update({ origin, originPoint })}
            />
            {form.tripType !== "cruise" && form.tripType !== "staycation" && (
              <CitiesEditor
                mainName={plan.destLabel}
                totalNights={shape.nights}
                cities={form.cities ?? []}
                onChange={(cities) => plan.update({ cities })}
              />
            )}
          </Section>

          <div className="mt-8 border-t border-separator">
            <button
              type="button"
              aria-expanded={more}
              aria-controls="more-options"
              onClick={() => setMore((o) => !o)}
              className="flex min-h-14 w-full items-center justify-between gap-4 text-left text-headline font-semibold"
            >
              More options
              <span className="flex items-center gap-2 text-footnote font-normal text-muted-foreground">
                <span className="hidden sm:inline">
                  Style, interests, what you pay for, emergency fund
                </span>
                <ChevronDown
                  aria-hidden
                  className={cn("size-5 transition-transform duration-150", more && "rotate-180")}
                />
              </span>
            </button>
            <div id="more-options" hidden={!more && !plan.reserveError}>
              <Section title="Style and interests" first>
                <StylePicker value={form.style} onChange={(style) => plan.update({ style })} />
                <p className="mt-6 mb-2 text-footnote text-muted-foreground">Interests</p>
                <InterestChips value={form.interests} onToggle={plan.toggleInterest} />
              </Section>
              <Section title="What you pay for">
                <CoveragePicker
                  value={form.coverage}
                  mode={form.transportMode}
                  onChange={(coverage) => plan.update({ coverage })}
                />
              </Section>
              <Section title="Emergency fund">
                <p className="mb-4 max-w-xl text-footnote text-muted-foreground">
                  A part of your budget the plan leaves alone. Waypoint doesn&apos;t hold any money.
                  $0 is fine.
                </p>
                <div className="sm:max-w-xs">
                  <NumberField
                    id="emergency-fund"
                    aria-label="Emergency fund"
                    invalid={!!plan.reserveError}
                    describedBy={plan.reserveError ? "reserve-error" : undefined}
                    prefix="$"
                    step={25}
                    value={plan.emergencyFund}
                    className="h-12"
                    onChange={plan.setReserve}
                  />
                  {plan.reserveError && (
                    <FieldError id="reserve-error">{plan.reserveError}</FieldError>
                  )}
                </div>
              </Section>
            </div>
          </div>
        </form>

        <aside className="hidden lg:block">
          <div className="sticky top-20">
            {plan.hasDestination ? (
              <TripPreview
                form={plan.effective}
                dest={plan.dest}
                destLabel={plan.routeText}
                shape={shape}
                totals={plan.estimate}
                inputs={plan.estimateInputs}
                distance={plan.distance}
                formId="plan-form"
                action={action}
              />
            ) : (
              <EmptyPreview
                form={form}
                travelers={shape.travelers}
                formId="plan-form"
                action={action}
              />
            )}
          </div>
        </aside>
      </div>

      {/* Phones and tablets: the estimate and the action stay in reach. */}
      <div className="sticky bottom-[calc(var(--tabbar)+1rem)] z-20 mt-8 lg:hidden">
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-2 pl-4 shadow-lift">
          <div className="min-w-0 text-footnote">
            <p className="truncate font-semibold">{plan.routeText}</p>
            <p className="tabular truncate text-caption text-muted-foreground">
              {tripTypeInfo(form.tripType).label},{" "}
              {shape.days === 1 ? "day trip" : `${shape.days} days`}
              {plan.hasDestination ? `, about ${formatMoney(plan.estimate.planned)}` : ""}
            </p>
          </div>
          <Button
            type="submit"
            form="plan-form"
            size="lg"
            loading={plan.planning}
            className="shrink-0"
          >
            {plan.planning ? "Planning" : editing ? "Save" : "Plan trip"}
          </Button>
        </div>
      </div>
      <p className="mt-8 text-footnote text-muted-foreground">
        Not sure yet?{" "}
        <Link to="/" hash="ideas" className="link-chevron">
          Browse ideas from where you are
        </Link>
      </p>
    </div>
  );
}

function Section({
  title,
  first,
  children,
}: {
  title: string;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn("mt-8", !first && "border-t border-separator pt-8")}>
      <h2 className="mb-4 text-headline font-semibold">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
