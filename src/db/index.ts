import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { requireEnv } from "@/lib/config";
import * as schema from "./schema";

function createDb() {
  const client = postgres(requireEnv("DATABASE_URL"), { max: 5, prepare: false });
  return drizzle(client, { schema });
}

type Db = ReturnType<typeof createDb>;

// Reuse one connection pool across dev hot reloads and warm serverless invocations.
const globalForDb = globalThis as unknown as { db?: Db };

export function getDb(): Db {
  globalForDb.db ??= createDb();
  return globalForDb.db;
}

export { schema };
