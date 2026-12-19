// Home page (FP-1.5, mockup "home"): choose an area by location or search, or pick a popular area.
import { ChartNoAxesCombined, CloudSunRain, Store, Sun, TrafficCone, type LucideIcon } from "lucide-react";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { LastAreaLink } from "@/components/location-picker/last-area";
import { LocationPicker } from "@/components/location-picker/location-picker";
import { popularAreas } from "@/lib/places/popular";
import { strings } from "@/lib/strings";

const t = strings.home;

const FEATURES: { key: Exclude<keyof typeof t.features, "title">; Icon: LucideIcon }[] = [
  { key: "today", Icon: Sun },
  { key: "jobs", Icon: TrafficCone },
  { key: "season", Icon: ChartNoAxesCombined },
  { key: "market", Icon: Store },
];

async function PopularAreas() {
  "use cache";
  cacheLife("max"); // only changes with the bundled boundaries, i.e. on deploy
  const areas = await popularAreas();
  return (
    <nav aria-label={t.popularLabel} className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
      <span className="text-sm text-muted-foreground">{t.popular}</span>
      {areas.map((a) => (
        <Link
          key={a.name}
          href={a.href}
          title={a.area}
          className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          {a.name}
        </Link>
      ))}
    </nav>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader plain />
      <main className="flex-1">
        <section className="mx-auto max-w-[820px] px-4 pt-8 pb-6 text-center md:px-6 md:pt-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-foreground">
            <CloudSunRain className="size-3.5" aria-hidden />
            {t.pill}
          </span>
          <h1 className="my-4 text-[32px] leading-[1.1] font-bold tracking-tight text-strong md:text-[44px] dark:text-foreground">
            {t.title}
          </h1>
          <p className="mx-auto max-w-[560px] text-base leading-relaxed text-muted-foreground">{t.lead}</p>

          <div className="mx-auto mt-7 flex max-w-[640px] flex-col gap-3 rounded-xl border border-border bg-card p-4 text-left md:p-[22px]">
            <LastAreaLink />
            <LocationPicker />
          </div>

          <PopularAreas />
        </section>

        <section aria-labelledby="features" className="mx-auto max-w-[1280px] px-4 py-5 md:px-12">
          <h2 id="features" className="sr-only">
            {t.features.title}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ key, Icon }) => (
              <li key={key} className="rounded-xl border border-border bg-card p-[18px]">
                <span className="grid size-[34px] place-items-center rounded-[9px] bg-accent-soft text-foreground">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <h3 className="mt-3 mb-1.5 font-semibold">{t.features[key].title}</h3>
                <p className="text-sm text-muted-foreground">{t.features[key].body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="flex flex-col items-center gap-2 px-4 py-6 text-center text-sm text-muted-foreground md:px-12">
        <Link href="/about" className="font-medium text-link underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
          {strings.about.link}
        </Link>
        <p>{t.footer}</p>
      </footer>
    </div>
  );
}
