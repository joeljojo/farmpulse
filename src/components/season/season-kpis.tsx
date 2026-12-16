// The three season KPIs (mockup .kpis): when the rains started, rain so far and the longest dry spell, each against
// the usual from 1991–2020, in words and colour. Between seasons: what the next season usually brings.
import { mmText } from "@/lib/advice/reason-text";
import { longDate, shortDate } from "@/lib/format/dates";
import type { OnsetStatus, RangeStatus, SeasonOutlook, SpellStatus } from "@/lib/season/outlook";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";

const t = strings.season;

const NEUTRAL = "bg-chip text-foreground";
const ONSET_TONE: Record<OnsetStatus, string> = {
  early: "bg-info-bg text-info",
  normal: "bg-good-bg text-good-ink",
  late: "bg-warn-bg text-warn",
  notYet: NEUTRAL,
  lateNotYet: "bg-warn-bg text-warn",
};
const RAIN_TONE: Record<RangeStatus, string> = {
  below: "bg-warn-bg text-warn",
  normal: "bg-good-bg text-good-ink",
  above: "bg-info-bg text-info",
};
const SPELL_TONE: Record<SpellStatus, string> = {
  shorter: "bg-good-bg text-good-ink",
  normal: "bg-good-bg text-good-ink",
  longer: "bg-warn-bg text-warn",
};

function Kpi({ label, value, note, tone, testId }: { label: string; value: string; note?: string; tone?: string; testId: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-3.5 md:p-[18px]" data-testid={testId}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="num my-1 text-[22px] font-bold tracking-[-0.02em] md:text-[26px]">{value}</p>
      {note && (
        <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11.5px] font-semibold", tone ?? NEUTRAL)}>{note}</span>
      )}
    </div>
  );
}

const days = (n: number) => (n === 1 ? t.day : fill(t.days, { n: Math.round(n) }));
const range = (r: { p25: number; p75: number }) => ({ p25: mmText(r.p25), p75: mmText(r.p75) });

export function SeasonKpis({ outlook: o }: { outlook: SeasonOutlook }) {
  const usual = o.onset.usual;
  const usualRange = usual && { from: shortDate(usual.from), to: shortDate(usual.to), mid: longDate(usual.mid) };

  if (o.phase === "between") {
    return (
      <div className="grid gap-4 min-[821px]:grid-cols-3">
        <Kpi
          testId="kpi-onset"
          label={t.kpi.onsetNext}
          value={usualRange ? usualRange.mid : t.kpi.pending}
          note={usualRange ? fill(t.onsetStatus.notYet, usualRange) : undefined}
        />
        <Kpi
          testId="kpi-rain"
          label={t.kpi.rainNext}
          value={o.rainSoFar.normal ? `${range(o.rainSoFar.normal).p25}–${range(o.rainSoFar.normal).p75} mm` : t.kpi.pending}
          note={o.rainSoFar.normal ? t.rainStatus.total : undefined}
        />
        <Kpi
          testId="kpi-spell"
          label={t.kpi.spellNext}
          value={o.drySpell.usual ? days(o.drySpell.usual.p50) : t.kpi.pending}
          note={o.drySpell.usual ? t.spellStatus.usual : undefined}
        />
      </div>
    );
  }

  const onsetValue = !o.known ? t.kpi.unknown : o.onset.date ? shortDate(o.onset.date) : t.kpi.notYet;
  const onsetNote = o.onset.status && usualRange ? fill(t.onsetStatus[o.onset.status], usualRange) : undefined;
  const rain = o.rainSoFar;
  const spell = o.drySpell;
  return (
    <div className="grid gap-4 min-[821px]:grid-cols-3">
      <Kpi
        testId="kpi-onset"
        label={t.kpi.onset}
        value={onsetValue}
        note={onsetNote}
        tone={o.onset.status ? ONSET_TONE[o.onset.status] : undefined}
      />
      <Kpi
        testId="kpi-rain"
        label={t.kpi.rain}
        value={rain.mm === null ? t.kpi.unknown : fill(t.mm, { mm: mmText(rain.mm) })}
        note={rain.status && rain.normal ? fill(t.rainStatus[rain.status], range(rain.normal)) : rain.mm !== null ? t.kpi.pending : undefined}
        tone={rain.status ? RAIN_TONE[rain.status] : undefined}
      />
      <Kpi
        testId="kpi-spell"
        label={t.kpi.spell}
        value={spell.days === null ? t.kpi.unknown : days(spell.days)}
        note={spell.status && spell.usual ? fill(t.spellStatus[spell.status], { days: Math.round(spell.usual.p50) }) : undefined}
        tone={spell.status ? SPELL_TONE[spell.status] : undefined}
      />
    </div>
  );
}
