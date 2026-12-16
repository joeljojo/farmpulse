// The area tabs (mockup .tabbar and .bnav): a tab bar under the header on wide screens, a fixed bottom bar on phones
// (five tabs; the rest are linked at the foot of the page there, ADR 0011 §5).
// Links keep the area, the weather cell and the page choices (crop, stage, map period and view) from the URL.
import { CalendarRange, CloudSunRain, Map as MapIcon, Sparkles, Sprout, Store, Wheat, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { AREA_TABS, tabHref, type AreaTab } from "@/lib/places/href";
import { strings } from "@/lib/strings";

const t = strings.nav;

const ICONS: Record<AreaTab, LucideIcon> = {
  advice: Sprout,
  forecast: CloudSunRain,
  season: CalendarRange,
  map: MapIcon,
  crops: Wheat,
  market: Store,
  ask: Sparkles,
};

/** The phone bar's tabs (mockup .bnav). */
export const BOTTOM_TABS: readonly AreaTab[] = ["advice", "forecast", "season", "market", "ask"];

type Search = Record<string, string | string[] | undefined>;
/** Without the URL yet (the instant shell), the tabs show as plain labels. */
type Target = { county: string; subcounty: string; search: Search } | null;

function Item({
  tab,
  active,
  target,
  className,
  label,
  iconSize,
}: {
  tab: AreaTab;
  active: boolean;
  target: Target;
  className: string;
  label: string;
  iconSize: string;
}) {
  const Icon = ICONS[tab];
  const body = (
    <>
      <Icon className={iconSize} aria-hidden />
      {label}
    </>
  );
  if (!target) return <span className={className}>{body}</span>;
  return (
    <Link
      href={tabHref(tab, target.county, target.subcounty, target.search)}
      aria-current={active ? "page" : undefined}
      className={cn(className, "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring")}
    >
      {body}
    </Link>
  );
}

export function AreaTabBar({ tab, target }: { tab: AreaTab; target: Target }) {
  return (
    <nav
      aria-label={t.label}
      className="flex gap-1 overflow-x-auto border-b border-border bg-card px-4 max-[820px]:hidden md:px-7"
    >
      {AREA_TABS.map((k) => (
        <Item
          key={k}
          tab={k}
          active={k === tab}
          target={target}
          label={t[k]}
          iconSize="size-4"
          className={cn(
            "-mb-px flex items-center gap-[7px] border-b-2 px-3 py-3 font-semibold whitespace-nowrap",
            k === tab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        />
      ))}
    </nav>
  );
}

export function AreaBottomNav({ tab, target }: { tab: AreaTab; target: Target }) {
  return (
    <nav
      aria-label={t.mobileLabel}
      className="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-border bg-card pt-2 pb-3.5 min-[821px]:hidden"
    >
      {BOTTOM_TABS.map((k) => (
        <Item
          key={k}
          tab={k}
          active={k === tab}
          target={target}
          label={t.short[k]}
          iconSize="size-5"
          className={cn(
            "flex min-w-14 flex-col items-center gap-[3px] rounded-md px-1 text-[10.5px] font-semibold",
            k === tab ? "text-strong" : "text-muted-foreground",
          )}
        />
      ))}
    </nav>
  );
}

/** Phones only: links to the tabs the bottom bar leaves out (Area map, Crops). */
export function AreaMoreLinks({ tab, target }: { tab: AreaTab; target: Target }) {
  const others = AREA_TABS.filter((k) => !BOTTOM_TABS.includes(k));
  if (!target) return null;
  return (
    <nav aria-label={t.moreLabel} className="mt-6 border-t border-border pt-4 min-[821px]:hidden">
      <p className="mb-2 text-xs font-semibold text-muted-foreground">{t.more}</p>
      <ul className="flex flex-wrap gap-2">
        {others.map((k) => (
          <li key={k}>
            <Item
              tab={k}
              active={k === tab}
              target={target}
              label={t[k]}
              iconSize="size-4"
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold",
                k === tab ? "text-strong" : "text-foreground",
              )}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
