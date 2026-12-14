import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { strings } from "@/lib/strings";

export type Status = "good" | "caution" | "avoid";

// Spec 1.7: Good / Caution / Avoid always appear as text with an icon as well as colour.
const styles: Record<Status, { className: string; Icon: typeof CircleCheck }> = {
  good: { className: "bg-good-bg text-good-ink", Icon: CircleCheck },
  caution: { className: "bg-warn-bg text-warn", Icon: TriangleAlert },
  avoid: { className: "bg-danger-bg text-danger", Icon: CircleX },
};

export function StatusPill({ status, className }: { status: Status; className?: string }) {
  const { className: tone, Icon } = styles[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
        tone,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {strings.status[status]}
    </span>
  );
}
