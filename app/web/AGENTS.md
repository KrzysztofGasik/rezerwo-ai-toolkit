# Web rules

- Work in `web/`; use npm workspaces and the existing lockfile.
- `apps/booking` handles employee bookings, and `apps/admin` handles office functions.
- Put shared UI and styles in `packages/ui`.
- Keep client types in `packages/api-client` and date formatting in `packages/date-utils`.
- Do not weaken tests or add dependencies that require downloading a browser for routine checks.
- Before handing off, run `npm run check` and `npm run build` if npm is available.
- End-to-end tests are in `rezerwo-e2e`.
