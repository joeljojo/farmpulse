// Ask FarmPulse (FP-5.4): /ask/{county}/{sub-county}?lat=&lon=&crop=&stage=. A chat grounded in this area's weather
// and the advice for the chosen crop and stage (FP-5.3); 5 questions a day per device (ADR 0011 §4).
import type { Metadata } from "next";
import { AreaFrame, loadArea, type AreaPageProps } from "@/components/area/area-frame";
import { AskChat } from "@/components/ask/ask-chat";
import { findSubcounty } from "@/lib/places/area";
import { cropChoice } from "@/lib/places/href";
import { popularAreaParams } from "@/lib/places/popular";
import { fill, strings } from "@/lib/strings";

const t = strings.ask;

export async function generateStaticParams() {
  return popularAreaParams();
}

export async function generateMetadata({ params }: PageProps<"/ask/[county]/[subcounty]">): Promise<Metadata> {
  const { county, subcounty } = await params;
  const s = await findSubcounty(county, subcounty);
  if (!s) return { title: strings.app.name };
  const names = { subcounty: s.name, county: s.county };
  return { title: `${fill(t.metaTitle, names)} · ${strings.app.name}`, description: fill(t.metaDescription, names) };
}

async function AreaAsk(props: AreaPageProps) {
  const loaded = await loadArea(props, "ask");
  if (!loaded) return null;
  const { area, search } = loaded;
  const { crop, stage } = cropChoice(search);
  const cropName =
    crop === "any" ? strings.crops.lower.any : `${strings.crops.lower[crop]} (${strings.crops.stages[stage].toLowerCase()})`;
  return (
    <AskChat
      area={{ county: area.county.slug, subcounty: area.subcounty.slug, lat: area.lat, lon: area.lon, name: area.subcounty.name }}
      crop={crop}
      stage={stage}
      cropName={cropName}
    />
  );
}

export default function AskPage({ params, searchParams }: PageProps<"/ask/[county]/[subcounty]">) {
  return (
    <AreaFrame
      tab="ask"
      params={params}
      searchParams={searchParams}
      title={() => t.title}
      subtitle={(area) => fill(t.subtitle, { subcounty: area.subcounty.name })}
    >
      <AreaAsk params={params} searchParams={searchParams} />
    </AreaFrame>
  );
}
