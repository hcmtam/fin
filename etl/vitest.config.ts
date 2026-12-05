import { defineConfig } from "vitest/config";

// Test files share one database and drop/recreate the geo schema; run them serially.
export default defineConfig({ test: { fileParallelism: false } });
