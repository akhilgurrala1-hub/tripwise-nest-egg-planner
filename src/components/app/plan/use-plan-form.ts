/**
 * Planning a trip: the form's state, what it's likely to cost and how it starts.
 * The homepage's search and the Plan page share one draft, so nothing is typed twice;
 * editing the current trip has a draft of its own.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { setupFromDraft, type TripDraft } from "@/lib/assistant";
import {
  applyCoverage,
  calculateBudget,
  defaultEmergencyFund,
  defaultInputs,
  tripShape,
} from "@/lib/budget";
import { driveLabel, roadMiles, type GeoPoint } from "@/lib/catalog";
import { addDays, dateRangeError, inclusiveDays, isIsoDate, localTodayIso } from "@/lib/dates";
import {
  CUSTOM_DESTINATION_ID,
  destinationFor,
  INTERESTS,
  modeForTripType,
  travelPoint,
  type TripType,
} from "@/lib/demo-data";
import { markJustPlanned } from "@/lib/just-planned";
import { useHomePlace } from "@/lib/live/use-home";
import { geocodeQuery, useDebouncedValue, useHydrated } from "@/lib/live/use-live";
import { useLocale } from "@/lib/live/use-locale";
import { formatDistance } from "@/lib/locale";
import { citySchedule, routeLabel } from "@/lib/multi-city";
import { setPlanning, usePlanning } from "@/lib/planning-state";
import { destinationForNewStart } from "@/lib/recommend";
import {
  currentTrip,
  destinationForTripType,
  sampleSetup,
  suggestedBudget,
  tripActions,
  useTrip,
  type TripSetup,
  type TripState,
} from "@/lib/trip-store";

export type PlanMode = "new" | "edit";

interface Draft {
  /** The trip being edited, so a draft for another trip is never shown */
  tripId: string | null;
  form: TripSetup;
  /** The traveler typed the budget; otherwise it follows the trip's costs */
  budgetOwn: boolean;
  /** The traveler typed the emergency fund */
  reserveTouched: boolean;
  destPicked: boolean;
}

