import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  // The tests run on localhost, which is a self-hosted install's address (lib/edition.ts); every existing test was written for Cloud's pages, so
  // the edition is set to Cloud here, and the tests of the self-hosted behaviour (tests/unit/edition*.test.ts) say otherwise for themselves.
  test: { include: ["tests/unit/**/*.test.{ts,tsx}"], env: { SOCIALREINS_EDITION: "cloud" } },
});
