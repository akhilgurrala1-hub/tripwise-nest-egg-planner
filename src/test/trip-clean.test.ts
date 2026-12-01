import { beforeEach, describe, expect, it } from "vitest";

import { calculateBudget, defaultEmergencyFund, tripShape } from "@/lib/budget";
import { cleanSharedTrip, decodeTrip, encodeTrip, sharedTripPayload } from "@/lib/share";
import { buildTrip, sampleSetup } from "@/lib/trip/build";
import { fitBudget, suggestedBudget, totalCovering } from "@/lib/trip/budget-fit";
import { cleanTrip } from "@/lib/trip/clean";
import { migrate, repairDates } from "@/lib/trip/migrate";
import { currentTrip, tripActions, viewTrip } from "@/lib/trip-store";
import type { TripState } from "@/lib/trip/types";

const trip = () => buildTrip(sampleSetup());

describe("budgets Waypoint chooses", () => {
  it("always leave the planned amount spendable, whatever the rounding", () => {
    for (let planned = 1; planned <= 30000; planned++) {
      const total = totalCovering(planned);
      expect(total - defaultEmergencyFund(total)).toBeGreaterThanOrEqual(planned);
    }
  });

  it("respect an emergency fund of $0", () => {
    const setup = { ...sampleSetup(), emergencyFund: 0, budgetAuto: true };
    const fitted = fitBudget({ ...setup, totalBudget: suggestedBudget(setup, 0) }).setup;
    expect(fitted.emergencyFund).toBe(0);
    const v = viewTrip(buildTrip(fitted));
    expect(v.totals.emergencyFund).toBe(0);
    expect(v.totals.remaining).toBeGreaterThanOrEqual(0);
  });

  it("never raise a strict budget, and cap a fund above the budget", () => {
    const strict = { ...sampleSetup(), totalBudget: 300, emergencyFund: 900, budgetAuto: false };
    const { setup, note } = fitBudget(strict);
    expect(setup.totalBudget).toBe(300);
    expect(note).toContain("not changed");
    const t = buildTrip(setup);
    expect(viewTrip(t).totals.spendable).toBe(0);
  });
});

describe("damaged or hostile trips", () => {
  it("leave a valid trip unchanged", () => {
    const t = migrate(JSON.parse(JSON.stringify(trip())))!;
    expect(cleanTrip(t)).toEqual(t);
    expect(t.inputs).toEqual(trip().inputs);
    expect(t.itinerary?.days.length).toBe(4);
  });

  it("turn bad values into safe ones, with finite totals", () => {
    const bad = JSON.parse(JSON.stringify(trip()));
    Object.assign(bad.setup, {
      tripType: "rocket",
      style: 7,
      travelers: 1e9,
      totalBudget: "lots",
      endDate: "9999-12-31",
      interests: { x: 1 },
      cities: [null, 5, { name: {}, nights: "x" }],
      coverage: "all",
      originPoint: { lat: "a" },
    });
    Object.assign(bad.inputs, { mpg: -4, gasPrice: null, nightlyRate: "1e9", taxRatePct: 1e6 });
    bad.overrides = { food: "free", gas: -3, __proto__: { x: 1 }, water: 12 };
    bad.itinerary = { days: [{ items: [null, { name: 5 }, { name: "Museum" }] }, 4], tips: [1] };
    bad.roadTrip = { includedStops: [{ id: 1 }, "x"] };
    bad.bookings = { hotel: { status: "done", price: "x" } };
    const t = repairDates(migrate(bad)!);
    const totals = calculateBudget(
      t.inputs,
      tripShape(t.setup.startDate, t.setup.endDate, t.setup.travelers),
      t.setup.totalBudget,
      t.emergencyFund,
      t.overrides,
    );
    for (const n of Object.values(totals.categories)) expect(Number.isFinite(n)).toBe(true);
    expect(t.setup.travelers).toBe(20);
    expect(t.overrides).toEqual({ water: 12 });
    expect(t.itinerary!.days[0]!.items.map((i) => i.name)).toEqual(["Museum"]);
    expect(t.bookings["hotel"]).toEqual({ status: "todo", confirmation: "", price: null });
    expect(viewTrip(t).shape.days).toBeLessThanOrEqual(365);
  });

  it("refuse a link that unpacks to something huge, quickly", async () => {
    if (typeof CompressionStream === "undefined") return;
    const big = new TextEncoder().encode(JSON.stringify({ pad: "a".repeat(20_000_000) }));
    const stream = new Response(big).body!.pipeThrough(new CompressionStream("deflate-raw"));
    const zipped = new Uint8Array(await new Response(stream).arrayBuffer());
    let bin = "";
    for (const b of zipped) bin += String.fromCharCode(b);
    const code = "z" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(code.length).toBeLessThan(120_000);
    expect(await decodeTrip(code)).toBeNull();
  });

  it("round-trips a real link, without private fields", async () => {
    const t = { ...trip(), setup: { ...trip().setup, originPoint: { lat: 1, lon: 2 } } };
    const back = await decodeTrip(await encodeTrip(sharedTripPayload(t)));
    expect(back!.setup.originPoint).toBeUndefined();
    expect(JSON.stringify(back)).not.toContain("spending");
    expect(cleanSharedTrip({ setup: {}, inputs: {} })).toBeNull();
  });
});