const drafts: Record<PlanMode, Draft | null> = { new: null, edit: null };
const listeners = new Set<() => void>();
function setDraft(mode: PlanMode, draft: Draft | null) {
  drafts[mode] = draft;
  for (const l of listeners) l();
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** A new trip starts from where and how the traveler travels, with the place left to choose. */
export function startingDraft(trip: TripState): Draft {
  const s = trip.setup;
  const fresh = sampleSetup();
  return {
    tripId: null,
    form: {
      ...fresh,
      origin: s.origin,
      originPoint: s.originPoint ?? null,
      style: s.style,
      travelers: s.travelers,
      interests: s.interests,
      ...(s.passport ? { passport: s.passport } : {}),
      destinationId: CUSTOM_DESTINATION_ID,
      customDestination: "",
      destinationPoint: null,
      cities: [],
    },
    budgetOwn: false,
    reserveTouched: false,
    destPicked: false,
  };
}

/** Editing starts from the trip exactly as it stands, its current emergency fund included. */
export function editingDraft(trip: TripState): Draft {
  return {
    tripId: trip.id,
    form: { ...trip.setup, emergencyFund: trip.emergencyFund },
    budgetOwn: !trip.setup.budgetAuto,
    reserveTouched: true,
    destPicked: true,
  };
}

export function usePlanForm(mode: PlanMode) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const hydrated = useHydrated();
  const { trip } = useTrip();
  const home = useHomePlace();
  const { units } = useLocale();
  const stored = useSyncExternalStore(
    subscribe,
    () => drafts[mode],
    () => null,
  );
  const initial = useMemo(
    () => (mode === "edit" ? editingDraft(trip) : startingDraft(trip)),
    [mode, trip],
  );
  const draft = stored && stored.tripId === initial.tripId ? stored : initial;
  const { form, budgetOwn } = draft;
  const touched = draft !== initial;

  const change = (patch: Partial<Omit<Draft, "form">>, formPatch: Partial<TripSetup> = {}) => {
    const now = drafts[mode];
    const base = now && now.tripId === initial.tripId ? now : initial;
    setDraft(mode, { ...base, ...patch, form: { ...base.form, ...formPatch } });
  };

  const update = (patch: Partial<TripSetup>) => change({}, patch);
  const setBudgetOwn = (own: boolean) => change({ budgetOwn: own });

  // Where the trip starts, as a point: picked/located, else the typed city looked up.
  // Looked up once typing pauses, so the destination doesn't jump around mid-word.
  const typedOrigin = useDebouncedValue(form.origin);
  const originGeo = useQuery({
    ...geocodeQuery(typedOrigin),
    enabled: hydrated && !form.originPoint && typedOrigin.trim().length >= 2,
  });
  const originPoint: GeoPoint | null =
    form.originPoint ??
    (originGeo.data?.[0] ? { lat: originGeo.data[0].lat, lon: originGeo.data[0].lon } : null);
  const located: TripSetup = { ...form, originPoint };
  const typedMatch = form.originPoint
    ? null
    : originGeo.data
      ? (originGeo.data[0]?.label ?? "none")
      : null;

  // A new start point moves the destination to one that suits it, until the traveler picks one.
  const originKey = originPoint
    ? `${originPoint.lat.toFixed(2)},${originPoint.lon.toFixed(2)}`
    : "";
  const lastOrigin = useRef(originKey);
  useEffect(() => {
    if (originKey === lastOrigin.current) return;
    lastOrigin.current = originKey;
    if (!originPoint || !touched || draft.destPicked) return;
    const next = destinationForNewStart({
      destinationId: form.destinationId,
      tripType: form.tripType,
      interests: form.interests,
      from: originPoint,
    });
    if (next) update({ destinationId: next });
    // Only the start point should trigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originKey]);

  const shape = tripShape(form.startDate, form.endDate, form.travelers);
  const today = localTodayIso();
  // A trip under way keeps its own start date; a new one can't start in the past.
  const started = mode === "edit" && form.startDate === trip.setup.startDate;
  const dateError =
    dateRangeError(form.startDate, form.endDate) ||
    (hydrated && !started && form.startDate < today ? "That start date has already passed" : "");

  /** Moving the start date keeps the trip's length, so the end date never ends up before it. */
  const setStartDate = (startDate: string) => {
    const length = inclusiveDays(form.startDate, form.endDate);
    if (!isIsoDate(startDate) || length === null) return update({ startDate });
    update({ startDate, endDate: addDays(startDate, length - 1) });
  };
  const suggested = suggestedBudget(located, draft.reserveTouched ? form.emergencyFund : undefined);
  // The budget the trip starts with: the traveler's own, or the one that covers its costs.
  const totalBudget = budgetOwn ? form.totalBudget : suggested;
  const emergencyFund =
    budgetOwn || draft.reserveTouched ? form.emergencyFund : defaultEmergencyFund(totalBudget);
  const effective: TripSetup = { ...located, totalBudget, emergencyFund, budgetAuto: !budgetOwn };
  const reserveError =
    emergencyFund > totalBudget ? "The emergency fund can't be more than your total budget" : "";
  const destError =
    form.destinationId === CUSTOM_DESTINATION_ID && !form.customDestination.trim()
      ? "Type a destination"
      : "";

  const dest = destinationFor(located);
  const estimateInputs = useMemo(
    () =>
      applyCoverage(
        defaultInputs(dest, form.style, form.tripType, form.travelers, form.transportMode),
        form.coverage,
      ),
    [dest, form.style, form.tripType, form.travelers, form.transportMode, form.coverage],
  );
  const estimate = useMemo(
    () => calculateBudget(estimateInputs, shape, totalBudget, Math.min(emergencyFund, totalBudget)),
    [estimateInputs, totalBudget, emergencyFund, shape],
  );

  const setBudget = (next: number) =>
    change(
      { budgetOwn: true },
      draft.reserveTouched
        ? { totalBudget: next }
        : { totalBudget: next, emergencyFund: defaultEmergencyFund(next) },
    );
  const setReserve = (emergencyFund: number) => change({ reserveTouched: true }, { emergencyFund });
  const pickDestination = (patch: Partial<TripSetup>) => change({ destPicked: true }, patch);

  const setTripType = (tripType: TripType) => {
    const open = form.destinationId === CUSTOM_DESTINATION_ID && !form.customDestination.trim();
    // Nothing chosen yet: a staycation is at home; leaving one opens the choice again.
    const destinationId =
      open && tripType === "staycation"
        ? "hometown"
        : form.tripType === "staycation" && tripType !== "staycation" && !draft.destPicked
          ? CUSTOM_DESTINATION_ID
          : destinationForTripType(effective, tripType).destinationId;
    update({
      tripType,
      destinationId,
      transportMode: modeForTripType(tripType, form.transportMode),
    });
  };

  const toggleInterest = (id: (typeof INTERESTS)[number]["id"]) =>
    update({
      interests: form.interests.includes(id)
        ? form.interests.filter((i) => i !== id)
        : [...form.interests, id],
    });

  /** Where a typed place is, for distances and fares (best effort, never blocks). */
  const locate = async (name: string): Promise<GeoPoint | null> => {
    try {
      const found = await Promise.race([
        queryClient.fetchQuery(geocodeQuery(name)),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("slow")), 2500)),
      ]);
      return found[0] ? { lat: found[0].lat, lon: found[0].lon } : null;
    } catch {
      return null;
    }
  };

  /** Look up a typed destination and every other city, so costs use real distances. */
  const locateAll = async (setup: TripSetup): Promise<TripSetup> => {
    const [destinationPoint, cities] = await Promise.all([
      setup.destinationId === CUSTOM_DESTINATION_ID && !setup.destinationPoint
        ? locate(setup.customDestination)
        : Promise.resolve(setup.destinationPoint ?? null),
      Promise.all(
        (setup.cities ?? []).map(async (c) => ({
          ...c,
          point: c.point ?? (c.name.trim() ? await locate(c.name) : null),
        })),
      ),
    ]);
    return { ...setup, destinationPoint, cities: cities.filter((c) => c.name.trim()) };
  };

  const planning = usePlanning();
  const start = async (setup: TripSetup) => {
    if (planning) return;
    setPlanning(true);
    try {
      // The budget is fitted after the places are found, so real distances never push it negative.
      const located = await locateAll(setup);
      const replaced = mode === "new" && !trip.isSample;
      const note =
        mode === "edit" ? tripActions.updateTrip(located) : tripActions.startTrip(located);
      setDraft(mode, null);
      if (mode === "new") markJustPlanned(currentTrip().id);
      if (note)
        toast.message("This trip is over your budget", { description: note, duration: 12000 });
      else if (mode === "edit") toast.success("Trip updated");
      if (replaced)
        toast("Your previous trip is kept until you start another.", {
          duration: 12000,
          action: {
            label: "Bring it back",
            onClick: () => {
              if (tripActions.restorePrevious()) toast.success("Your previous trip is back");
            },
          },
        });
      void navigate({ to: "/dashboard" });
    } finally {
      setPlanning(false);
    }
  };

  const submit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    // Point at the field that needs fixing, not just a message.
    const problem: [string, string] | null = dateError
      ? [dateError, "Start date"]
      : destError
        ? [destError, "Destination"]
        : reserveError
          ? [reserveError, "Emergency fund"]
          : totalBudget <= 0
            ? ["Add a total budget to continue", "Total budget"]
            : null;
    if (problem) {
      toast.error(problem[0]);
      const field = document.querySelector<HTMLElement>(`[aria-label="${problem[1]}"]`);
      field?.scrollIntoView({ behavior: "smooth", block: "center" });
      field?.focus({ preventScroll: true });
      return;
    }
    void start(effective);
  };

  const fromDraft = (d: TripDraft) => setupFromDraft(d, effective, today);

  const destLabel =
    form.destinationId === CUSTOM_DESTINATION_ID
      ? form.customDestination.trim() || "Anywhere"
      : dest.name;
  // A multi-city trip is shown as its route ("Rome → Florence → Venice").
  const planLegs = citySchedule(shape.nights, { name: destLabel, point: null }, form.cities);
  const routeText = planLegs.length > 1 ? routeLabel(planLegs) : destLabel;
  const to = travelPoint(dest, form.destinationPoint);
  const miles = originPoint && to ? roadMiles(originPoint, to) : null;
  const distance =
    miles === null || miles < 10
      ? null
      : form.tripType === "flight"
        ? formatDistance(miles / 1.25, units)
        : form.tripType === "cruise"
          ? `${driveLabel(miles)} to the port`
          : form.tripType === "rail"
            ? `about ${formatDistance(miles, units)} by ${form.transportMode === "bus" ? "bus" : "rail"}`
            : driveLabel(miles);
  const approximate =
    !touched && home.place?.source === "approximate" && form.origin === home.place.label;

  /** Put a trip the assistant worked out into the form. */
  const fill = (d: TripDraft) => {
    const next = fromDraft(d);
    setDraft(mode, {
      tripId: initial.tripId,
      form: next,
      budgetOwn: !next.budgetAuto,
      reserveTouched: false,
      destPicked: true,
    });
  };
  const build = (d: TripDraft) => void start(fromDraft(d));

  return {
    form,
    trip,
    draft,
    update,
    setStartDate,
    setBudget,
    setBudgetOwn,
    setReserve,
    setTripType,
    pickDestination,
    toggleInterest,
    discard: () => setDraft(mode, null),
    fill,
    build,
    submit,
    planning,
    hydrated,
    today,
    budgetOwn,
    totalBudget,
    emergencyFund,
    suggested,
    effective,
    estimate,
    estimateInputs,
    dest,
    destLabel,
    hasDestination: !destError,
    routeText,
    distance,
    shape,
    originPoint,
    typedMatch,
    approximate,
    dateError,
    destError,
    reserveError,
  };
}

export type PlanForm = ReturnType<typeof usePlanForm>;
