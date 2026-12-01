/**
 * Trips come from places that can be edited or damaged: share links, browser storage,
 * older saves. Every field is checked against what the app can show and calculate, so a
 * bad value becomes a safe default instead of a broken page or a wrong total.
 */
import { CATEGORIES, defaultInputs, MAX_TRAVELERS, SAVING_CATEGORY, toCents } from "../budget";
import type { BudgetInputs, Overrides, SavingId, TripCoverage } from "../budget";
import type { BookingRecord, BookingStatus } from "../booking";
import type { GeoPoint } from "../catalog";
import { addDays, inclusiveDays, isIsoDate, MAX_TRIP_DAYS } from "../dates";
import {
  CABINS,
  destinationFor,
  FLIGHT_STOPS,
  INTERESTS,
  TRANSPORT_MODES,
  TRIP_TYPES,
  modeForTripType,
  type Interest,
} from "../demo-data";
import type { Itinerary, ItineraryDay, ItineraryItem } from "../itinerary";
import { cleanCities } from "../multi-city";
import type { RouteStop } from "../routing/types";
import type { RoadTripPlan, TripSetup, TripState } from "./types";

/** Larger than any real trip; keeps sums exact in whole cents. */
export const MAX_MONEY = 10_000_000;
const MAX_ITEMS_PER_DAY = 60;
const MAX_STOPS = 60;

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  list.includes(v as T) ? (v as T) : fallback;
/** A usable amount: finite, not negative, capped. */
const amount = (v: unknown, fallback = 0, max = MAX_MONEY): number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : fallback;
const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function point(v: unknown): GeoPoint | null {
  if (!isObj(v)) return null;
  const { lat, lon } = v;
  return typeof lat === "number" &&
    typeof lon === "number" &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
    ? { lat, lon }
    : null;
}

const interests = (v: unknown): Interest[] =>
  INTERESTS.map((i) => i.id).filter((id) => Array.isArray(v) && v.includes(id));

function coverage(v: unknown): TripCoverage | null {
  if (!isObj(v)) return null;
  const out: TripCoverage = {};
  for (const k of ["lodging", "meals", "activities", "localTransport"] as const)
    if (v[k] === true) out[k] = true;
  if (typeof v["transfer"] === "number") out.transfer = amount(v["transfer"]);
  return out;
}

export function cleanSetup(raw: TripSetup): TripSetup {
  const tripType = oneOf(
    raw.tripType,
    TRIP_TYPES.map((t) => t.id),
    "road-trip",
  );
  const mode = oneOf(
    raw.transportMode,
    TRANSPORT_MODES.map((m) => m.id),
    "car",
  );
  const startDate = str(raw.startDate, 10);
  let endDate = str(raw.endDate, 10);
  if (isIsoDate(startDate) && (inclusiveDays(startDate, endDate) ?? 0) > MAX_TRIP_DAYS)
    endDate = addDays(startDate, MAX_TRIP_DAYS - 1);
  const totalBudget = amount(raw.totalBudget);
  return {
    ...raw,
    destinationId: str(raw.destinationId, 80) || "custom",
    customDestination: str(raw.customDestination, 120),
    origin: str(raw.origin, 120),
    tripType,
    style: oneOf(raw.style, ["budget", "comfort", "luxury"] as const, "comfort"),
    transportMode: modeForTripType(tripType, mode),
    startDate,
    endDate,
    travelers: Math.min(MAX_TRAVELERS, Math.max(1, Math.round(amount(raw.travelers, 1)) || 1)),
    interests: interests(raw.interests),
    totalBudget,
    emergencyFund: Math.min(amount(raw.emergencyFund), totalBudget),
    originPoint: point(raw.originPoint),
    destinationPoint: point(raw.destinationPoint),
    coverage: coverage(raw.coverage),
    cities: Array.isArray(raw.cities) ? cleanCities(raw.cities.filter(isObj) as never) : [],
    cabin: CABINS.some((c) => c.id === raw.cabin) ? (raw.cabin ?? null) : null,
    flightStops: FLIGHT_STOPS.some((f) => f.id === raw.flightStops)
      ? (raw.flightStops ?? null)
      : null,
    passport: /^[A-Z]{2}$/.test(String(raw.passport ?? "")) ? (raw.passport ?? null) : null,
    budgetAuto: raw.budgetAuto === true,
  };
}

