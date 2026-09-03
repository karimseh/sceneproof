import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as appSchema from "./schema";
import * as authSchema from "./auth-schema";

const databaseSchema = {
  ...appSchema,
  ...authSchema,
};

const globalForDatabase = globalThis as unknown as {
  sceneproofPostgresClient: ReturnType<typeof postgres> | undefined;
};

const client =
  globalForDatabase.sceneproofPostgresClient ??
  postgres(env.DATABASE_URL, {
    max: process.env.NODE_ENV === "production" ? 1 : 5,
    prepare: process.env.NODE_ENV !== "production",
  });

if (process.env.NODE_ENV !== "production") {
  globalForDatabase.sceneproofPostgresClient = client;
}

export const db = drizzle({ client, schema: databaseSchema });
