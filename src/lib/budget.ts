import { inclusiveDays } from "./dates";
import {
  isDrivingMode,
  type DemoDestination,
  type TransportMode,
  type TravelStyle,
  type TripType,
} from "./demo-data";

export const CATEGORIES = [
  "cruise",
  "transportation",
  "gas",
  "tolls",
  "parking",
  "accommodations",
  "food",
  "snacks",
  "water",
  "activities",
  "stops",
  "taxes",
  "misc",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  cruise: "Cruise fare & port fees",
  transportation: "Transportation",
  gas: "Gas",
  tolls: "Tolls",
  parking: "Parking",
  accommodations: "Hotels & lodging",
  food: "Meals",
  snacks: "Snacks",
  water: "Water & drinks",
  activities: "Activities",
  stops: "Road-trip stops",
  taxes: "Taxes & fees",
  misc: "Price buffer",
};

/** Categories the traveler can type a custom total for. Road-trip stops are driven by the stops they pick. */
export const OVERRIDABLE: Category[] = CATEGORIES.filter((c) => c !== "stops");

/** Taxes are applied to these categories. */
export const TAXABLE: Category[] = ["accommodations", "food", "snacks", "activities"];

/**
 * Categories that apply to a trip type: cruise costs only on cruises, road-trip
 * stops only on road trips, gas and tolls only when driving.
 */
export function categoriesFor(tripType: TripType, mode: TransportMode): Category[] {
  const driving = isDrivingMode(mode);
  return CATEGORIES.filter((c) => {
    if (c === "cruise") return tripType === "cruise";
    if (c === "stops") return tripType === "road-trip";
    if (c === "gas" || c === "tolls") return driving;
    // Flying to a cruise port: no car to park.
    if (c === "parking") return driving || tripType !== "cruise";
    return true;
  });
}

/** Sample assumption until a mapping service supplies real detour distances. */
export const DETOUR_SAMPLE_MPH = 35;

export interface BudgetInputs {
  transportMode: TransportMode;
  roundTripMiles: number;
  mpg: number;
  gasPrice: number;
  /** Round-trip fare per person (flight, train or bus) */
  farePerPerson: number;
  rentalPerDay: number;
  /** Rideshare / transit at the destination, whole group, per day */
  localTransitPerDay: number;
  foodPerPersonDay: number;
  snacksPerPersonDay: number;
  waterPerPersonDay: number;
  nightlyRate: number;
  rooms: number;
  parkingPerDay: number;
  tolls: number;
  activitiesPerPerson: number;
  /** Applied to hotels + meals + snacks + activities */
  taxRatePct: number;
  /** Cushion applied to every planned category except road-trip stops and itself */
  miscPct: number;
  /** Cruise fare per person per night (cabin, main dining). 0 when not cruising. */
  cruisePerNight: number;
  /** Port fees & taxes per person, whole cruise */
  portFeesPerPerson: number;
  /** Crew gratuities per person per night */
  gratuitiesPerNight: number;
  /**
   * Getting to the airport or station and back from where the traveler starts
   * (a dorm, home), whole group. Optional so trips saved before it stay valid.
   */
  transferRoundTrip?: number;
}

/**
 * What the traveler doesn't pay for on this trip (staying with family, eating at
 * home...), and what it costs to reach the airport or station. Only the costs they
 * actually have end up in the budget.
 */
export interface TripCoverage {
  /** Somewhere to stay for free: family, friends, their own place */
  lodging?: boolean;
  /** Meals taken care of (eating at home or with family) */
  meals?: boolean;
  /** No paid sightseeing or activities */
  activities?: boolean;
  /** A car or rides at the destination: no rideshares or rentals there */
  localTransport?: boolean;
  /** Round trip from where they start to the airport or station, whole group, USD */
  transfer?: number;
}

/** The inputs with every covered cost set to $0 and the airport/station trip added. */
export function applyCoverage(inputs: BudgetInputs, c?: TripCoverage | null): BudgetInputs {
  if (!c) return inputs;
  return {
    ...inputs,
    ...(c.lodging ? { nightlyRate: 0 } : {}),
    ...(c.meals ? { foodPerPersonDay: 0, snacksPerPersonDay: 0, waterPerPersonDay: 0 } : {}),
    ...(c.activities ? { activitiesPerPerson: 0 } : {}),
    ...(c.localTransport ? { localTransitPerDay: 0 } : {}),
    ...(c.transfer !== undefined ? { transferRoundTrip: roundMoney(clampNum(c.transfer)) } : {}),
  };
}

