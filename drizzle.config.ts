import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

loadEnvConfig(process.cwd());

const directDatabaseUrl = process.env.DATABASE_URL_DIRECT;

if (!directDatabaseUrl) {
  throw new Error("DATABASE_URL_DIRECT is not configured");
}

export default defineConfig({
  schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts"],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: directDatabaseUrl,
  },
  strict: true,
  verbose: true,
});
