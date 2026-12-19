// Web app manifest (FP-6.1): makes FarmPulse installable. Colours are the light theme's tokens (globals.css):
// Field Mist background and the white header bar. Icons come from scripts/pwa/build-icons.mjs.
import type { MetadataRoute } from "next";
import { strings } from "@/lib/strings";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: strings.app.name,
    short_name: strings.offline.shortName,
    description: strings.app.description,
    lang: "en",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f5f7f0",
    theme_color: "#ffffff",
    categories: ["weather", "utilities", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