/** Largest group Waypoint plans for (a reunion, a team trip); matches what the assistant accepts. */
export const MAX_TRAVELERS = 20;

export interface CostPart {
  key: "fares" | "rental" | "local" | "transfer";
  label: string;
  /** How it's worked out, e.g. "$300 × 2 round trips" */
  detail: string;
  amount: number;
}

/**
 * What Transportation is made of, in plain lines ("Flights · $300 × 2 round
 * trips", "Ride to the airport · there and back"), so a total is never a mystery.
 * Amounts add up to the Transportation estimate.
 */
export function transportParts(
  inputs: BudgetInputs,
  trip: TripShape,
  /** Cities on the route: past one, the fare covers every leg, not a round trip */
  cities = 1,
): CostPart[] {
  const mode = inputs.transportMode;
  const fareLabel =
    mode === "flight"
      ? "Flights"
      : mode === "train"
        ? "Train tickets"
        : mode === "bus"
          ? "Bus tickets"
          : "";
  const fare = roundMoney(clampNum(inputs.farePerPerson));
  const parts: CostPart[] = [];
  if (fareLabel && fare > 0)
    parts.push({
      key: "fares",
      label: fareLabel,
      detail:
        cities > 1
          ? `${formatMoney(fare)} × ${trip.travelers} traveler${trip.travelers === 1 ? "" : "s"}, ${cities + 1} legs`
          : `${formatMoney(fare)} × ${trip.travelers} round trip${trip.travelers === 1 ? "" : "s"}`,
      amount: roundMoney(fare * trip.travelers),
    });
  if (mode === "rental-car" && inputs.rentalPerDay > 0)
    parts.push({
      key: "rental",
      label: "Rental car",
      detail: `${formatMoney(inputs.rentalPerDay)} × ${trip.days} day${trip.days === 1 ? "" : "s"}`,
      amount: roundMoney(clampNum(inputs.rentalPerDay) * trip.days),
    });
  if (inputs.localTransitPerDay > 0)
    parts.push({
      key: "local",
      label: "Getting around there",
      detail: `${formatMoney(inputs.localTransitPerDay)} a day × ${trip.days}`,
      amount: roundMoney(clampNum(inputs.localTransitPerDay) * trip.days),
    });
  const transfer = roundMoney(clampNum(inputs.transferRoundTrip ?? 0));
  if (transfer > 0)
    parts.push({
      key: "transfer",
      label: mode === "flight" ? "Ride to the airport" : "Ride to the station",
      detail: "There and back",
      amount: transfer,
    });
  return parts;
}

/** Covered costs, in plain words ("a place to stay", "meals"), for summaries. */
export function coveredLabels(c?: TripCoverage | null): string[] {
  if (!c) return [];
  return [
    c.lodging ? "a place to stay" : "",
    c.meals ? "meals" : "",
    c.activities ? "activities" : "",
    c.localTransport ? "getting around there" : "",
  ].filter(Boolean);
}

export type Overrides = Partial<Record<Category, number>>;

export interface TripShape {
  travelers: number;
  days: number;
  nights: number;
}

export interface BudgetTotals {
  categories: Record<Category, number>;
  estimates: Record<Category, number>;
  totalBudget: number;
  emergencyFund: number;
  spendable: number;
  planned: number;
  remaining: number;
  overBudget: boolean;
  /** Share of spendable money already planned; null when there is no spendable money. */
  percentUsed: number | null;
  perPersonPerDay: number;
}

const clampNum = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
/** Whole cents, immune to binary float noise like 1.005 * 100 = 100.49999… */
export const toCents = (n: number) => Math.round(Number((clampNum(n) * 100).toPrecision(12)));
const signedCents = (n: number) =>
  Number.isFinite(n) ? Math.round(Number((n * 100).toPrecision(12))) : 0;
