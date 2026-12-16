// The icon for a WMO weather code. Decorative: the code's word is always shown or read out next to it (spec 1.7).
import { createElement } from "react";
import type { LucideProps } from "lucide-react";
import { weatherIcon } from "@/lib/format/weather-code";

export function WeatherIcon({ code, ...props }: { code: number | null } & LucideProps) {
  return createElement(weatherIcon(code), { "aria-hidden": true, ...props });
}
