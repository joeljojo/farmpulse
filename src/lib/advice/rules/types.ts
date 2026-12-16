// Shared shapes for the advice rules (spec 2.6). Each rule is a pure function of the forecast that returns
// { status, reasonKey, values }: the card shows the status, and the reason text (messages/en.json advice.reasons)
// is filled in with the values that triggered it.

export type Status = "good" | "caution" | "avoid";
export type SoilWetness = "dry" | "moist" | "wet";
export type JobKey = "plant" | "irrigate" | "spray" | "harvest" | "fertilise";

export type RuleValues = Record<string, number | string | string[]>;

export type RuleResult<K extends string = string> = {
  status: Status;
  /** "job.reason", a key under advice.reasons in messages/en.json. */
  reasonKey: K;
  /** The numbers and dates behind the decision. */
  values: RuleValues;
};

/** Round to one decimal, for values shown to people. */
export const round1 = (n: number) => Math.round(n * 10) / 10;
