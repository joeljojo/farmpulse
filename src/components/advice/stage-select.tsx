"use client";

// Growth stage selector (mockup .cropbar select). Choosing a stage moves to that stage's URL.
import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";

type Option = { value: string; label: string; href: string };

export function StageSelect({ label, value, options }: { label: string; value: string; options: Option[] }) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  return (
    <span className="flex items-center gap-2 min-[821px]:ml-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={value}
        aria-busy={pending || undefined}
        onChange={(e) => {
          const next = options.find((o) => o.value === e.target.value);
          if (next) startTransition(() => router.push(next.href, { scroll: false }));
        }}
        className="h-8 rounded-lg border border-input bg-card px-2 text-[12.5px] focus-visible:outline-2 focus-visible:outline-ring"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}
