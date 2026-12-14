import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));
// "server-only" throws outside React Server Components; tests run in plain Node.
const serverOnlyStub = fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url));

const shared = {
  resolve: { alias: { "@": src, "server-only": serverOnlyStub } },
};

export default defineConfig({
  test: {
    projects: [
      {
        ...shared,
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
          exclude: ["**/*.emulator.test.ts", "**/node_modules/**"],
        },
      },
      {
        // Run through `npm run test:emulator`, which starts the Firestore emulator first.
        ...shared,
        test: {
          name: "emulator",
          environment: "node",
          include: ["tests/**/*.emulator.test.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
