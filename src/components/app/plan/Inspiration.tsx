import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { NumberField } from "@/components/app/bits";
import { Photo } from "@/components/app/Photo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/budget";
import type { GeoPoint } from "@/lib/catalog";
import {
  getDestination,
  modeForTripType,
  tripTypeInfo,
  type Interest,
  type TripType,
} from "@/lib/demo-data";
import { thumbAt } from "@/lib/live/open-data";
import { useDestinationSummary } from "@/lib/live/use-open-data";
import { recommendDestinations, type Suggestion } from "@/lib/recommend";
import { TRIP_ICONS } from "@/components/app/TripTypePicker";
import { estimatedSpend } from "@/lib/trip/budget-fit";
import type { TripSetup } from "@/lib/trip/types";

export interface Idea {
  s: Suggestion;
  tripType: TripType;
  cost: number;
}

const THEMES: { id: string; title: string; interests: Interest[] | null }[] = [
  { id: "top", title: "Best match", interests: null },
  { id: "nature", title: "Nature and parks", interests: ["nature"] },
  { id: "food", title: "Food, history and art", interests: ["food", "history", "arts"] },
  { id: "water", title: "Beaches and water", interests: ["beaches"] },
];

const CATEGORY_TYPES: TripType[] = ["road-trip", "flight", "cruise", "rail"];

const PAGE = 8;

function ideasFor(
  setup: TripSetup,
  from: GeoPoint | null,
  tripType: TripType,
  theme: Interest[] | null,
): Idea[] {
  return recommendDestinations({
    from,
    tripType,
    interests: theme ?? setup.interests,
    limit: 60,
  })
    .filter((s) => !theme || s.matches.length > 0)
    .map((s) => ({
      s,
      tripType,
      // What this trip would cost with their dates and group (the same estimate the plan uses).
      cost: estimatedSpend({
        ...setup,
        originPoint: from ?? setup.originPoint ?? null,
        destinationId: s.id,
        customDestination: "",
        destinationPoint: null,
        cities: [],
        tripType,
        transportMode: modeForTripType(tripType, setup.transportMode),
      }),
    }));
}

/**
 * For travelers without a place in mind: real places from where they start, by kind of trip,
 * by theme and by what they want to spend, each with how far it is and what it would likely
 * cost their group on their dates. Photos load as cards near the screen.
 */