describe("what the traveler added survives changes", () => {
  beforeEach(() => {
    localStorage.clear();
    tripActions.startTrip({ ...sampleSetup(), budgetAuto: true, totalBudget: 0 });
    tripActions.addItineraryItem(0, {
      time: "Evening",
      kind: "sight",
      name: "Grandma's house",
      area: "",
      note: "",
      costPerPerson: 0,
      custom: true,
    });
    tripActions.setBooking("hotel", { status: "booked", confirmation: "ABC", price: 400 });
    tripActions.addPerson("Sam");
  });
  const has = (t: TripState) => {
    expect(t.bookings["hotel"]?.confirmation).toBe("ABC");
    expect(t.spending.people.map((p) => p.name)).toContain("Sam");
    expect(JSON.stringify(t.itinerary)).toContain("Grandma's house");
  };

  it("switching trip type keeps bookings, spending and their own stops", () => {
    tripActions.setTripType("flight");
    has(currentTrip());
  });

  it("editing the trip keeps them, and the trip's id", () => {
    const { id, setup } = currentTrip();
    tripActions.updateTrip({ ...setup, travelers: 5 });
    expect(currentTrip().id).toBe(id);
    expect(currentTrip().setup.travelers).toBe(5);
    has(currentTrip());
  });

  it("an edit keeps custom amounts, edited inputs and the plan unless they no longer apply", () => {
    const setup = { ...sampleSetup(), budgetAuto: false, totalBudget: 5000, emergencyFund: 0 };
    tripActions.startTrip(setup);
    tripActions.setOverride("food", 321);
    tripActions.setInput("nightlyRate", 77);
    const before = currentTrip();
    // Only the budget changes: everything else is the same object.
    tripActions.updateTrip({ ...before.setup, totalBudget: 4000, emergencyFund: 0 });
    const t = currentTrip();
    expect(t.setup.totalBudget).toBe(4000);
    expect(t.emergencyFund).toBe(0);
    expect(t.overrides.food).toBe(321);
    expect(t.inputs.nightlyRate).toBe(77);
    expect(t.itinerary).toBe(before.itinerary);
    // Another place: its own rates and days, the typed amount still the traveler's.
    tripActions.updateTrip({
      ...t.setup,
      destinationId: "custom",
      customDestination: "Rome, Italy",
    });
    expect(currentTrip().overrides.food).toBe(321);
    expect(currentTrip().inputs.nightlyRate).not.toBe(77);
    expect(currentTrip().itinerary).not.toBe(before.itinerary);
    expect(currentTrip().setup.totalBudget).toBe(4000);
  });

  it("starting another trip can be undone", () => {
    tripActions.startTrip({ ...sampleSetup(), travelers: 7 });
    expect(currentTrip().setup.travelers).toBe(7);
    expect(tripActions.restorePrevious()).toBe(true);
    has(currentTrip());
    expect(tripActions.restorePrevious()).toBe(false);
  });
});
