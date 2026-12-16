// The area tabs (mockup .tabbar and .bnav): a tab bar under the header on wide screens, a fixed bottom bar on phones.
// Links keep the area, the weather cell and the page choices (crop, stage, map period and view) from the URL.
import { CalendarRange, CloudSunRain, Map as MapIcon, Sprout, Wheat, type LucideIcon } from "lucide-react";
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
};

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
      {AREA_TABS.map((k) => (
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