export const roundMoney = (n: number) => signedCents(n) / 100;

export function tripShape(startDate: string, endDate: string, travelers: number): TripShape {
  const days = inclusiveDays(startDate, endDate) ?? 1;
  return {
    travelers: Math.max(1, Math.round(travelers) || 1),
    days,
    nights: Math.max(0, days - 1),
  };
}

/**
 * Estimate for every category from the editable inputs, with custom totals applied.
 * All sums run in whole cents; every category is rounded to the cent exactly once.
 */
export function estimateCategories(
  inputs: BudgetInputs,
  trip: TripShape,
  overrides: Overrides = {},
  stopsTotal = 0,
): { estimates: Record<Category, number>; categories: Record<Category, number> } {
  const est: Partial<Record<Category, number>> = {};
  const eff: Partial<Record<Category, number>> = {};
  const set = (cat: Category, cents: number) => {
    est[cat] = cents;
    const o = overrides[cat];
    eff[cat] = o !== undefined && OVERRIDABLE.includes(cat) ? toCents(o) : cents;
  };

  const driving = isDrivingMode(inputs.transportMode);
  const fareModes: TransportMode[] = ["flight", "train", "bus"];
  const gallons = driving && inputs.mpg > 0 ? clampNum(inputs.roundTripMiles) / inputs.mpg : 0;

  const fares = fareModes.includes(inputs.transportMode)
    ? toCents(inputs.farePerPerson) * trip.travelers
    : 0;
  const rental =
    inputs.transportMode === "rental-car" ? toCents(inputs.rentalPerDay) * trip.days : 0;
  set(
    "transportation",
    fares +
      rental +
      toCents(inputs.localTransitPerDay) * trip.days +
      toCents(inputs.transferRoundTrip ?? 0),
  );
  set("gas", toCents(gallons * clampNum(inputs.gasPrice)));
  set("tolls", driving ? toCents(inputs.tolls) : 0);
  set("parking", toCents(inputs.parkingPerDay) * trip.days);
  set(
    "accommodations",
    toCents(inputs.nightlyRate) * Math.max(0, Math.round(inputs.rooms)) * trip.nights,
  );
  set("food", toCents(inputs.foodPerPersonDay) * trip.travelers * trip.days);
  set("snacks", toCents(inputs.snacksPerPersonDay) * trip.travelers * trip.days);
  set("water", toCents(inputs.waterPerPersonDay) * trip.travelers * trip.days);
  set("activities", toCents(inputs.activitiesPerPerson) * trip.travelers);
  set("stops", toCents(stopsTotal));
  set(
    "cruise",
    (toCents(inputs.cruisePerNight) + toCents(inputs.gratuitiesPerNight)) *
      trip.travelers *
      trip.nights +
      toCents(inputs.portFeesPerPerson) * trip.travelers,
  );

  const taxBase = TAXABLE.reduce((s, c) => s + (eff[c] ?? 0), 0);
  set("taxes", Math.round((clampNum(inputs.taxRatePct) / 100) * taxBase));

  const cushionBase = CATEGORIES.filter((c) => c !== "misc" && c !== "stops").reduce(
    (s, c) => s + (eff[c] ?? 0),
    0,
  );
  set("misc", Math.round((clampNum(inputs.miscPct) / 100) * cushionBase));

  const dollars = (m: Partial<Record<Category, number>>) =>
    Object.fromEntries(CATEGORIES.map((c) => [c, (m[c] ?? 0) / 100])) as Record<Category, number>;
  return { estimates: dollars(est), categories: dollars(eff) };
}

/**
 * The emergency reserve is protected: it is carved out of the total budget first
 * and never counts as money available for planned spending.
 */
