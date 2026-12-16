// "Farm jobs this week" (mockup .jobs): Plant, Irrigate, Spray and Harvest & dry with Good / Caution / Avoid and the
// reason, plus fertiliser advice in text (spec 2.6).
import { Droplets, FlaskConical, SprayCan, Sprout, Wheat, type LucideIcon } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import type { Advice } from "@/lib/advice/advice";
import { reasonText } from "@/lib/advice/reason-text";
import type { RuleResult, Status } from "@/lib/advice/rules/types";
import { weekdayAndDay } from "@/lib/format/dates";
import { fill, strings } from "@/lib/strings";
import { cn } from "@/lib/utils";
import { Panel } from "./panel";

const t = strings.advice.jobs;

const BORDER: Record<Status, string> = { good: "border-l-good", caution: "border-l-warn", avoid: "border-l-danger" };

const JOBS: { key: keyof Advice["jobs"]; Icon: LucideIcon }[] = [
  { key: "plant", Icon: Sprout },
  { key: "irrigate", Icon: Droplets },
  { key: "spray", Icon: SprayCan },
  { key: "harvest", Icon: Wheat },
];

function Job({ name, Icon, result, today, testId }: { name: string; Icon: LucideIcon; result: RuleResult; today: string; testId: string }) {
  return (
    <li data-testid={testId} data-status={result.status} className={cn("rounded-[10px] border border-l-[5px] border-border p-3", BORDER[result.status])}>
      <div className="mb-1.5 flex items-center gap-2">
        <Icon className="size-[18px] shrink-0" aria-hidden />
        <h3 className="text-[13px] font-semibold">{name}</h3>
        <StatusPill status={result.status} className="ml-auto" />
      </div>
      <p className="text-xs">{reasonText(result, today)}</p>
    </li>
  );
}

export function JobsCard({ advice }: { advice: Advice }) {
  const crop = strings.crops.lower[advice.crop];
  return (
    <Panel
      title={fill(t.title, { crop })}
      aside={fill(t.range, { from: weekdayAndDay(advice.week.from), to: weekdayAndDay(advice.week.to) })}
      labelledBy="jobs-title"
    >
      <ul className="grid gap-4 min-[821px]:grid-cols-2">
        {JOBS.map(({ key, Icon }) => (
          <Job key={key} name={t[key]} Icon={Icon} result={advice.jobs[key]} today={advice.today} testId={`job-${key}`} />
        ))}
      </ul>
      <p data-testid="job-fertilise" className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <FlaskConical className="size-4 shrink-0" aria-hidden />
        <b>{t.fertilise}</b>
        <StatusPill status={advice.fertilise.status} />
        <span>{reasonText(advice.fertilise, advice.today)}</span>
      </p>
    </Panel>
  );
}
