# Fin

A scrolling data story following J, K and L pod orcas through a year. Next.js static export; data comes from PostGIS at build time.

## Run order

```sh
docker compose -f db/docker-compose.yml up -d db   # PostGIS on :5440
docker compose -f db/docker-compose.yml up -d db_test   # test PostGIS on :5441 (needed by `bun run test`)
export DATABASE_URL=postgres://fin:fin@localhost:5440/orca
bun install
bun run etl      # migrate -> land -> mock sightings -> paths
bun run build    # static site in apps/web/out
bun run dev      # local preview on http://localhost:3100
```

- Environment variables are not loaded from a `.env` file automatically. `.env.example` lists them: `export` the ones you need in your shell before running a command.
- `bun run test`: unit tests (etl and web; some need `db_test` on :5441).
- `bun run e2e`: builds, serves `out/` on :3100 and runs Playwright with the installed Google Chrome. Needs `DATABASE_URL` pointing at a database already loaded by `bun run etl` (the build reads it).
- Story text lives in `apps/web/content/story.json`.
