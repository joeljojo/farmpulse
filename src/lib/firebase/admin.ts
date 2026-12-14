import "server-only";

import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { z } from "zod";

/** Local emulator address (firebase.json → emulators.firestore). */
export const DEFAULT_EMULATOR_HOST = "127.0.0.1:8080";
/** Project ID for local/emulator use. "demo-" IDs can never reach a real Firebase project. */
export const DEMO_PROJECT_ID = "demo-farmpulse";

const APP_NAME = "farmpulse-admin";

const credentialsSchema = z.object({
  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.email(),
  FIREBASE_PRIVATE_KEY: z
    .string()
    .min(1)
    // Vercel and .env files store the key on one line with literal "\n".
    .transform((k) => k.replace(/\\n/g, "\n"))
    .refine((k) => k.includes("-----BEGIN PRIVATE KEY-----"), "not a PEM private key"),
});

type Target =
  | { kind: "emulator"; projectId: string; host: string }
  | { kind: "production"; credentials: z.infer<typeof credentialsSchema> };

/**
 * Decides which Firestore to use. Outside production we always use the emulator, even when real
 * credentials are present in .env.local, so local dev and tests can never touch the real database.
 * Set FIREBASE_USE_PRODUCTION=1 to opt in deliberately (e.g. a one-off connection check).
 */
export function resolveTarget(env: NodeJS.ProcessEnv = process.env): Target {
  const wantsProduction = env.NODE_ENV === "production" || env.FIREBASE_USE_PRODUCTION === "1";

  if (env.FIRESTORE_EMULATOR_HOST || !wantsProduction) {
    return {
      kind: "emulator",
      host: env.FIRESTORE_EMULATOR_HOST || DEFAULT_EMULATOR_HOST,
      projectId: env.FIREBASE_EMULATOR_PROJECT_ID || DEMO_PROJECT_ID,
    };
  }

  const parsed = credentialsSchema.safeParse(env);
  if (!parsed.success) {
    // Never include values in the message: they are secrets.
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Firebase credentials missing or invalid: ${fields}`);
  }
  return { kind: "production", credentials: parsed.data };
}

function createApp(): App {
  const target = resolveTarget();
  if (target.kind === "emulator") {
    // The Admin SDK connects to the emulator when this variable is set; no credentials needed.
    process.env.FIRESTORE_EMULATOR_HOST = target.host;
    return initializeApp({ projectId: target.projectId }, APP_NAME);
  }
  const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = target.credentials;
  return initializeApp(
    {
      projectId: FIREBASE_PROJECT_ID,
      credential: cert({
        projectId: FIREBASE_PROJECT_ID,
        clientEmail: FIREBASE_CLIENT_EMAIL,
        privateKey: FIREBASE_PRIVATE_KEY,
      }),
    },
    APP_NAME,
  );
}

let db: Firestore | undefined;

/** Server-only Firestore singleton (one app per process, reused across requests and hot reloads). */
export function getDb(): Firestore {
  if (db) return db;
  const app = getApps().some((a) => a.name === APP_NAME) ? getApp(APP_NAME) : createApp();
  db = getFirestore(app);
  return db;
}
