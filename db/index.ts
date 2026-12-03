import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import * as schema from "./schema";
import fs from "fs";
import path from "path";

type DbInstance = ReturnType<typeof drizzlePg<typeof schema>>;

const globalForDb = globalThis as unknown as {
  __rotabaseDb?: DbInstance;
  __rotabasePglite?: PGlite;
  __rotabasePool?: Pool;
};

function createDb(): DbInstance {
  const url = process.env.DATABASE_URL || "pglite://./.data/rotabase";

  if (url.startsWith("pglite://")) {
    const dataPath = url.replace("pglite://", "");
    const resolved = path.resolve(process.cwd(), dataPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    const client = new PGlite(resolved);
    globalForDb.__rotabasePglite = client;
    return drizzlePglite(client, { schema }) as unknown as DbInstance;
  }

  const pool = new Pool({
    connectionString: url,
    keepAlive: true,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
  });
  globalForDb.__rotabasePool = pool;
  return drizzlePg(pool, { schema });
}

export const db: DbInstance = globalForDb.__rotabaseDb ?? createDb();
globalForDb.__rotabaseDb = db;

export async function closeDb() {
  if (globalForDb.__rotabasePglite) {
    await globalForDb.__rotabasePglite.close();
  }
  if (globalForDb.__rotabasePool) {
    await globalForDb.__rotabasePool.end();
  }
}

export * from "./schema";
