import { DEFAULT_EMULATOR_HOST, DEMO_PROJECT_ID } from "@/lib/firebase/admin";

export const emulatorHost = () => process.env.FIRESTORE_EMULATOR_HOST || DEFAULT_EMULATOR_HOST;
export const emulatorProjectId = () =>
  process.env.FIREBASE_EMULATOR_PROJECT_ID || process.env.GCLOUD_PROJECT || DEMO_PROJECT_ID;

/** Deletes every document in the emulator's default database (emulator-only REST endpoint). */
export async function clearEmulator(): Promise<void> {
  const projectId = emulatorProjectId();
  if (!projectId.startsWith("demo-")) {
    throw new Error(`Refusing to clear non-demo project "${projectId}"`);
  }
  const res = await fetch(
    `http://${emulatorHost()}/emulator/v1/projects/${projectId}/databases/(default)/documents`,
    { method: "DELETE" },
  );
  if (!res.ok) throw new Error(`Emulator clear failed: ${res.status}`);
}
