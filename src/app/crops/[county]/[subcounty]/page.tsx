// Crops page (FP-4.4): /crops/{county}/{sub-county}?lat=&lon=&stage=. Which crops suit this week: the Irrigate rule
// per crop at the chosen stage, raised to Caution by a heavy-rain or fungal-disease warning (ADR 0010 §2), with the
// water need against the useful rain. The popular areas' shells are prerendered (ADR 0010 §5).
import type { Metadata } from "next";
import { io } from "next/cache";
import { AreaFrame, loadArea, type AreaPageProps } from "@/components/area/area-frame";
import { StageSelect } from "@/components/advice/stage-select";
import { CropsTable } from "@/components/crops/crops-table";
import { WeatherStatus } from "@/components/weather/weather-status";
import { STAGE_KEYS } from "@/lib/advice/crops";
import { cellId } from "@/lib/advice/grid";
import { buildCropWeek, CropsTodayMissingError, type CropWeek } from "@/lib/crops/crop-week";
import { findSubcounty } from "@/lib/places/area";
import { areaHref, cropChoice, pageChoice } from "@/lib/places/href";
import { popularAreaParams } from "@/lib/places/popular";
import { fill, strings } from "@/lib/strings";
import { loadAreaWeather, type AreaWeather } from "@/lib/weather/area-weather";

const t = strings.cropsPage;

export async function generateStaticParams() {
  return popularAreaParams();
}

export async function generateMetadata({ params }: PageProps<"/crops/[county]/[subcounty]">): Promise<Metadata> {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  if (!s) return { title: strings.app.name };
  const names = { subcounty: s.name, county: s.county };
  return { title: `${fill(t.metaTitle, names)} · ${strings.app.name}`, description: fill(t.metaDescription, names) };
}

function weekFor(weather: AreaWeather, input: Omit<Parameters<typeof buildCropWeek>[0], "bundle">): CropWeek | null {
  if (weather.kind !== "ok") return null;
  try {
    return buildCropWeek({ ...input, bundle: weather.result.bundle });
  } catch (error) {
    if (error instanceof CropsTodayMissingError) return null;
    throw error;
  }
}

async function AreaCrops(props: AreaPageProps) {
  const loaded = await loadArea(props, "crops");
  if (!loaded) return null;
  const { area, search } = loaded;
  const link = { countySlug: area.county.slug, subcountySlug: area.subcounty.slug, lat: area.lat, lon: area.lon };
  const choice = pageChoice(search);
  const { stage } = cropChoice(search);

  // Cache ages and "today" read the clock: per request, never in the prerendered shell.
  await io();
  const weather = await loadAreaWeather(cellId(area.lat, area.lon));
  const week = weekFor(weather, { now: new Date(), stage });
  const options = STAGE_KEYS.map((s) => ({
    value: s,
    label: strings.crops.stages[s],
    href: areaHref("crops", link, { ...choice, stage: s }),
  }));
  return (
    <>
      <div className="mb-3.5 flex flex-wrap items-center gap-2">
        <StageSelect label={strings.crops.stageLabel} value={stage} options={options} />
      </div>
      <div className="mb-4">
        <WeatherStatus weather={week ? weather : { kind: "unavailable" }} retryHref={areaHref("crops", link, choice)} />
      </div>
      {week && (
        <div data-testid="crops">
          <CropsTable week={week} />
        </div>
      )}
    </>
  );
}

export default function CropsPage({ params, searchParams }: PageProps<"/crops/[county]/[subcounty]">) {
  return (
    <AreaFrame
      tab="crops"
      params={params}
      searchParams={searchParams}
      title={() => t.title}
      subtitle={(area) => fill(t.subtitle, { subcounty: area.subcounty.name })}
    >
      <AreaCrops params={params} searchParams={searchParams} />
    </AreaFrame>
  );
}
