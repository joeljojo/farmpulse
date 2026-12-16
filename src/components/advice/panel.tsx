// The mockup's .card and .card-h: a bordered surface with a title row.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  aside,
  children,
  className,
  labelledBy,
}: {
  title?: ReactNode;
  /** Small muted text or a link on the right of the title. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  /** id for the heading, so the section is named by it. */
  labelledBy?: string;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={cn("min-w-0 rounded-xl border border-border bg-card p-3.5 md:p-[18px]", className)}
    >
      {title && (
        <div className="mb-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 id={labelledBy} className="text-[15px] font-semibold">
            {title}
          </h2>
          <span className="flex-1" />
          {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}
