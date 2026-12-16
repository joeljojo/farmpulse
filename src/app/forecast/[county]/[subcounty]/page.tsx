// Forecast page for one area (FP-4.1): /forecast/{county}/{sub-county}?lat=&lon=. The 16-day table and the next 48
// hours of temperature and rain, from the same cached forecast as the advice page (3 h per grid cell).
// The popular areas' shells are prerendered; the rest render on their first visit (ADR 0010 §4).
import type { Metadata } from "next";
import { io } from "next/cache";
import { AreaFrame, loadArea, type AreaPageProps } from "@/components/area/area-frame";
import { ForecastTable } from "@/components/forecast/forecast-table";
import { Rain48Chart, TemperatureChart } from "@/components/forecast/next-hours";
import { WeatherStatus } from "@/components/weather/weather-status";
import { cellId } from "@/lib/advice/grid";
import { buildForecast, ForecastTodayMissingError, type Forecast } from "@/lib/forecast/forecast";
import { findSubcounty } from "@/lib/places/area";
import { areaHref, pageChoice } from "@/lib/places/href";
import { popularAreaParams } from "@/lib/places/popular";
import { fill, strings } from "@/lib/strings";
import { loadAreaWeather, type AreaWeather } from "@/lib/weather/area-weather";

const t = strings.forecast;

export async function generateStaticParams() {
  return popularAreaParams();
}

export async function generateMetadata({ params }: PageProps<"/forecast/[county]/[subcounty]">): Promise<Metadata> {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  if (!s) return { title: strings.app.name };
  const names = { subcounty: s.name, county: s.county };
  return { title: `${fill(t.metaTitle, names)} · ${strings.app.name}`, description: fill(t.metaDescription, names) };
}

function forecastFor(weather: AreaWeather, now: Date): Forecast | null {
  if (weather.kind !== "ok") return null;
  try {
    return buildForecast(weather.result.bundle, now);
  } catch (error) {
    if (error instanceof ForecastTodayMissingError) return null;
    throw error;
  }
}

async function AreaForecast(props: AreaPageProps) {
  const loaded = await loadArea(props, "forecast");
  if (!loaded) return null;
  const { area, search } = loaded;
  const link = { countySlug: area.county.slug, subcountySlug: area.subcounty.slug, lat: area.lat, lon: area.lon };

  // Cache ages and "today" read the clock: per request, never in the prerendered shell.
  await io();
  const weather = await loadAreaWeather(cellId(area.lat, area.lon));
  const forecast = forecastFor(weather, new Date());
  return (
    <>
      <div className="mb-4">
        <WeatherStatus
          weather={forecast ? weather : { kind: "unavailable" }}
          retryHref={areaHref("forecast", link, pageChoice(search))}
        />
      </div>
      {forecast && (
        <div className="flex flex-col gap-4" data-testid="forecast">
          <ForecastTable days={forecast.days} today={forecast.today} />
          <div className="grid gap-4 min-[821px]:grid-cols-2">
            <TemperatureChart points={forecast.temperature} today={forecast.today} />
            <Rain48Chart steps={forecast.rain} today={forecast.today} />
          </div>
        </div>
      )}
    </>
  );
}

export default function ForecastPage({ params, searchParams }: PageProps<"/forecast/[county]/[subcounty]">) {
  return (
    <AreaFrame
      tab="forecast"
      params={params}
      searchParams={searchParams}
      title={() => t.title}
      subtitle={(area) => fill(t.subtitle, { subcounty: area.subcounty.name, county: area.county.name })}
    >
      <AreaForecast params={params} searchParams={searchParams} />
    </AreaFrame>
  );
}
