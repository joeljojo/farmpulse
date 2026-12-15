"use client";

// The three ways to choose an area (spec 2.3): search now; "Use my location" in FP-1.4.
import { useRouter } from "next/navigation";
import { PlaceSearch } from "@/components/location-picker/place-search";
import { adviceHref } from "@/lib/places/href";
import type { Place } from "@/lib/schemas/places";

export function LocationPicker() {
  const router = useRouter();
  const go = (place: Place) => router.push(adviceHref(place));
  return <PlaceSearch onSelect={go} />;
}