/** Every input is a usable number; a damaged one goes back to the trip's own estimate. */
function cleanInputs(raw: unknown, setup: TripSetup): BudgetInputs {
  const base = defaultInputs(
    destinationFor(setup),
    setup.style,
    setup.tripType,
    setup.travelers,
    setup.transportMode,
  );
  const r = isObj(raw) ? raw : {};
  const out = { ...base } as Record<keyof BudgetInputs, unknown>;
  for (const k of Object.keys(base) as (keyof BudgetInputs)[])
    if (k !== "transportMode") out[k] = amount(r[k], base[k] as number);
  if (r["transferRoundTrip"] !== undefined) out.transferRoundTrip = amount(r["transferRoundTrip"]);
  out.transportMode = setup.transportMode;
  out.taxRatePct = Math.min(100, out.taxRatePct as number);
  out.miscPct = Math.min(100, out.miscPct as number);
  out.rooms = Math.min(MAX_TRAVELERS, Math.round(out.rooms as number));
  return out as unknown as BudgetInputs;
}

function cleanOverrides(raw: unknown): Overrides {
  const out: Overrides = {};
  if (isObj(raw))
    for (const c of CATEGORIES) {
      const v = raw[c];
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[c] = Math.min(v, MAX_MONEY);
    }
  return out;
}

function cleanSavings(raw: unknown): TripState["appliedSavings"] {
  const out: TripState["appliedSavings"] = {};
  if (!isObj(raw)) return out;
  for (const id of Object.keys(SAVING_CATEGORY) as SavingId[]) {
    const prev = raw[id];
    if (!isObj(prev)) continue;
    out[id] = Object.fromEntries(
      Object.entries(prev).filter(([, v]) => typeof v === "number" && Number.isFinite(v) && v >= 0),
    ) as Partial<BudgetInputs>;
  }
  return out;
}

const SLOTS = ["Morning", "Lunch", "Afternoon", "Dinner", "Evening"] as const;

function cleanItem(raw: unknown, id: string): ItineraryItem | null {
  if (!isObj(raw)) return null;
  const name = str(raw["name"], 160).trim();
  if (!name) return null;
  const text = (k: string, max: number) =>
    typeof raw[k] === "string" ? { [k]: (raw[k] as string).slice(0, max) } : {};
  const at = point({ lat: raw["lat"], lon: raw["lon"] });
  const kept = Object.fromEntries(
    ["lat", "lon", "rating", "ratingCount", "placeId", "mapsUrl", "source", "costSource", "custom"]
      .filter((k) => ["string", "number", "boolean"].includes(typeof raw[k]))
      .map((k) => [k, raw[k]]),
  );
  if (!at) {
    delete kept["lat"];
    delete kept["lon"];
  }
  return {
    ...kept,
    id: str(raw["id"], 80) || id,
    time: oneOf(raw["time"], SLOTS, "Morning"),
    kind: oneOf(raw["kind"], ["sight", "restaurant", "stop"] as const, "sight"),
    name,
    area: str(raw["area"], 200),
    note: str(raw["note"], 600),
    costPerPerson: amount(raw["costPerPerson"], 0, 100_000),
    ...text("hours", 200),
    ...text("priceText", 120),
  } as ItineraryItem;
}

export function cleanItinerary(raw: unknown, startDate: string): Itinerary | null {
  if (!isObj(raw) || !Array.isArray(raw["days"])) return null;
  const days: ItineraryDay[] = raw["days"]
    .slice(0, MAX_TRIP_DAYS)
    .filter(isObj)
    .map((d, i) => ({
      day: i + 1,
      date: isIsoDate(str(d["date"], 10)) ? str(d["date"], 10) : addDays(startDate, i),
      title: str(d["title"], 160) || `Day ${i + 1}`,
      items: (Array.isArray(d["items"]) ? d["items"] : [])
        .slice(0, MAX_ITEMS_PER_DAY)
        .map((it, j) => cleanItem(it, `d${i + 1}-${j + 1}`))
        .filter((it): it is ItineraryItem => !!it),
    }));
  if (!days.length) return null;
  return {
    source: oneOf(raw["source"], ["demo", "ai", "google", "open"] as const, "demo"),
    days,
    tips: (Array.isArray(raw["tips"]) ? raw["tips"] : [])
      .filter((t): t is string => typeof t === "string")
      .slice(0, 20)
      .map((t) => t.slice(0, 600)),
  };
}

