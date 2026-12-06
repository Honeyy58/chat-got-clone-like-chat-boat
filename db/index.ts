import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not configured in .env or .env.local.");
    this.name = "DatabaseNotConfiguredError";
  }
}

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;

export function getDb(): NeonHttpDatabase<typeof schema> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new DatabaseNotConfiguredError();
  }
  if (!cachedDb) {
    const sql = neon(databaseUrl);
    cachedDb = drizzle({ client: sql, schema });
  }
  return cachedDb;
}
