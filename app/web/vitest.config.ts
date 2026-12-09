import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const bookingSetup = fileURLToPath(new URL("./apps/booking/__tests__/setup.ts", import.meta.url));
export default defineConfig({ test: { environment: "jsdom", setupFiles: [bookingSetup] } });
