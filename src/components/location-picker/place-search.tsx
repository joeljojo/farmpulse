"use client";

// FP-1.3 search box: debounced, keyboard-friendly combobox (WAI-ARIA 1.2 combobox with listbox popup).
import { MapPin, Search } from "lucide-react";
import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { cn } from "@/lib/utils";
import { fill, strings } from "@/lib/strings";
import { placesResponseSchema, type Place } from "@/lib/schemas/places";

const DEBOUNCE_MS = 250;
const MIN_LENGTH = 2;

type Status = "idle" | "loading" | "done" | "error";

export type PlaceSearchHandle = { focus: () => void };

export function PlaceSearch({
  onSelect,
  autoFocus,
  ref,
}: {
  onSelect: (place: Place) => void;
  autoFocus?: boolean;
  /** Lets the location picker move focus here when "Use my location" cannot be used (UAT-FP-02). */
  ref?: Ref<PlaceSearchHandle>;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), []);

  const q = query.trim().toLowerCase();

  useEffect(() => {
    if (q.length < MIN_LENGTH) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("loading");
      try {
        const res = await fetch(`/api/places?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const { results: found } = placesResponseSchema.parse(await res.json());
        setResults(found);
        setActive(found.length ? 0 : -1);
        setStatus("done");
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        setResults([]);
        setActive(-1);
        setStatus("error");
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const tooShort = q.length < MIN_LENGTH;
  const shown = tooShort ? [] : results;
  const expanded = open && !tooShort && (shown.length > 0 || status === "done" || status === "error");

  const choose = (place: Place) => {
    setOpen(false);
    setQuery(place.name);
    onSelect(place);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (!shown.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i < 0 ? (step > 0 ? 0 : shown.length - 1) : (i + step + shown.length) % shown.length));
    } else if (e.key === "Enter") {
      if (expanded && active >= 0 && shown[active]) {
        e.preventDefault();
        choose(shown[active]);
      }
    } else if (e.key === "Escape") {
      if (expanded) setOpen(false);
      else setQuery("");
    }
  };

  const message = tooShort
    ? q.length > 0
      ? strings.search.hint
      : ""
    : status === "loading" && !shown.length
      ? strings.search.loading
      : status === "error"
        ? strings.search.error
        : status === "done" && !shown.length
          ? fill(strings.search.noResults, { query: query.trim() })
          : status === "done"
            ? fill(strings.search.count, { count: shown.length })
            : "";

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="sr-only">
        {strings.search.label}
      </label>
      <div className="flex items-center gap-2 rounded-[10px] border-2 border-strong bg-card px-2.5 focus-within:ring-3 focus-within:ring-ring/40">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={expanded && active >= 0 ? `${id}-opt-${active}` : undefined}
          aria-describedby={`${id}-status`}
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          placeholder={strings.search.placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none placeholder:text-muted-foreground"
        />
      </div>

      <ul
        id={listId}
        role="listbox"
        aria-label={strings.search.label}
        hidden={!expanded || !shown.length}
        className="mt-1.5 overflow-hidden rounded-[10px] border border-border bg-card"
      >
        {shown.map((place, i) => (
          <li
            key={place.id}
            id={`${id}-opt-${i}`}
            role="option"
            aria-selected={i === active}
            // mousedown, not click: the input's blur would otherwise close the list first.
            onMouseDown={(e) => {
              e.preventDefault();
              choose(place);
            }}
            onMouseMove={() => setActive(i)}
            className={cn(
              "flex cursor-pointer items-center gap-2 border-b border-border px-3 py-2.5 last:border-b-0",
              i === active && "bg-accent-soft",
            )}
          >
            <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="font-semibold">{place.name}</span>
            <span className="truncate text-sm text-muted-foreground">
              {place.kind === "subcounty"
                ? fill(strings.search.county, { county: place.county })
                : fill(strings.search.inSubcounty, { subcounty: place.subcounty, county: place.county })}
            </span>
          </li>
        ))}
      </ul>

      <p id={`${id}-status`} role="status" aria-live="polite" className={cn("mt-1.5 text-sm text-muted-foreground", shown.length && "sr-only")}>
        {open || !tooShort ? message : ""}
      </p>
    </div>
  );
}
