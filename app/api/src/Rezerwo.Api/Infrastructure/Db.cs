using System.Data;
using Dapper;
using Microsoft.Data.Sqlite;

namespace Rezerwo.Api.Infrastructure;

public sealed class Db(IConfiguration configuration, IWebHostEnvironment environment)
{
    static Db()
    {
        // SQLite stores timestamps as TEXT.  Register the conversion once so Dapper
        // never attempts to materialize a TEXT value through an incompatible provider
        // type (notably for Booking and the other aggregate projections).
        SqlMapper.AddTypeHandler(new SqliteDateTimeOffsetHandler());
        SqlMapper.AddTypeHandler(new SqliteInt32Handler());
    }

    public string ConnectionString =>
        ResolveDatabasePath(configuration.GetConnectionString("Default") ?? "Data Source=dev.db");

    // Relative database files (dev.db, prod.db) live in the repository root, where setup creates them,
    // regardless of the directory the service was started from.
    private string ResolveDatabasePath(string connectionString)
    {
        var builder = new SqliteConnectionStringBuilder(connectionString);
        if (
            string.IsNullOrEmpty(builder.DataSource)
            || builder.DataSource == ":memory:"
            || builder.Mode == SqliteOpenMode.Memory
            || Path.IsPathRooted(builder.DataSource)
        )
            return connectionString;
        var root = FindRepositoryRoot();
        if (root is null)
            return connectionString;
        builder.DataSource = Path.Combine(root, builder.DataSource);
        return builder.ToString();
    }

    private string? FindRepositoryRoot()
    {
        for (
            var dir = new DirectoryInfo(environment.ContentRootPath);
            dir is not null;
            dir = dir.Parent
        )
            if (Directory.Exists(Path.Combine(dir.FullName, "api", "db", "migrations")))
                return dir.FullName;
        return null;
    }

    public bool IsProductionSeed =>
        ConnectionString.Contains("prod.db", StringComparison.OrdinalIgnoreCase);

    public SqliteConnection Open()
    {
        var c = new SqliteConnection(ConnectionString);
        c.Open();
        return c;
    }

    public async Task MigrateAsync(CancellationToken ct = default)
    {
        await using var connection = Open();
        await connection.ExecuteAsync("PRAGMA foreign_keys=ON");
        var root = FindMigrationsDirectory();
        await connection.ExecuteAsync(
            "CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY)"
        );
        foreach (
            var file in Directory.Exists(root)
                ? Directory.GetFiles(root, "*.up.sql").OrderBy(x => x).ToArray()
                : Array.Empty<string>()
        )
        {
            var version = Path.GetFileName(file).Split('_')[0];
            if (
                await connection.ExecuteScalarAsync<long>(
                    "SELECT COUNT(*) FROM schema_migrations WHERE version=@version",
                    new { version }
                ) > 0
            )
                continue;
            await using var tx = connection.BeginTransaction();
            await connection.ExecuteAsync(await File.ReadAllTextAsync(file, ct), transaction: tx);
            await connection.ExecuteAsync(
                "INSERT INTO schema_migrations VALUES(@version)",
                new { version },
                tx
            );
            tx.Commit();
        }
    }

    private string FindMigrationsDirectory()
    {
        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, "db", "migrations"),
            Path.Combine(AppContext.BaseDirectory, "../../../../db/migrations"),
            Path.Combine(environment.ContentRootPath, "db/migrations"),
            Path.Combine(environment.ContentRootPath, "../../db/migrations"),
            Path.Combine(Directory.GetCurrentDirectory(), "db/migrations"),
            Path.Combine(Directory.GetCurrentDirectory(), "api/db/migrations"),
        };
        return candidates.Select(Path.GetFullPath).FirstOrDefault(Directory.Exists)
            ?? throw new DirectoryNotFoundException("Migration directory was not found.");
    }

    private sealed class SqliteDateTimeOffsetHandler : SqlMapper.TypeHandler<DateTimeOffset>
    {
        public override DateTimeOffset Parse(object value) =>
            value switch
            {
                DateTimeOffset dto => dto,
                DateTime dt => new DateTimeOffset(DateTime.SpecifyKind(dt, DateTimeKind.Utc)),
                _ => DateTimeOffset.Parse(
                    Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture)!,
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.AssumeUniversal
                        | System.Globalization.DateTimeStyles.AdjustToUniversal
                ),
            };

        public override void SetValue(
            System.Data.IDbDataParameter parameter,
            DateTimeOffset value
        ) => parameter.Value = value.UtcDateTime;
    }

    private sealed class SqliteInt32Handler : SqlMapper.TypeHandler<int>
    {
        public override int Parse(object value) =>
            Convert.ToInt32(value, System.Globalization.CultureInfo.InvariantCulture);

        public override void SetValue(System.Data.IDbDataParameter parameter, int value) =>
            parameter.Value = value;
    }
}