export function calculateBudget(
  inputs: BudgetInputs,
  trip: TripShape,
  totalBudget: number,
  emergencyFund: number,
  overrides: Overrides = {},
  stopsTotal = 0,
): BudgetTotals {
  const { estimates, categories } = estimateCategories(inputs, trip, overrides, stopsTotal);
  const totalC = toCents(totalBudget);
  const reserveC = Math.min(toCents(emergencyFund), totalC);
  const spendableC = totalC - reserveC;
  const plannedC = CATEGORIES.reduce((s, c) => s + Math.round(categories[c] * 100), 0);
  const remainingC = spendableC - plannedC;
  return {
    categories,
    estimates,
    totalBudget: totalC / 100,
    emergencyFund: reserveC / 100,
    spendable: spendableC / 100,
    planned: plannedC / 100,
    remaining: remainingC / 100,
    overBudget: remainingC < 0,
    percentUsed: spendableC > 0 ? (plannedC / spendableC) * 100 : null,
    perPersonPerDay: Math.round(plannedC / trip.travelers / trip.days) / 100,
  };
}

/** Plain-language progress label shared by every page. */
export function percentLabel(t: Pick<BudgetTotals, "percentUsed">): string {
  return t.percentUsed === null
    ? "No spendable budget"
    : `${Math.round(t.percentUsed)}% of spendable money planned`;
}

// ---------- Defaults (example prices) ----------

const RENTAL_PER_DAY: Record<TravelStyle, number> = { budget: 55, comfort: 75, luxury: 140 };
const LOCAL_TRANSIT_PER_DAY: Record<TravelStyle, number> = { budget: 20, comfort: 35, luxury: 80 };
const SNACKS_PER_PERSON_DAY: Record<TravelStyle, number> = { budget: 6, comfort: 10, luxury: 18 };
/** Generic cruise fare when a destination has none of its own (e.g. a typed-in cruise). */
const CRUISE_PER_NIGHT: Record<TravelStyle, number> = { budget: 90, comfort: 150, luxury: 400 };
const CRUISE_PORT_FEES = 150;
const CRUISE_GRATUITIES: Record<TravelStyle, number> = { budget: 16, comfort: 18, luxury: 22 };

/** Inputs that depend on how the traveler gets there. */
export function modeDefaults(
  dest: DemoDestination,
  style: TravelStyle,
  mode: TransportMode,
  tripType: TripType = "road-trip",
): Pick<
  BudgetInputs,
  "transportMode" | "farePerPerson" | "rentalPerDay" | "localTransitPerDay" | "parkingPerDay"
> {
  const driving = isDrivingMode(mode);
  const cruise = tripType === "cruise";
  return {
    transportMode: mode,
    farePerPerson: mode === "flight" || mode === "train" || mode === "bus" ? dest.fares[mode] : 0,
    rentalPerDay: RENTAL_PER_DAY[style],
    // On a cruise the ship is the ride: only a transfer to the port, not daily rideshares.
    localTransitPerDay: driving ? 0 : cruise ? 10 : LOCAL_TRANSIT_PER_DAY[style],
    // Cruise port parking is charged per day; flying to the port needs none.
    parkingPerDay: driving ? dest.parkingPerDay : 0,
  };
}

export function defaultInputs(
  dest: DemoDestination,
  style: TravelStyle,
  tripType: TripType,
  travelers: number,
  mode: TransportMode = "car",
): BudgetInputs {
  const isStay = tripType === "staycation";
  const cruise = tripType === "cruise";
  return {
    roundTripMiles: dest.roundTripMiles,
    mpg: 28,
    gasPrice: dest.gasPrice,
    // Main dining is part of a cruise fare; destinations without cruise data get a quarter of the usual food budget.
    foodPerPersonDay:
      cruise && !dest.cruisePerNight
        ? Math.round(dest.foodPerPersonDay[style] * 0.25)
        : dest.foodPerPersonDay[style],
    snacksPerPersonDay: SNACKS_PER_PERSON_DAY[style],
    waterPerPersonDay: style === "luxury" ? 8 : style === "comfort" ? 5 : 3,
    // A cruise cabin replaces hotel nights.
    nightlyRate: cruise || (isStay && style !== "luxury") ? 0 : dest.nightly[style],
    rooms: Math.max(1, Math.ceil(travelers / 4)),
    tolls: dest.tolls,
    activitiesPerPerson: dest.activitiesPerPerson[style],
    taxRatePct: dest.taxRatePct,
    miscPct: 5,
    cruisePerNight: cruise ? (dest.cruisePerNight ?? CRUISE_PER_NIGHT)[style] : 0,
    portFeesPerPerson: cruise ? CRUISE_PORT_FEES : 0,
    gratuitiesPerNight: cruise ? CRUISE_GRATUITIES[style] : 0,
    ...modeDefaults(dest, style, mode, tripType),
  };
}

