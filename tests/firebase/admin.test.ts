import { describe, expect, it } from "vitest";
import { DEFAULT_EMULATOR_HOST, DEMO_PROJECT_ID, resolveTarget } from "@/lib/firebase/admin";

const creds = {
  FIREBASE_PROJECT_ID: "farmpulse-test",
  FIREBASE_CLIENT_EMAIL: "firebase-adminsdk-x@farmpulse-test.iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n",
};

const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;

describe("resolveTarget", () => {
  it("uses the emulator in development even when real credentials are present", () => {
    const t = resolveTarget(env({ NODE_ENV: "development", ...creds }));
    expect(t).toEqual({ kind: "emulator", host: DEFAULT_EMULATOR_HOST, projectId: DEMO_PROJECT_ID });
  });

  it("uses the emulator whenever FIRESTORE_EMULATOR_HOST is set", () => {
    const t = resolveTarget(env({ NODE_ENV: "production", FIRESTORE_EMULATOR_HOST: "localhost:9999", ...creds }));
    expect(t).toMatchObject({ kind: "emulator", host: "localhost:9999" });
  });

  it("uses the real project in production and restores newlines in the private key", () => {
    const t = resolveTarget(env({ NODE_ENV: "production", ...creds }));
    expect(t.kind).toBe("production");
    if (t.kind !== "production") return;
    expect(t.credentials.FIREBASE_PROJECT_ID).toBe("farmpulse-test");
    expect(t.credentials.FIREBASE_PRIVATE_KEY).toBe(
      "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----\n",
    );
  });

  it("allows a deliberate opt-in to the real project outside production", () => {
    const t = resolveTarget(env({ NODE_ENV: "development", FIREBASE_USE_PRODUCTION: "1", ...creds }));
    expect(t.kind).toBe("production");
  });

  it("fails in production without credentials, naming fields but never values", () => {
    const secret = "-----BEGIN PRIVATE KEY-----\\nSECRET";
    expect(() =>
      resolveTarget(env({ NODE_ENV: "production", FIREBASE_PROJECT_ID: "p", FIREBASE_PRIVATE_KEY: secret })),
    ).toThrowError(/FIREBASE_CLIENT_EMAIL/);
    try {
      resolveTarget(env({ NODE_ENV: "production", FIREBASE_PROJECT_ID: "p", FIREBASE_PRIVATE_KEY: secret }));
    } catch (e) {
      expect(String(e)).not.toContain("SECRET");
    }
  });
});
