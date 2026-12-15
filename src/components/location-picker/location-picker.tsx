"use client";

// Ways to choose an area (spec 2.3): "Use my location" (FP-1.4) or search (FP-1.3).
import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { PlaceSearch } from "@/components/location-picker/place-search";
import { UseMyLocation } from "@/components/location-picker/use-my-location";
import { adviceHref } from "@/lib/places/href";
import { strings } from "@/lib/strings";
import type { LocatedArea } from "@/lib/schemas/geo";
import type { Place } from "@/lib/schemas/places";

export function LocationPicker() {
  const router = useRouter();
  const privacyId = useId();
  const fromSearch = (place: Place) => router.push(adviceHref(place));
  const fromDevice = (area: LocatedArea) =>
    router.push(adviceHref({ countySlug: area.county.slug, subcountySlug: area.subcounty.slug, lat: area.lat, lon: area.lon }));

  return (
    <div className="flex flex-col gap-3">
      <UseMyLocation onLocated={fromDevice} describedBy={privacyId} />
      <p className="text-center text-xs text-muted-foreground">{strings.home.or}</p>
      <PlaceSearch onSelect={fromSearch} />
      <p id={privacyId} className="flex items-start gap-1.5 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {strings.home.privacy}
      </p>
    </div>
  );
}
