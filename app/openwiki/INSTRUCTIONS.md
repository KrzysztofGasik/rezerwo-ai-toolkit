Do not change this file. It is the manually maintained brief for the generator.

Write exactly these content pages, in English, and no others:

- `/openwiki/quickstart.md`, titled "Quickstart".
- `/openwiki/architecture.md`, titled "Architecture": the `api/` and `web/` projects, their folders and packages, and how the frontends reach the API or the built-in sample data. Sources: `README.md`, `api/README.md`, `api/Rezerwo.sln`, `api/src/`, `web/package.json`, `web/apps/`, `web/packages/`.
- `/openwiki/api-endpoints.md`, titled "API endpoints": every HTTP route the API maps, with method, path, the file and handler that serve it, and the request and response types, each with its file path. Sources: `api/src/`.
- `/openwiki/data-model.md`, titled "Data model": the SQLite tables and columns, the matching C# types, and where the schema, migrations and seed data live. Sources: `api/db/`, `api/src/`, `api/tools/`, `setup.sh`.
- `/openwiki/tests.md`, titled "Tests": the test projects, fixtures such as `ApiFactory` and the test clock, the frontend tests, and the commands that run them. Sources: `api/tests/`, `web/vitest.config.ts`, `web/package.json`, `check.sh`.

Quickstart: include requirements and commands to set up (`./setup.sh all`), check (`./check.sh all`, without duplicating it) and run the project. For the API, show `dotnet run --project api/src/Rezerwo.Api` and `http://localhost:5078`. For the frontends, show their commands from `README.md`, ports 3000 and 3001, and the default mode. Leave frontend-to-API configuration in `README.md`. Use `README.md`, `setup.sh`, `check.sh` and the web package scripts as sources.

Under "Neighboring repositories" in the quickstart, name this repository (`rezerwo-app`) and `rezerwo-e2e` and `rezerwo-reports`, cloned side by side, without links. Do not answer the questions in REZ-101.

Rules for every page, including the map pages:
- Map pages say where things are: files, folders, routes, tables, tests and commands, with repository-relative paths. They do not explain business rules.
- Do not state the definition of a week, which bookings count toward any metric, how cancelled or pending bookings are treated, or which time zone is used for counting.
- Do not write the field names `bookings_in_week` or `bookings_this_week`, and do not answer, discuss or propose a solution to the task REZ-101 or any other ticket.
- Do not name or link `definicje.md` on any page.
- Do not create `/openwiki/AGENTS.md` or `/openwiki/CLAUDE.md` or copy instructions from the repository root into the wiki. Leave the index, log and metadata to the generator.
- Do not change any files other than these pages; the tool manages OPENWIKI blocks at the repository root. Do not read or describe `.env*`, `*.db`, production data or secrets. Use the plain hyphen `-`.