function cleanStop(raw: unknown): RouteStop | null {
  if (!isObj(raw) || typeof raw["id"] !== "string" || typeof raw["name"] !== "string") return null;
  const loc = isObj(raw["location"]) ? raw["location"] : null;
  return {
    id: raw["id"].slice(0, 120),
    name: raw["name"].slice(0, 160),
    kind: oneOf(
      raw["kind"],
      ["viewpoint", "restaurant", "park", "attraction", "free-activity"] as const,
      "attraction",
    ),
    description: str(raw["description"], 600),
    position: Math.min(1, amount(raw["position"])),
    costPerPerson: amount(raw["costPerPerson"], 0, 100_000),
    extraMinutes: amount(raw["extraMinutes"], 0, 1440),
    interests: interests(raw["interests"]),
    tags: (["free", "food", "sightseeing", "family", "hidden-gem"] as const).filter(
      (t) => Array.isArray(raw["tags"]) && raw["tags"].includes(t),
    ),
    location:
      loc && typeof loc["lat"] === "number" && typeof loc["lng"] === "number"
        ? { lat: loc["lat"], lng: loc["lng"] }
        : null,
    placeId: str(raw["placeId"], 200) || null,
    isDemo: raw["isDemo"] === true,
    costSource: oneOf(
      raw["costSource"],
      ["demo", "listed", "price-level", "unknown"] as const,
      "unknown",
    ),
    rating: numOrNull(raw["rating"]),
    ratingCount: numOrNull(raw["ratingCount"]),
    address: str(raw["address"], 300) || null,
    mapsUrl: str(raw["mapsUrl"], 1000) || null,
  };
}

function cleanRoadTrip(raw: unknown, setup: TripSetup): RoadTripPlan {
  const r = isObj(raw) ? raw : {};
  return {
    origin: str(r["origin"], 160) || setup.origin,
    destination: str(r["destination"], 160) || destinationFor(setup).name,
    stopBudget: amount(r["stopBudget"], 50),
    interests: Array.isArray(r["interests"]) ? interests(r["interests"]) : setup.interests,
    maxDetourMinutes: amount(r["maxDetourMinutes"], 20, 600),
    includedStops: (Array.isArray(r["includedStops"]) ? r["includedStops"] : [])
      .slice(0, MAX_STOPS)
      .map(cleanStop)
      .filter((s): s is RouteStop => !!s),
  };
}

const STATUSES: readonly BookingStatus[] = [
  "todo",
  "in-progress",
  "booked",
  "cancelled",
  "refunded",
  "skipped",
];

function cleanBookings(raw: unknown): Record<string, BookingRecord> {
  const out: Record<string, BookingRecord> = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw).slice(0, 200)) {
    if (!isObj(v) || k === "__proto__") continue;
    const price = v["price"];
    out[k.slice(0, 80)] = {
      status: oneOf(v["status"], STATUSES, "todo"),
      confirmation: str(v["confirmation"], 80),
      price:
        typeof price === "number" && Number.isFinite(price) && price >= 0
          ? toCents(Math.min(price, MAX_MONEY)) / 100
          : null,
    };
  }
  return out;
}

/** The same trip with every field checked. A valid trip comes back equal. */
export function cleanTrip(t: TripState): TripState {
  const setup = cleanSetup(t.setup);
  return {
    ...t,
    setup,
    inputs: cleanInputs(t.inputs, setup),
    overrides: cleanOverrides(t.overrides),
    emergencyFund: Math.min(amount(t.emergencyFund), setup.totalBudget),
    appliedSavings: cleanSavings(t.appliedSavings),
    itinerary: cleanItinerary(t.itinerary, setup.startDate),
    roadTrip: cleanRoadTrip(t.roadTrip, setup),
    live: isObj(t.live) ? t.live : null,
    cloud: isObj(t.cloud) ? t.cloud : null,
    bookings: cleanBookings(t.bookings),
  };
}
