// Browser-safe types and values shared by the map's server and client code.
export const PERIODS = [7, 16] as const;
export type Period = (typeof PERIODS)[number];
