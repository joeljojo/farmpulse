// Words for the crops page: each crop's reason (the Irrigate rule's own text, plus the warning that raised it) and
// the chart caption.
import { reasonText, warningText } from "@/lib/advice/reason-text";
import type { CropRow, CropWeek } from "@/lib/crops/crop-week";
import { fill, strings } from "@/lib/strings";

const t = strings.cropsPage;

export function cropReason(row: CropRow, today: string): string {
  const water = reasonText(row.irrigate, today);
  if (!row.raisedBy) return water;
  const warning = fill(t.raised, { warning: warningText(row.raisedBy, today).title, note: strings.crops.diseaseNotes[row.crop] });
  return `${warning} ${water}`;
}

export function cropsCaption(week: CropWeek): string {
  const covered = week.crops.filter((c) => c.balance.usefulRainMm >= c.balance.useMm).length;
  const total = week.crops.length;
  if (covered === total) return t.captionAll;
  if (covered === 0) return t.captionNone;
  return fill(t.caption, { n: covered, total });
}
