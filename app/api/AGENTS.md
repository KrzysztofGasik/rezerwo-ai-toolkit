# API rules

The API is an ASP.NET Core Web API with Dapper and SQLite.

- Run commands from `app/` and check the scope of changes.
- Inject domain time through `TimeProvider`; tests use a test clock.
- Transmit timestamps as ISO 8601 UTC.
- Store amounts in grosz, without floating-point numbers.
- Every migration has an `.up.sql` and a `.down.sql` file.
- Return HTTP errors as ProblemDetails with a domain code.
- Respect the authorization boundaries for organizers, offices and administrators.
- A query or contract change requires an HTTP test or a justification.
- Do not change the billing module (`Billing`) without tests describing its current behavior.
- The `X-User-Id` header is a local sign-in stand-in and is out of scope for changes.
- Do not read environment files or local databases.
- Before handing off, run `./check.sh api` if the SDK is available.
