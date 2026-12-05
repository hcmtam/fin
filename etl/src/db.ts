import pg from "pg";

export function pool(url: string | undefined = process.env.DATABASE_URL): pg.Pool {
  return new pg.Pool({ connectionString: url });
}
