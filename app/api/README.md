# Rezerwo API

## Running the API

```bash
dotnet restore api/Rezerwo.sln
dotnet build api/Rezerwo.sln
dotnet test api/Rezerwo.sln
dotnet run --project api/src/Rezerwo.Api
```

In the Development environment, the service uses the `X-User-Id` header as a simple demo mechanism. The SQLite database and migrations are prepared at startup.
