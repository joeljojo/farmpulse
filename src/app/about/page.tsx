// About (spec 2.2 and 2.6): where the data comes from and the exact rules behind each card. Every number on this page
// is read from src/lib/advice/rules.config.ts and src/lib/advice/crops.ts, so it always matches what the app does.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { StatusPill, type Status } from "@/components/status-pill";
import { crops, CROP_KEYS, STAGE_KEYS } from "@/lib/advice/crops";
import { rulesConfig as r } from "@/lib/advice/rules.config";
import { fill, strings } from "@/lib/strings";

const t = strings.about;
const rules = t.rules;
const jobs = strings.advice.jobs;

export const metadata: Metadata = { title: `${t.title} · ${strings.app.name}`, description: t.metaDescription };

const pct = (share: number) => Math.round(share * 100);

type Job = { key: "plant" | "irrigate" | "spray" | "harvest" | "fertilise"; intro?: string; when: Record<Status, string> };

const JOBS: Job[] = [
  {
    key: "plant",
    intro: fill(rules.onset, r.onset),
    when: {
      good: fill(rules.plant.good, r.plant),
      caution: fill(rules.plant.caution, { ...r.plant, drySpellDaysMinus: r.plant.drySpellDays - 1 }),
      avoid: fill(rules.plant.avoid, r.plant),
    },
  },
  {
    key: "irrigate",
    intro: fill(rules.irrigate.intro, { ...r.irrigate, usefulPct: pct(r.irrigate.usefulRainFactor) }),
    when: {
      good: rules.irrigate.good,
      caution: fill(rules.irrigate.caution, { topUpPct: pct(r.irrigate.topUpShare) }),
      avoid: fill(rules.irrigate.avoid, { topUpPct: pct(r.irrigate.topUpShare) }),
    },
  },
  {
    key: "spray",
    intro: fill(rules.spray.intro, r.spray),
    when: {
      good: fill(rules.spray.good, r.spray),
      caution: fill(rules.spray.caution, r.spray),
      avoid: fill(rules.spray.avoid, r.spray),
    },
  },
  {
    key: "harvest",
    intro: fill(rules.harvest.intro, r.harvest),
    when: {
      good: fill(rules.harvest.good, r.harvest),
      caution: fill(rules.harvest.caution, r.harvest),
      avoid: rules.harvest.avoid,
    },
  },
  {
    key: "fertilise",
    intro: fill(rules.fertilise.intro, r.fertilise),
    when: { good: rules.fertilise.good, caution: rules.fertilise.caution, avoid: fill(rules.fertilise.avoid, r.fertilise) },
  },
];

const w = r.warnings;
const WARNINGS = [
  fill(rules.warnings.heavyRain, w.heavyRain),
  fill(rules.warnings.strongWind, w.strongWind),
  fill(rules.warnings.heat, w.heat),
  fill(rules.warnings.drySpell, w.drySpell),
  fill(rules.warnings.cold, w.cold),
  fill(rules.warnings.fungal, w.fungal),
];

const SECTIONS = [
  { id: "rules", title: rules.title },
  { id: "data", title: t.data.title },
  { id: "privacy", title: t.privacy.title },
  { id: "offline", title: t.offline.title },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className="flex scroll-mt-20 flex-col gap-3" id={id}>
      <h2 id={`${id}-title`} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function AboutPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-8 md:py-10">
        <header className="flex flex-col gap-3">
          <h1 className="text-[26px] font-bold tracking-tight text-strong dark:text-foreground">{t.title}</h1>
          <p className="text-muted-foreground">{t.lead}</p>
          <nav aria-label={t.contents}>
            <ul className="flex flex-wrap gap-2 text-sm">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="inline-block rounded-lg border border-border bg-card px-2.5 py-1.5 font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <Section id="rules" title={rules.title}>
          <p>{fill(rules.intro, { dryDayMm: r.dryDayMm })}</p>
          {JOBS.map((job) => (
            <article key={job.key} className="rounded-xl border border-border bg-card p-4" data-testid={`rule-${job.key}`}>
              <h3 className="font-semibold">{jobs[job.key]}</h3>
              {job.intro && <p className="mt-1 text-sm text-muted-foreground">{job.intro}</p>}
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[7rem_1fr]">
                {(["good", "caution", "avoid"] as const).map((status) => (
                  <div key={status} className="contents">
                    <dt>
                      <StatusPill status={status} />
                    </dt>
                    <dd className="mb-1 sm:mb-0">{job.when[status]}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}

          <article className="rounded-xl border border-border bg-card p-4" data-testid="rule-warnings">
            <h3 className="font-semibold">{rules.warnings.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{fill(rules.warnings.intro, { days: w.days })}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {WARNINGS.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </article>

          <article className="rounded-xl border border-border bg-card p-4">
            <h3 className="font-semibold">{rules.crops.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{rules.crops.intro}</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{rules.crops.title}</caption>
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th scope="col" className="py-1.5 pr-3 font-medium">
                      {rules.crops.crop}
                    </th>
                    {STAGE_KEYS.map((stage) => (
                      <th key={stage} scope="col" className="py-1.5 pr-3 text-right font-medium">
                        {strings.crops.stages[stage]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CROP_KEYS.filter((key) => key !== "any").map((key) => (
                    <tr key={key} className="border-b border-border last:border-0">
                      <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                        {strings.crops.names[key]}
                      </th>
                      {STAGE_KEYS.map((stage) => (
                        <td key={stage} className="num py-1.5 pr-3 text-right">
                          {crops[key].kc[stage].toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </Section>

        <Section id="data" title={t.data.title}>
          <ul className="list-disc space-y-2 pl-5">
            <li>{t.data.weather}</li>
            <li>{t.data.places}</li>
            <li>{t.data.boundaries}</li>
            <li>{t.data.prices}</li>
            <li>{t.data.ai}</li>
          </ul>
        </Section>

        <Section id="privacy" title={t.privacy.title}>
          <ul className="list-disc space-y-2 pl-5">
            {t.privacy.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Section>

        <Section id="offline" title={t.offline.title}>
          <p>{t.offline.body}</p>
        </Section>

        <p className="rounded-xl border border-border bg-accent-soft p-4 text-sm">{t.guidance}</p>
      </main>
    </div>
  );
}
