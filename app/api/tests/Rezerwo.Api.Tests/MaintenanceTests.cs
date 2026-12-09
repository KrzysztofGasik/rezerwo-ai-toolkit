using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using NUnit.Framework;

namespace Rezerwo.Api.Tests;

[TestFixture]
public sealed class MaintenanceTests
{
    [Test]
    public async Task Anonymize_updates_only_users_inactive_for_twelve_months()
    {
        using var app = new MaintenanceFactory();
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-User-Id", "9");
        using var response = await client.PostAsync("/maintenance/anonymize", null);
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.OK));
        var body = await response.Content.ReadFromJsonAsync<AnonymizeResult>();
        Assert.That(body!.Anonymized, Is.EqualTo(2));
    }

    private sealed record AnonymizeResult(int Anonymized);

    private sealed class MaintenanceFactory : WebApplicationFactory<Program>
    {
        private readonly string database = Path.Combine(
            Path.GetTempPath(), $"rezerwo-maintenance-{Guid.NewGuid():N}.db"
        );

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:Default", $"Data Source={database}");
        }

        protected override void Dispose(bool disposing)
        {
            base.Dispose(disposing);
            Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
            if (File.Exists(database))
                File.Delete(database);
        }
    }
}
