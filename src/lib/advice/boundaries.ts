// Loads the bundled boundary files from public/geo (built by FP-1.1) and validates them once.
// next.config.ts traces public/geo into every server function, so the files exist on Vercel too.
import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  areaIndexSchema,
  countyBoundariesSchema,
  subcountyBoundariesSchema,
  type AreaIndex,
  type CountyBoundaries,
  type SubcountyBoundaries,
} from "@/lib/schemas/geo";

export type Boundaries = { counties: CountyBoundaries; subcounties: SubcountyBoundaries; index: AreaIndex };

const GEO_DIR = join(process.cwd(), "public", "geo");
const readJson = async (name: string): Promise<unknown> => JSON.parse(await readFile(join(GEO_DIR, name), "utf8"));

let loading: Promise<Boundaries> | undefined;

export function loadBoundaries(): Promise<Boundaries> {
  loading ??= Promise.all([
    readJson("ken-counties.geojson"),
    readJson("ken-subcounties.geojson"),
    readJson("ken-areas.json"),
  ])
    .then(([counties, subcounties, index]) => ({
      counties: countyBoundariesSchema.parse(counties),
      subcounties: subcountyBoundariesSchema.parse(subcounties),
      index: areaIndexSchema.parse(index),
    }))
    .catch((error: unknown) => {
      loading = undefined; // let the next request retry
      throw error;
    });
  return loading;
}
