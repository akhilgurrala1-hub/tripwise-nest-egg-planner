import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";

import parkwayLarge from "@/assets/photos/parkway-1600.webp";
import parkwaySmall from "@/assets/photos/parkway-800.webp";
import { Faq } from "@/components/app/landing";
import { Photo } from "@/components/app/Photo";
import { Inspiration } from "@/components/app/plan/Inspiration";
import { Statement } from "@/components/app/plan/Statement";
import { TripAssistant } from "@/components/app/plan/TripAssistant";
import { TripFields } from "@/components/app/plan/TripFields";
import { usePlanForm } from "@/components/app/plan/use-plan-form";
import { formatDateRange } from "@/components/app/TripHeader";
import { Button } from "@/components/ui/button";
import { modeForTripType, type TripType } from "@/lib/demo-data";
import { useTrip } from "@/lib/trip-store";

const TITLE = "Waypoint: know what the trip costs before you go";
const DESCRIPTION =
  "Say where and when. Waypoint estimates every cost, plans each day and lists what to book, for road trips, flights, cruises, trains and staycations.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Waypoint: know what the trip costs before you go" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "preload",
        as: "image",
        href: parkwayLarge,
        imageSrcSet: `${parkwaySmall} 800w, ${parkwayLarge} 1600w`,
        imageSizes: "(min-width: 1024px) 50vw, 100vw",
        fetchPriority: "high",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const navigate = useNavigate();
  const plan = usePlanForm("new");
  const { trip, place } = useTrip();
  const { form } = plan;
  const city = form.origin.split(",")[0]?.trim() || "home";

  const pickIdea = (destinationId: string, tripType: TripType) => {
    plan.pickDestination({
      tripType,
      destinationId,
      customDestination: "",
      destinationPoint: null,
      cities: [],
      transportMode: modeForTripType(tripType, form.transportMode),
    });
    void navigate({ to: "/plan", search: {} });
  };

  return (
    <div>
      {!trip.isSample && (
        <div className="border-b border-separator bg-secondary print:hidden">
          <p className="page-container flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-footnote">
            <span>
              <span className="font-semibold">{place}</span>{" "}
              <span className="text-muted-foreground">
                {formatDateRange(trip.setup.startDate, trip.setup.endDate)}
              </span>
            </span>
            <Link to="/dashboard" className="link-chevron inline-flex min-h-9 items-center">
              Open your trip
            </Link>
          </p>
        </div>
      )}

      <section className="page-container pt-8 sm:pt-12">
        <div className="grid items-end gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 lg:pb-16">
            <h1 className="title-display text-display">Know what the trip costs before you go</h1>
            <p className="mt-6 max-w-md text-lg text-muted-foreground">
              Say where and when. Waypoint estimates every cost, plans each day and lists what to
              book.
            </p>
          </div>
          <figure className="hidden sm:block lg:col-span-6">
            <Photo
              src={parkwayLarge}
              srcSet={`${parkwaySmall} 800w, ${parkwayLarge} 1600w`}
              sizes="(min-width: 1024px) 50vw, 100vw"
              alt="A road curves along a mountainside on the Blue Ridge Parkway"
              priority
              className="aspect-[2/1] rounded-2xl lg:aspect-[8/5]"
            />
          </figure>
        </div>

        <div className="surface-card relative mt-8 shadow-lift lg:-mt-8">
          <form onSubmit={plan.submit} noValidate aria-label="Plan a trip" className="p-4 sm:p-6">
            <TripFields plan={plan} bar />
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button type="submit" size="lg" loading={plan.planning}>
                {plan.planning ? "Planning" : "Plan this trip"}
              </Button>
              <Button asChild variant="ghost" size="lg">
                <Link to="/plan" search={{}}>
                  More choices: cities, style, what you pay for
                </Link>
              </Button>
            </div>
          </form>
          <div className="border-t border-separator p-4 sm:p-6">
            <h2 className="mb-2 text-footnote font-medium">Or describe it in your own words</h2>
            <TripAssistant
              variant="hero"
              homeCity={form.origin}
              from={plan.originPoint}
              onBuild={plan.build}
              onFill={(d) => {
                plan.fill(d);
                toast("Filled in. Check it over, then plan the trip.");
                void navigate({ to: "/plan", search: {} });
              }}
            />
          </div>
        </div>
      </section>

      <Inspiration
        setup={plan.effective}
        from={plan.originPoint}
        fromLabel={city}
        nights={plan.shape.nights}
        onPick={pickIdea}
      />

      <Statement />
      <Faq />

      <section className="border-t border-separator">
        <div className="page-container flex flex-wrap items-center justify-between gap-4 py-12">
          <p className="title-display text-title-1">Where do you want to go?</p>
          <Button asChild size="lg" variant="outline">
            <Link to="/plan" search={{}}>
              Start a plan <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
