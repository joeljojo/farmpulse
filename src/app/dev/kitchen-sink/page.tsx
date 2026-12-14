import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Droplets, LocateFixed } from "lucide-react";
import { ChartFrame } from "@/components/charts/chart-frame";
import { RainBars, type RainDay } from "@/components/charts/rain-bars";
import { SoilGauge } from "@/components/charts/soil-gauge";
import { StatusPill, type Status } from "@/components/status-pill";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { strings } from "@/lib/strings";

const t = strings.dev.kitchenSink;

export const metadata: Metadata = {
  title: `${t.title} · ${strings.app.name}`,
  robots: { index: false, follow: false },
};

const RAIN_MM = [0, 2, 4, 16, 12, 3, 1];
const HEAVY_MM = 15;
const rain: RainDay[] = t.days.map((day, i) => ({ day, mm: RAIN_MM[i] }));

const jobs: { key: keyof typeof t.jobs; status: Status }[] = [
  { key: "plant", status: "good" },
  { key: "irrigate", status: "caution" },
  { key: "spray", status: "avoid" },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-strong">{title}</h2>
      {children}
    </section>
  );
}

function Swatch({ label, className }: { label: string; className: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`size-8 shrink-0 rounded-md border ${className}`} aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export default function KitchenSinkPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex h-14 items-center gap-3 bg-sidebar px-4 text-sidebar-foreground md:px-7">
        <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Droplets className="size-4" aria-hidden />
        </span>
        <span className="font-bold text-sidebar-accent-foreground">{strings.app.name}</span>
        <span className="flex-1" />
        <div className="text-sidebar-foreground [&_button]:text-sidebar-foreground [&_button:hover]:bg-sidebar-accent">
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-6 md:px-7">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t.title}</h1>
          <p className="text-muted-foreground">{t.intro}</p>
        </div>

        <Section title={t.colours}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Swatch label={t.colourRoles.main} className="bg-background" />
            <Swatch label={t.colourRoles.support} className="bg-sidebar" />
            <Swatch label={t.colourRoles.accent} className="bg-primary" />
          </div>
          <h3 className="text-sm font-semibold">{t.statusColours}</h3>
          <div className="flex flex-wrap gap-4">
            <Swatch label={strings.status.good} className="bg-good" />
            <Swatch label={strings.status.caution} className="bg-warn" />
            <Swatch label={strings.status.avoid} className="bg-danger" />
          </div>
          <h3 className="text-sm font-semibold">{t.dataColours}</h3>
          <div className="flex flex-wrap gap-4">
            <Swatch label={t.rain} className="bg-rain" />
            <Swatch label={t.heavyRain} className="bg-rain-heavy" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">{t.rampLabel}</span>
            <div className="flex overflow-hidden rounded-md border" aria-hidden>
              {["bg-ramp-1", "bg-ramp-2", "bg-ramp-3", "bg-ramp-4", "bg-ramp-5", "bg-ramp-6"].map((c) => (
                <span key={c} className={`h-6 w-10 ${c}`} />
              ))}
            </div>
          </div>
        </Section>

        <Section title={t.buttons}>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="lg">
              <LocateFixed aria-hidden />
              {t.button.useLocation}
            </Button>
            <Button variant="secondary">{t.button.secondary}</Button>
            <Button variant="outline">{t.button.outline}</Button>
            <Button variant="ghost">{t.button.ghost}</Button>
            <Button variant="destructive">{t.button.destructive}</Button>
            <Button variant="link">{t.button.link}</Button>
            <Button disabled>{t.button.disabled}</Button>
          </div>
        </Section>

        <Section title={t.pills}>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status="good" />
            <StatusPill status="caution" />
            <StatusPill status="avoid" />
            <Badge variant="secondary">{t.badge}</Badge>
            <Badge variant="outline">{t.badge}</Badge>
          </div>
        </Section>

        <Section title={t.cards}>
          <div className="grid gap-4 md:grid-cols-3">
            {jobs.map(({ key, status }) => (
              <Card key={key}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between gap-2">
                    {t.jobs[key].title}
                    <StatusPill status={status} />
                  </CardTitle>
                  <CardDescription>{t.jobs[key].reason}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </Section>

        <Section title={t.charts}>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardContent>
                <ChartFrame
                  title={t.rainChart.title}
                  caption={t.rainChart.caption}
                  source={t.rainChart.source}
                  columns={[
                    { key: "day", label: strings.chart.day },
                    { key: "mm", label: strings.chart.rainMm, numeric: true },
                  ]}
                  rows={rain.map((d) => ({
                    day: d.day,
                    mm: d.mm >= HEAVY_MM ? `${d.mm} (${strings.chart.heavy})` : d.mm,
                  }))}
                >
                  <RainBars data={rain} heavyMm={HEAVY_MM} />
                </ChartFrame>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <ChartFrame
                  title={t.soilChart.title}
                  caption={t.soilChart.caption}
                  source={t.soilChart.source}
                  columns={[{ key: "state", label: strings.soil.label }]}
                  rows={[{ state: strings.soil.moist }]}
                >
                  <SoilGauge state="moist" position={0.58} />
                </ChartFrame>
              </CardContent>
            </Card>
          </div>
        </Section>
      </main>
    </div>
  );
}
