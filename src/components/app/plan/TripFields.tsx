import { Minus, Plus } from "lucide-react";

import { FieldError, NumberField } from "@/components/app/bits";
import { DestinationPicker } from "@/components/app/plan/DestinationPicker";
import type { PlanForm } from "@/components/app/plan/use-plan-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney, MAX_TRAVELERS } from "@/lib/budget";
import { cn } from "@/lib/utils";

/** Where, when, who and how much: the fields every trip starts with. */
export function TripFields({ plan, bar = false }: { plan: PlanForm; bar?: boolean }) {
  const { form, shape } = plan;
  return (
    <div
      className={cn(
        "grid gap-4 sm:grid-cols-2",
        bar && "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_auto_minmax(0,0.9fr)]",
      )}
    >
      <div className={cn("min-w-0 sm:col-span-2", bar && "lg:col-span-1")}>
        <DestinationPicker
          tripType={form.tripType}
          destinationId={form.destinationId}
          customDestination={form.customDestination}
          error={plan.draft.destPicked ? plan.destError : ""}
          onPick={(destinationId) => plan.pickDestination({ destinationId })}
          onCustom={(customDestination, place) =>
            plan.pickDestination({
              customDestination,
              destinationPoint: place ? { lat: place.lat, lon: place.lon } : null,
            })
          }
        />
      </div>
      <div className={cn("grid min-w-0 grid-cols-2 gap-2 sm:col-span-2", bar && "lg:col-span-1")}>
        <div>
          <Label htmlFor="start-date" className="mb-2 block text-footnote font-medium">
            Start date
          </Label>
          <Input
            id="start-date"
            type="date"
            aria-label="Start date"
            aria-invalid={!!plan.dateError || undefined}
            aria-describedby={plan.dateError ? "date-error" : undefined}
            value={form.startDate}
            min={plan.hydrated ? plan.today : undefined}
            onChange={(e) => plan.setStartDate(e.target.value)}
            className="h-12 min-w-0 px-2"
          />
        </div>
        <div>
          <Label htmlFor="end-date" className="mb-2 block text-footnote font-medium">
            End date
          </Label>
          <Input
            id="end-date"
            type="date"
            aria-label="End date"
            aria-invalid={!!plan.dateError || undefined}
            aria-describedby={plan.dateError ? "date-error" : undefined}
            value={form.endDate}
            min={form.startDate}
            onChange={(e) => plan.update({ endDate: e.target.value })}
            className="h-12 min-w-0 px-2"
          />
        </div>
      </div>
      <div>
        <p className="mb-2 text-footnote font-medium" id="travelers-label">
          Travelers
        </p>
        <div
          role="group"
          aria-labelledby="travelers-label"
          className="flex h-12 items-center justify-between rounded-lg border border-input bg-card px-1"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10"
            aria-label="Fewer travelers"
            disabled={form.travelers <= 1}
            onClick={() => plan.update({ travelers: Math.max(1, form.travelers - 1) })}
          >
            <Minus />
          </Button>
          <span
            aria-live="polite"
            aria-label={`${form.travelers} ${form.travelers === 1 ? "traveler" : "travelers"}`}
            role="status"
            className="tabular w-8 text-center text-body font-semibold"
          >
            {form.travelers}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10"
            aria-label="More travelers"
            disabled={form.travelers >= MAX_TRAVELERS}
            onClick={() => plan.update({ travelers: Math.min(MAX_TRAVELERS, form.travelers + 1) })}
          >
            <Plus />
          </Button>
        </div>
      </div>
      <div className="min-w-0">
        <Label htmlFor="total-budget" className="mb-2 block text-footnote font-medium">
          Total budget
        </Label>
        <NumberField
          id="total-budget"
          aria-label="Total budget"
          prefix="$"
          placeholder="Estimate it"
          value={plan.budgetOwn || plan.hasDestination ? plan.totalBudget : null}
          // Cleared: Waypoint goes back to working it out.
          onChange={(n) => (n > 0 ? plan.setBudget(n) : plan.setBudgetOwn(false))}
          step={50}
          className="h-12"
        />
      </div>
      <div className="sm:col-span-full">
        {plan.dateError ? (
          <FieldError id="date-error">{plan.dateError}</FieldError>
        ) : (
          <p className="text-footnote text-muted-foreground">
            {shape.days === 1
              ? "Day trip, no overnight stay. "
              : `${shape.days} days, ${shape.nights} night${shape.nights === 1 ? "" : "s"}. `}
            <BudgetNote plan={plan} />
          </p>
        )}
      </div>
    </div>
  );
}

/** What the budget is and where it came from, in one sentence. */
function BudgetNote({ plan }: { plan: PlanForm }) {
  const cost = formatMoney(plan.estimate.planned);
  const link = "font-medium text-primary underline underline-offset-2";
  if (!plan.hasDestination)
    return plan.budgetOwn ? (
      <>Your budget is a hard limit. Waypoint never raises it.</>
    ) : (
      <>Leave the budget empty and Waypoint works it out from the trip.</>
    );
  if (!plan.budgetOwn)
    return <>The budget follows this trip: about {cost} in costs, plus an emergency fund.</>;
  if (plan.estimate.planned + plan.emergencyFund > plan.totalBudget)
    return (
      <span className="text-destructive">
        This trip is likely to cost about {cost}, more than your budget allows. Your budget stays as
        you set it and Waypoint shows where to save.{" "}
        <button type="button" className={link} onClick={() => plan.setBudgetOwn(false)}>
          Use {formatMoney(plan.suggested)} instead
        </button>
      </span>
    );
  return <>Your budget is a hard limit. This trip is likely to cost about {cost}.</>;
}
