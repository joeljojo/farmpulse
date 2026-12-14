import { readFileSync } from "node:fs";
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";
import { emulatorHost, emulatorProjectId } from "./emulator";

let env: RulesTestEnvironment;

beforeAll(async () => {
  const [host, port] = emulatorHost().split(":");
  env = await initializeTestEnvironment({
    projectId: emulatorProjectId(),
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host, port: Number(port) },
  });
  // Seed a doc with rules bypassed, so "read denied" is tested against real data.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "weatherCells/-1.0_36.9"), { data: { ok: true } });
  });
});

afterAll(async () => {
  await env?.clearFirestore();
  await env?.cleanup();
});

// Spec 1.5: browsers never talk to Firestore — rules deny every client read and write.
describe.each([
  ["anonymous visitor", () => env.unauthenticatedContext().firestore()],
  ["signed-in user", () => env.authenticatedContext("someone").firestore()],
])("firestore.rules for a %s", (_who, db) => {
  it("denies reading a document", async () => {
    await assertFails(getDoc(doc(db(), "weatherCells/-1.0_36.9")));
  });

  it("denies listing a collection", async () => {
    await assertFails(getDocs(collection(db(), "rateLimits")));
  });

  it("denies creating a document", async () => {
    await assertFails(setDoc(doc(db(), "aiAnswers/x"), { a: 1 }));
  });

  it("denies deleting a document", async () => {
    await assertFails(deleteDoc(doc(db(), "weatherCells/-1.0_36.9")));
  });
});