/** Default protected emergency reserve: 10% of the budget, rounded to the nearest $25. */
export function defaultEmergencyFund(totalBudget: number): number {
  return Math.round((clampNum(totalBudget) * 0.1) / 25) * 25;
}

// ---------- Road-trip stops ----------

export interface StopCostInput {
  costPerPerson: number;
  extraMinutes: number;
}

/** Entry cost for the whole group plus fuel for the detour (sample speed assumption). */
export function stopCost(stop: StopCostInput, travelers: number, inputs: BudgetInputs): number {
  const entry = clampNum(stop.costPerPerson) * Math.max(1, travelers);
  const driving = isDrivingMode(inputs.transportMode);
  const detourMiles = (clampNum(stop.extraMinutes) / 60) * DETOUR_SAMPLE_MPH;
  const fuel =
    driving && inputs.mpg > 0 ? (detourMiles / inputs.mpg) * clampNum(inputs.gasPrice) : 0;
  return roundMoney(entry + fuel);
}

// ---------- Over-budget: where to cut ----------

/** Largest realistic share of each category a traveler could trim. */
export const MAX_CUT_SHARE: Partial<Record<Category, number>> = {
  accommodations: 0.4,
  food: 0.35,
  snacks: 0.6,
  water: 0.75,
  activities: 0.5,
  transportation: 0.25,
  parking: 0.5,
  gas: 0.15,
  tolls: 1,
  stops: 1,
  cruise: 0.3,
};

export interface CutSuggestion {
  category: Category;
  current: number;
  /** Amount to lower this category's own total by */
  cut: number;
  /** Total planned savings including the taxes and cushion that shrink with it */
  saves: number;
  closesGap: boolean;
}

export interface ReductionPlan {
  gap: number;
  suggestions: CutSuggestion[];
}

export function reductionPlan(
  inputs: BudgetInputs,
  trip: TripShape,
  totalBudget: number,
  emergencyFund: number,
  overrides: Overrides = {},
  stopsTotal = 0,
): ReductionPlan {
  const base = calculateBudget(inputs, trip, totalBudget, emergencyFund, overrides, stopsTotal);
  const gap = base.remaining < 0 ? roundMoney(-base.remaining) : 0;
  if (gap === 0) return { gap: 0, suggestions: [] };

  const taxRate = overrides.taxes === undefined ? clampNum(inputs.taxRatePct) / 100 : 0;
  const cushion = overrides.misc === undefined ? clampNum(inputs.miscPct) / 100 : 0;

  const suggestions: CutSuggestion[] = [];
  for (const cat of CATEGORIES) {
    const share = MAX_CUT_SHARE[cat];
    const current = base.categories[cat];
    if (!share || current <= 0) continue;

    // Lowering a category also lowers the tax and cushion computed from it.
    const multiplier =
      (1 + (TAXABLE.includes(cat) ? taxRate : 0)) * (cat === "stops" ? 1 : 1 + cushion);
    const maxCut = roundMoney(current * share);
    const needed = Math.ceil((gap / multiplier) * 100) / 100;
    let cut = Math.min(maxCut, needed);

    const savesFor = (c: number) => {
      if (cat === "stops") return roundMoney(c);
      const after = calculateBudget(
        inputs,
        trip,
        totalBudget,
        emergencyFund,
        { ...overrides, [cat]: current - c },
        stopsTotal,
      );
      return roundMoney(base.planned - after.planned);
    };
    let saves = savesFor(cut);
    // Cent rounding inside the calculator can leave a 1–2¢ shortfall; nudge up if room allows.
    for (let i = 0; i < 3 && saves < gap && cut + 0.01 <= maxCut; i++) {
      cut = roundMoney(cut + 0.01);
      saves = savesFor(cut);
    }
    suggestions.push({
      category: cat,
      current,
      cut: roundMoney(cut),
      saves,
      closesGap: saves >= gap,
    });
  }

  suggestions.sort((a, b) => Number(b.closesGap) - Number(a.closesGap) || b.saves - a.saves);
  return { gap, suggestions: suggestions.slice(0, 4) };
}

