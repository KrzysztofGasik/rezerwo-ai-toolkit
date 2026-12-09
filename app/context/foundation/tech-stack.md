# Tech stack

- API: ASP.NET Core Web API on .NET 10, with C# and controllers.
- Data: SQLite through Dapper; SQL migrations come in `up`/`down` pairs.
- API tests: NUnit, `Microsoft.NET.Test.Sdk` and HTTP tests.
- Web: Next.js with the App Router, TypeScript and npm workspaces.
- Web tests: Vitest and Testing Library; end-to-end tests are in `rezerwo-e2e`.
- Web packages: `apps/booking`, `apps/admin`, `packages/ui`, `packages/api-client` and `packages/date-utils`.
- Time: `TimeProvider` in the API; data in transit uses ISO 8601 UTC.
- Money: integer amounts in grosz.
- Setup: `./setup.sh api|web|all` or the PowerShell script.
- Checks: `./check.sh api|web|all` or the PowerShell script.
