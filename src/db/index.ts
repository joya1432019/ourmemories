import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

declare global {
  var __ourMemoriesPgPool: Pool | undefined;
}

function shouldUseSsl(connectionString: string): boolean {
  if (process.env.DATABASE_SSL === "true") return true;
  if (process.env.DATABASE_SSL === "false") return false;
  if (
    connectionString.includes("127.0.0.1") ||
    connectionString.includes("localhost")
  ) {
    return false;
  }
  return process.env.NODE_ENV === "production";
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Set it in .env.local or Vercel Environment Variables."
    );
  }

  return new Pool({
    connectionString,
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: shouldUseSsl(connectionString)
      ? { rejectUnauthorized: true }
      : undefined,
  });
}

export function getPool(): Pool {
  if (!globalThis.__ourMemoriesPgPool) {
    globalThis.__ourMemoriesPgPool = createPool();
  }
  return globalThis.__ourMemoriesPgPool;
}

export function getDb() {
  return drizzle(getPool(), { schema });
}
