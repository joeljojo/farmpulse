// GET /api/locate (FP-1.4): validates input, answers with the area or null outside Kenya.
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/locate/route";
import { locateResponseSchema } from "@/lib/schemas/geo";

const call = (query: string) => GET(new NextRequest(`http://localhost/api/locate?${query}`));

describe("GET /api/locate", () => {
  it("returns the sub-county for rounded coordinates", async () => {
    const res = await call("lat=-0.9&lon=36.8");
    expect(res.status).toBe(200);
    const { location } = locateResponseSchema.parse(await res.json());
    expect(location).toMatchObject({ cellId: "-0.9_36.8", county: { slug: "kiambu" }, subcounty: { slug: "gatundu-north" } });
    expect(res.headers.get("cache-control")).toContain("s-maxage");
  });

  it("rounds anything finer itself", async () => {
    const { location } = locateResponseSchema.parse(await (await call("lat=-0.9312&lon=36.8167")).json());
    expect(location).toMatchObject({ lat: -0.9, lon: 36.8 });
  });

  it("answers null outside Kenya", async () => {
    const res = await call("lat=51.5&lon=-0.1");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ location: null });
  });

  it.each(["", "lat=-0.9", "lat=abc&lon=36.8", "lat=95&lon=36.8", "lat=&lon=", "lat=1e2&lon=3"])("rejects %j", async (q) => {
    expect((await call(q)).status).toBe(400);
  });
});