// ---------- Savings opportunities ----------

export type SavingId =
  | "picnic"
  | "refill"
  | "snacks"
  | "lodging"
  | "parking"
  | "tolls"
  | "free-days"
  | "fuel-rewards"
  | "fares"
  | "cabin";

export interface SavingTip {
  id: SavingId;
  title: string;
  detail: string;
  category: Category;
  /** Direct drop in this category's own total */
  amount: number;
  /** Drop in the whole trip's planned total, incl. the taxes & cushion that shrink with it */
  totalSavings: number;
  /** What this idea assumes or changes about the trip, shown before applying */
  assumption: string;
  /** Applying replaces an amount the traveler typed for this category */
  replacesCustom: boolean;
}

const SAVING_COPY: Record<
  SavingId,
  { title: string; detail: (dest: DemoDestination) => string; assumption: string }
> = {
  picnic: {
    title: "Pack picnic lunches",
    detail: () => "Swap one restaurant meal a day for groceries. Meals budget drops 30%.",
    assumption:
      "Lowers your daily meal budget. Restaurant picks in your itinerary stay as they are.",
  },
  snacks: {
    title: "Stock up at a grocery store",
    detail: () => "Buy snacks in bulk before you leave instead of at gas stations, about half off.",
    assumption: "Halves your daily snack budget.",
  },
  refill: {
    title: "Bring refillable bottles",
    detail: () => "Fill up at your stay instead of buying bottled drinks, about 75% off.",
    assumption: "Cuts your daily drinks budget to a quarter.",
  },
  lodging: {
    title: "Choose a value stay",
    detail: (dest) =>
      dest.nightly.budget === 0
        ? "Skip the hotel and sleep at home, the classic staycation move."
        : `Switch to a value rate of about ${formatMoney(dest.nightly.budget)}/night for the same nights.`,
    assumption: "Changes your lodging assumption to a lower nightly rate. Dates stay the same.",
  },
  fares: {
    title: "Travel midweek",
    detail: () => "Tuesday and Wednesday departures are often cheaper, about 15% off fares.",
    assumption:
      "Assumes you can move your travel days to midweek. Your dates in Waypoint aren't changed.",
  },
  parking: {
    title: "Park once & walk",
    detail: () => "Use free or off-peak lots and explore on foot, about half off parking.",
    assumption: "Halves your daily parking budget.",
  },
  tolls: {
    title: "Take the toll-free route",
    detail: () => "Adds some drive time but skips every toll.",
    assumption: "Sets tolls to $0 and assumes a longer, toll-free route.",
  },
  "free-days": {
    title: "Mix in free attractions",
    detail: () => "Trade a paid activity for parks, free museum days and markets, about 25% off.",
    assumption:
      "Lowers your activities budget. Swap paid stops in your itinerary yourself to match.",
  },
  cabin: {
    title: "Book an inside cabin",
    detail: () =>
      "An inside cabin is often about 25% cheaper than an ocean view for the same sailing (example).",
    assumption: "Lowers your cruise fare per night by 25%. Port fees and gratuities stay the same.",
  },
  "fuel-rewards": {
    title: "Use a fuel rewards app",
    detail: () => "Save about $0.10 per gallon at partner stations.",
    assumption: "Lowers your gas price by $0.10/gal.",
  },
};

const SAVING_ORDER: SavingId[] = [
  "cabin",
  "picnic",
  "snacks",
  "refill",
  "lodging",
  "fares",
  "parking",
  "tolls",
  "free-days",
  "fuel-rewards",
];

/** Inputs and overrides after applying a saving: the input changes plus clearing that category's custom total. */
export function withSaving(
  id: SavingId,
  inputs: BudgetInputs,
  overrides: Overrides,
  dest: DemoDestination,
) {
  const cat = SAVING_CATEGORY[id];
  const nextOverrides = { ...overrides };
  delete nextOverrides[cat];
  return { inputs: { ...inputs, ...applySaving(id, inputs, dest) }, overrides: nextOverrides };
}

/**
 * Saving ideas priced by the same engine as the budget: each one is applied in
 * a copy of the trip and the before/after totals are compared.
 */
