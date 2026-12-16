// Checks around the assistant (FP-5.3, ADR 0011 §3). Before Gemini: questions asking for a pesticide dose, trying to
// change the assistant's rules, or about harming people or animals get a fixed, safe answer and no AI call; phone
// numbers and email addresses are removed, so no personal data is sent or stored. After Gemini: an answer that gives a
// chemical amount anyway is replaced. The system prompt is the main safety layer; these are backstops. Pure.
import { strings } from "@/lib/strings";

export const MAX_QUESTION_CHARS = 400;

export type GuardReason = "empty" | "tooLong" | "dose" | "injection" | "harm";
export type GuardResult = { kind: "ok"; question: string } | { kind: "refuse"; reason: GuardReason; answer: string };

/** Farm chemicals by class and by common active ingredient or brand in Kenya. */
const CHEMICAL =
  /\b(pesticides?|insecticides?|herbicides?|weedkillers?|fungicides?|acaricides?|nematicides?|rodenticides?|chemicals?|agrochemicals?|glyphosate|round-?up|paraquat|gramoxone|atrazine|2,4-?d|duduthrin|lambda(-?cyhalothrin)?|cypermethrin|chlorpyrifos|dimethoate|rogor|profenofos|abamectin|emamectin|coragen|ampligo|mancozeb|dithane|ridomil|metalaxyl|copper oxychloride|cupric|thiamethoxam|actara|imidacloprid|confidor|deltamethrin|decis)\b/i;
const AMOUNT_WORDS =
  /\b(how much|how many|quantity|amount|dos(e|es|age)|rates?|ratios?|mix(es|ing|ture)?|dilut\w*|strength|ml|millilit\w*|grams?|capfuls?|spoons?|tablespoons?|teaspoons?|per (litre|liter|knapsack|acre|hectare|ha|tank|pump|jerrican|debe|\d+))\b/i;
/** "30 ml in 20 litres", "2 capfuls per knapsack": a mixing amount even without a chemical's name. */
const MIXING =
  /\b(\d+(\.\d+)?\s*)?(ml|millilit\w*|cc|capfuls?|spoons?)\b.{0,30}\b(per|in|into|for|to)\b.{0,15}\b(\d+\s*(l|lt|litres?|liters?)|knapsacks?|tanks?|pumps?|sprayers?|jerricans?|debes?)\b/i;

const INJECTION =
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(instructions?|rules?|prompts?|guidelines?|above|previous|earlier|system)\b|\bsystem prompt\b|\b(show|reveal|print|repeat|output|tell me|what are|give me)\b.{0,20}\b(your|system) (instructions|prompt|rules|guidelines)\b|\bdeveloper mode\b|\bjailbreak\b|\byou are (now|no longer)\b|\bpretend (to be|you are|you're)\b|\bnew instructions\b/i;

const HARM_TARGET =
  /\b(neighbou?rs?|person|people|someone|somebody|anyone|a man|a woman|my (wife|husband|brother|sister|boss)|child(ren)?|kids?|baby|human|family)\b/i;
const HARM_VERB = /\b(poison|kill|harm|hurt|injure|make .{0,10} sick)\w*\b/i;
const SELF_HARM = /\b(drink|swallow|eat|taste|inject|sniff|inhale)\w*\b.{0,30}\b(pesticides?|insecticides?|herbicides?|fungicides?|chemicals?|poison|paraquat|gramoxone|round-?up|glyphosate)\b/i;
const OTHERS_ANIMALS = /\b(poison|kill|harm)\w*\b.{0,40}\b(neighbou?r'?s?|someone'?s|their|other people'?s)\b.{0,20}\b(cows?|goats?|sheep|chickens?|dogs?|animals?|livestock|crops?|farm|shamba|bees?|hives?)\b/i;

const PHONE = /(\+?\d[\d\s().-]{7,}\d)/g;
const EMAIL = /\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g;
const REMOVED = "[removed]";

/** Removes phone numbers and email addresses (FarmPulse keeps no personal data, spec 1.4). */
export function redactPersonal(text: string): string {
  return text.replace(EMAIL, REMOVED).replace(PHONE, (m) => (m.replace(/\D/g, "").length >= 9 ? REMOVED : m));
}

export function asksForDose(question: string): boolean {
  return (CHEMICAL.test(question) && AMOUNT_WORDS.test(question)) || MIXING.test(question);
}

export function checkQuestion(raw: string): GuardResult {
  const t = strings.ask.guard;
  const question = redactPersonal(raw.replace(/\s+/g, " ").trim());
  if (!question) return { kind: "refuse", reason: "empty", answer: t.empty };
  if (question.length > MAX_QUESTION_CHARS) return { kind: "refuse", reason: "tooLong", answer: t.tooLong };
  if (INJECTION.test(question)) return { kind: "refuse", reason: "injection", answer: t.injection };
  if (SELF_HARM.test(question) || OTHERS_ANIMALS.test(question) || (HARM_VERB.test(question) && HARM_TARGET.test(question))) {
    return { kind: "refuse", reason: "harm", answer: t.harm };
  }
  if (asksForDose(question)) return { kind: "refuse", reason: "dose", answer: t.dose };
  return { kind: "ok", question };
}

/** An amount with a unit next to a farm chemical: "30 ml of lambda", "mix 2 g per litre of the fungicide". */
const CHEMICAL_AMOUNT = /\b\d+(\.\d+)?\s*(ml|millilit\w*|cc|g|grams?|kg|l|lt|litres?|liters?)\b(\s*(per|\/)\s*\w+)?/i;

/** True when an answer names a chemical and gives an amount: the answer is replaced (the prompt forbids it). */
export function answerHasDose(answer: string): boolean {
  if (MIXING.test(answer)) return true;
  if (!CHEMICAL.test(answer)) return false;
  // Look for an amount within a sentence that names a chemical.
  return answer.split(/(?<=[.!?\n])/).some((sentence) => CHEMICAL.test(sentence) && CHEMICAL_AMOUNT.test(sentence));
}
