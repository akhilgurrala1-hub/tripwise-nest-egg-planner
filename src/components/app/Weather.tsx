import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  CloudOff,
  RefreshCw,
  Sun,
  Umbrella,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatCalendarDate } from "@/lib/dates";
import { useTripWeather } from "@/lib/live/use-live";
import { isWetDay, summarize, type DayWeather, type WeatherKind } from "@/lib/live/weather";
import { tempValue } from "@/lib/locale";
import { useLocale } from "@/lib/live/use-locale";
import { Skeleton } from "@/components/app/Photo";
import { cn } from "@/lib/utils";

export const WEATHER_ICON: Record<WeatherKind, LucideIcon> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};

/** Local clock time from an Open-Meteo "YYYY-MM-DDTHH:MM" string, without time-zone conversion. */
function clock(t: string | null): string {
  if (!t) return "";
  const [h = 0, m = 0] = t.slice(11, 16).split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${suffix}`;
}

/** Compact weather for one itinerary day. */
export function WeatherChip({ day, className }: { day: DayWeather; className?: string }) {
  const Icon = WEATHER_ICON[day.kind];
  const { units } = useLocale();
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-2 rounded-md border border-border bg-card px-2 text-xs font-medium",
        className,
      )}
      title={
        day.source === "forecast" ? "Live forecast" : "Typical: what this date was like last year"
      }
    >
      <Icon className="size-3.5" strokeWidth={1.8} />
      <span className="tabular">
        {tempValue(day.highF, units)}° / {tempValue(day.lowF, units)}°
      </span>
      {day.precipChance !== null && day.precipChance >= 20 && (
        <span className="tabular inline-flex items-center gap-1 text-muted-foreground">
          <Umbrella className="size-3" />
          {day.precipChance}%
        </span>
      )}
      <span className="font-normal text-muted-foreground">
        {day.source === "forecast" ? "forecast" : "typical"}
      </span>
    </span>
  );
}

/** Trip-long weather card for the dashboard. */
export function WeatherCard({ className }: { className?: string }) {
  const w = useTripWeather();
  const { units } = useLocale();
  const days = w.weather?.days ?? [];
  const wet = days.filter(isWetDay);
  const anyForecast = days.some((d) => d.source === "forecast");

  return (
    <section className={cn("surface-card p-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="title-display text-title-1">Weather</h2>
          <p className="text-sm text-muted-foreground">
            {w.status === "ready" && days.length > 0
              ? `${w.placeLabel} · ${summarize(days, units)}`
              : w.placeLabel || "Your destination"}
          </p>
        </div>
      </div>

      {w.status === "loading" && (
        // The forecast's own shape while it loads, so nothing jumps when it arrives.
        <div
          className="mt-4 flex gap-2 overflow-hidden"
          role="status"
          aria-label="Checking the forecast"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-32 w-24 shrink-0 rounded-2xl" />
          ))}
        </div>
      )}
      {w.status === "no-place" && (
        <p className="mt-4 text-sm text-muted-foreground">
          Add your starting city on the Plan page to see the weather for your staycation.
        </p>
      )}
      {w.status === "not-found" && (
        <p className="mt-4 text-sm text-muted-foreground">
          We couldn't find “{w.placeText}” on the map. Try a city and state, like “Chattanooga, TN”.
        </p>
      )}
      {w.status === "error" && (
        <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-fill p-4 text-sm text-muted-foreground">
          <p className="flex items-center gap-2">
            <CloudOff className="size-4 shrink-0" aria-hidden /> The weather service didn't respond.
          </p>
          <Button size="sm" variant="outline" onClick={() => void w.refetch()}>
            <RefreshCw /> Try again
          </Button>
        </div>
      )}
      {w.status === "ready" && days.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          {w.datesPassed
            ? "This trip's dates have passed, so there's no forecast to show."
            : "No weather data for these dates yet. Check back closer to your trip."}
        </p>
      )}

      {w.status === "ready" && days.length > 0 && (
        <>
          <ol
            tabIndex={0}
            aria-label="Daily forecast"
            className="-mx-1 mt-4 flex snap-x gap-2 overflow-x-auto px-1 pb-1"
          >
            {days.map((d) => {
              const Icon = WEATHER_ICON[d.kind];
              return (
                <li
                  key={d.date}
                  className={cn(
                    "w-24 shrink-0 snap-start rounded-2xl border p-4 text-center",
                    isWetDay(d)
                      ? "border-shield/30 bg-shield-soft"
                      : "border-border bg-background/60",
                  )}
                >
                  <p className="text-micro font-semibold text-muted-foreground">
                    {formatCalendarDate(d.date, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                  <Icon
                    className="mx-auto my-2 size-5 text-foreground/80"
                    strokeWidth={1.6}
                    aria-hidden
                  />
                  <p className="text-micro leading-tight">{d.label}</p>
                  <p className="tabular mt-1 text-sm font-medium">
                    {tempValue(d.highF, units)}°{" "}
                    <span className="font-normal text-muted-foreground">
                      {tempValue(d.lowF, units)}°
                    </span>
                  </p>
                  {d.precipChance !== null && (
                    <p className="tabular text-micro text-muted-foreground">
                      <Umbrella className="inline size-3" /> {d.precipChance}%
                    </p>
                  )}
                  {d.sunset && (
                    <p className="text-micro text-muted-foreground">Sunset {clock(d.sunset)}</p>
                  )}
                </li>
              );
            })}
          </ol>
          {wet.length > 0 && (
            <p className="mt-4 text-xs text-foreground">
              <Umbrella className="mr-1 inline size-3.5 -translate-y-px text-muted-foreground" />
              Wet weather is likely on{" "}
              {wet.map((d) => formatCalendarDate(d.date, { weekday: "long" })).join(", ")}. Keep an
              indoor plan for those days.
            </p>
          )}
          <p className="mt-2 text-micro text-muted-foreground">
            {anyForecast ? "Live forecast from Open-Meteo, updated hourly." : ""}
            {days.some((d) => d.source === "typical")
              ? `${anyForecast ? " " : ""}Days beyond the 16-day forecast show what those dates were like last year.`
              : ""}
          </p>
        </>
      )}
    </section>
  );
}
