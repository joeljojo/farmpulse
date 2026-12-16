// WMO weather codes (Open-Meteo `weather_code`) to an icon and a word. Icons never stand alone (spec 1.7).
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudRainWind,
  CloudSun,
  CloudSunRain,
  CircleHelp,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { strings } from "@/lib/strings";

export type WeatherKind = keyof typeof strings.weatherCodes;

export function weatherKind(code: number | null): WeatherKind {
  if (code === null) return "unknown";
  if (code <= 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code === 65 || code === 67 || code === 82) return "heavyRain";
  if ((code >= 61 && code <= 66) || (code >= 71 && code <= 77)) return "rain";
  if (code >= 80 && code <= 86) return "showers";
  if (code >= 95) return "thunder";
  return "unknown";
}

const ICONS: Record<WeatherKind, LucideIcon> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  heavyRain: CloudRainWind,
  showers: CloudSunRain,
  thunder: CloudLightning,
  unknown: CircleHelp,
};

export const weatherIcon = (code: number | null) => ICONS[weatherKind(code)];
export const weatherLabel = (code: number | null) => strings.weatherCodes[weatherKind(code)];
