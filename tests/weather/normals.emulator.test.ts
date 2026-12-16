// FP-2.3 on the Firestore emulator: normals are stored in normals/{cellId} and the second call reads them back.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/firebase/admin";
import { archive } from "@/lib/integrations/open-meteo";
import { getNormals } from "@/lib/weather/normals";
import { clearEmulator } from "../firebase/emulator";

const FIXTURE = readFileSync(
  join(process.cwd(), "src/lib/integrations/__fixtures__/open-meteo/archive-gatundu-north-1991-2020.json"),
  "utf8",
);
const CELL_ID = "-0.9_36.8";

beforeEach(clearEmulator);
afterAll(clearEmulator);

describe("getNormals on the emulator", () => {
  it("computes and stores normals once; the second call is a cache hit", async () => {
    const fetchArchive = vi.fn((cell: { lat: number; lon: number }) =>
      archive(cell, { fetchImpl: async () => new Response(FIXTURE) }),
    );

    const first = await getNormals(CELL_ID, { fetchArchive });
    expect(first.source).toBe("upstream");
    expect((await getDb().collection("normals").doc(CELL_ID).get()).exists).toBe(true);

    const second = await getNormals(CELL_ID, { fetchArchive });
    expect(second.source).toBe("cache");
    expect(second.normals).toEqual(first.normals);
    expect(fetchArchive).toHaveBeenCalledOnce();
  });
});
