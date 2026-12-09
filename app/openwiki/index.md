---
okf_version: "0.2"
---

# Files

- [API Endpoints](api-endpoints.md) - Catalog of every HTTP route exposed by the Rezerwo API, including method, path, serving controller/handler, and request/response types with their source locations.
- [Architecture](architecture.md) - Structure of the api/ ASP.NET Core backend and web/ Next.js frontend monorepo, including how the frontend switches between live API and built-in sample data.
- [Data model](data-model.md) - SQLite tables and columns with matching C# record types; schema, migrations and seed data locations.
- [Quickstart](quickstart.md) - Requirements, setup, running the Rezerwo API and frontends (ports 3000/3001/5078), default mode, check command and neighboring repositories.
- [Tests](tests.md) - Documents the API and frontend test suites, including the ApiFactory fixture, FakeTimeProvider test clock, test projects, and the commands used to execute them.
