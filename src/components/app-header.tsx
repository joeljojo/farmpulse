// Site header (mockup .hdr): brand, the current area as a "change location" chip, theme toggle.
import { ChevronDown, Leaf, MapPin } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";
import { fill, strings } from "@/lib/strings";

type Props = {
  area?: { subcounty: string; county: string };
  /** The home page header sits on the page background without a bar. */
  plain?: boolean;
};

export function AppHeader({ area, plain }: Props) {
  return (
    <header
      className={cn(
        "sticky top-0 z-10 flex h-15 items-center gap-3 px-4 md:px-7",
        plain ? "bg-background" : "border-b border-border bg-card",
      )}
    >
      <Link href="/" className="flex items-center gap-2 rounded-md font-bold text-brand-ink focus-visible:outline-2 focus-visible:outline-ring">
        <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Leaf className="size-4.5" aria-hidden />
        </span>
        {strings.app.name}
      </Link>
      {area && (
        <Link
          href="/"
          className="flex min-w-0 items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <MapPin className="size-4 shrink-0" aria-hidden />
          <span className="sr-only">{strings.area.change}: </span>
          <b className="truncate">{area.subcounty}</b>
          <span className="hidden truncate text-muted-foreground sm:inline">
            · {fill(strings.search.county, { county: area.county })}
          </span>
          <ChevronDown className="size-3.5 shrink-0" aria-hidden />
        </Link>
      )}
      <span className="flex-1" />
      <ThemeToggle />
    </header>
  );
}