export function Inspiration({
  setup,
  from,
  fromLabel,
  nights,
  onPick,
}: {
  setup: TripSetup;
  from: GeoPoint | null;
  fromLabel: string;
  nights: number;
  onPick: (destinationId: string, tripType: TripType) => void;
}) {
  const [type, setType] = useState<TripType>("road-trip");
  const [themeId, setThemeId] = useState("top");
  const [most, setMost] = useState(0);
  const [shown, setShown] = useState(PAGE);
  const theme = THEMES.find((t) => t.id === themeId)?.interests ?? null;
  const all = useMemo(() => ideasFor(setup, from, type, theme), [setup, from, type, theme]);
  const ideas = most > 0 ? all.filter((i) => i.cost <= most) : all;
  const cheapest = all.reduce((m, i) => Math.min(m, i.cost), Infinity);
  const choose = (f: () => void) => {
    setShown(PAGE);
    f();
  };
  return (
    <section
      id="ideas"
      aria-labelledby="ideas-title"
      className="page-container scroll-mt-16 py-16 sm:py-24"
    >
      <h2 id="ideas-title" className="title-display text-large-title">
        Not sure where? Start from {fromLabel}
      </h2>
      <p className="mt-2 text-muted-foreground">
        Estimates for {setup.travelers} {setup.travelers === 1 ? "traveler" : "travelers"} and{" "}
        {nights === 0 ? "a day trip" : `${nights} night${nights === 1 ? "" : "s"}`}. Change the
        dates or group above and they follow.
      </p>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-b border-separator">
        <div role="group" aria-label="Kind of trip" className="-mb-px flex flex-wrap gap-x-6">
          {CATEGORY_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={t === type}
              onClick={() => choose(() => setType(t))}
              className={cn(
                "min-h-11 border-b-2 text-footnote",
                t === type
                  ? "border-primary font-semibold"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tripTypeInfo(t).label}
            </button>
          ))}
        </div>
        <div className="mb-2 flex w-full flex-wrap items-center gap-4 sm:w-auto">
          <label className="flex items-center gap-2 text-footnote">
            <span className="text-muted-foreground">Theme</span>
            <select
              value={themeId}
              onChange={(e) => choose(() => setThemeId(e.target.value))}
              className="h-11 rounded-lg border border-input bg-card px-2"
            >
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-footnote">
            <span className="text-muted-foreground">Spend up to</span>
            <NumberField
              aria-label="Spend up to"
              prefix="$"
              placeholder="Any"
              value={most || null}
              step={100}
              className="w-32"
              onChange={(n) => choose(() => setMost(n))}
            />
          </label>
        </div>
      </div>
      <p className="sr-only" role="status">
        {ideas.length} {ideas.length === 1 ? "idea" : "ideas"}
      </p>
      {ideas.length === 0 ? (
        <p className="mt-8 text-muted-foreground">
          {most > 0 && Number.isFinite(cheapest)
            ? `Nothing here for ${formatMoney(most)} or less. The least expensive is about ${formatMoney(cheapest)}. Fewer nights or a road trip usually costs less.`
            : "No ideas for this kind of trip from here yet."}
        </p>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
          {ideas.slice(0, shown).map((idea, i) => (
            <li key={`${idea.tripType}-${idea.s.id}`} className="min-w-0">
              <IdeaSlot eager={i < 2}>
                <IdeaCard idea={idea} origin={setup.origin} first={i < 2} onPick={onPick} />
              </IdeaSlot>
            </li>
          ))}
        </ul>
      )}
      {ideas.length > shown && (
        <Button variant="outline" className="mt-8" onClick={() => setShown((n) => n + PAGE)}>
          Show {Math.min(PAGE, ideas.length - shown)} more
        </Button>
      )}
    </section>
  );
}

/** Holds a card's place until it nears the screen, so its photo lookup waits too. */
function IdeaSlot({ eager, children }: { eager: boolean; children: ReactNode }) {
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(eager);
  useEffect(() => {
    if (near || !holder.current) return;
    if (typeof IntersectionObserver === "undefined") return setNear(true);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(holder.current);
    return () => io.disconnect();
  }, [near]);
  return (
    <div ref={holder}>
      {near ? (
        children
      ) : (
        <>
          <span aria-hidden className="skeleton block aspect-[4/3] rounded-2xl" />
          <span aria-hidden className="mt-2 block h-24" />
        </>
      )}
    </div>
  );
}

function IdeaCard({
  idea,
  origin,
  first,
  onPick,
}: {
  idea: Idea;
  origin: string;
  /** One of the first cards on screen: fetched at once, not when scrolled to */
  first?: boolean;
  onPick: (destinationId: string, tripType: TripType) => void;
}) {
  const dest = getDestination(idea.s.id);
  const photo = useDestinationSummary(dest, origin).data;
  const Icon = TRIP_ICONS[idea.tripType];
  return (
    <button
      type="button"
      onClick={() => onPick(idea.s.id, idea.tripType)}
      className="group pressable block w-full rounded-2xl text-left"
    >
      <span className="relative isolate block aspect-[4/3] overflow-hidden rounded-2xl bg-muted">
        {photo?.image ? (
          <Photo
            src={thumbAt(photo.image, 500)}
            alt=""
            priority={first ?? false}
            className="absolute inset-0 -z-10"
            imgClassName="transition-[opacity,scale] duration-300 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <Icon
            aria-hidden
            className="absolute inset-0 m-auto size-8 text-muted-foreground"
            strokeWidth={1.5}
          />
        )}
      </span>
      <span className="mt-2 block text-headline font-semibold">{idea.s.name}</span>
      <span className="mt-1 block text-footnote text-muted-foreground">
        {idea.s.region}
        {idea.s.distanceLabel ? `, ${idea.s.distanceLabel}` : ""}
      </span>
      <span className="tabular mt-1 block text-footnote">
        About <span className="font-semibold">{formatMoney(idea.cost)}</span>
      </span>
    </button>
  );
}
