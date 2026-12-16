"use client";
// Hover or tap a county to see its rain (mockup). The SVG is drawn on the server; this only reads the data-tip of the
// shape under the pointer, so no map data is sent twice. Decorative for screen readers: the grid and table views
// carry the same values.
import { useState, type PointerEvent, type ReactNode } from "react";

type Tip = { text: string; x: number; y: number };

export function MapTooltip({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<Tip | null>(null);

  const show = (e: PointerEvent<HTMLDivElement>) => {
    const target = e.target instanceof Element ? e.target.closest("[data-tip]") : null;
    if (!target) return setTip(null);
    const box = e.currentTarget.getBoundingClientRect();
    setTip({ text: target.getAttribute("data-tip") ?? "", x: e.clientX - box.left, y: e.clientY - box.top });
  };

  return (
    <div className="relative" onPointerMove={show} onPointerDown={show} onPointerLeave={() => setTip(null)}>
      {children}
      {tip && (
        <div
          aria-hidden
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-md border border-border bg-card px-2 py-1 text-xs font-semibold whitespace-nowrap shadow-sm"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.text}
        </div>
      )}
    </div>
  );
}