export function savingsOpportunities(
  inputs: BudgetInputs,
  trip: TripShape,
  overrides: Overrides,
  stopsTotal: number,
  dest: DemoDestination,
  applied: SavingId[] = [],
  /** Categories whose amount is controlled elsewhere (e.g. synced to the itinerary) */
  locked: Category[] = [],
): SavingTip[] {
  const before = calculateBudget(inputs, trip, 0, 0, overrides, stopsTotal);
  const tips: SavingTip[] = [];
  for (const id of SAVING_ORDER) {
    const category = SAVING_CATEGORY[id];
    if (applied.includes(id) || locked.includes(category)) continue;
    const next = withSaving(id, inputs, overrides, dest);
    const after = calculateBudget(next.inputs, trip, 0, 0, next.overrides, stopsTotal);
    const amount = roundMoney(before.categories[category] - after.categories[category]);
    const totalSavings = roundMoney(before.planned - after.planned);
    if (amount < 1 || totalSavings <= 0) continue;
    const copy = SAVING_COPY[id];
    tips.push({
      id,
      title: copy.title,
      detail: copy.detail(dest),
      category,
      amount,
      totalSavings,
      assumption: copy.assumption,
      replacesCustom: overrides[category] !== undefined,
    });
  }
  return tips.sort((a, b) => b.totalSavings - a.totalSavings);
}

/** Input changes for applying a saving. The matching category override is cleared. */
export function applySaving(
  id: SavingId,
  inputs: BudgetInputs,
  dest: DemoDestination,
): Partial<BudgetInputs> {
  switch (id) {
    case "picnic":
      return { foodPerPersonDay: roundMoney(inputs.foodPerPersonDay * 0.7) };
    case "snacks":
      return { snacksPerPersonDay: roundMoney(inputs.snacksPerPersonDay * 0.5) };
    case "refill":
      return { waterPerPersonDay: roundMoney(inputs.waterPerPersonDay * 0.25) };
    case "lodging":
      return { nightlyRate: dest.nightly.budget };
    case "fares":
      return { farePerPerson: roundMoney(inputs.farePerPerson * 0.85) };
    case "parking":
      return { parkingPerDay: roundMoney(inputs.parkingPerDay * 0.5) };
    case "tolls":
      return { tolls: 0 };
    case "free-days":
      return { activitiesPerPerson: roundMoney(inputs.activitiesPerPerson * 0.75) };
    case "cabin":
      return { cruisePerNight: roundMoney(inputs.cruisePerNight * 0.75) };
    case "fuel-rewards":
      return { gasPrice: roundMoney(Math.max(0, inputs.gasPrice - 0.1)) };
  }
}

export const SAVING_CATEGORY: Record<SavingId, Category> = {
  picnic: "food",
  snacks: "snacks",
  refill: "water",
  lodging: "accommodations",
  fares: "transportation",
  parking: "parking",
  tolls: "tolls",
  "free-days": "activities",
  "fuel-rewards": "gas",
  cabin: "cruise",
};

export const SAVING_TITLES: Record<SavingId, string> = {
  picnic: "Picnic lunches",
  snacks: "Grocery snacks",
  refill: "Refillable bottles",
  lodging: "Value stay",
  fares: "Midweek travel",
  parking: "Park once & walk",
  tolls: "Toll-free route",
  "free-days": "Free attractions",
  "fuel-rewards": "Fuel rewards",
  cabin: "Inside cabin",
};

// Made once: formatting money runs hundreds of times per page (and every frame of a tween).
const money = (cents: boolean) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
let wholeDollars: Intl.NumberFormat | null = null;
let withCents: Intl.NumberFormat | null = null;

/** Cents only when there are any: for figures shown together, so they add up as displayed. */
export function formatExact(n: number): string {
  return formatMoney(n, { cents: hasCents(n) });
}

export function hasCents(n: number): boolean {
  return Math.round(n * 100) % 100 !== 0;
}

export function formatMoney(n: number, opts: { cents?: boolean } = {}): string {
  const f = opts.cents ? (withCents ??= money(true)) : (wholeDollars ??= money(false));
  return f.format(Number.isFinite(n) ? n : 0);
}
