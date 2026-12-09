using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using NUnit.Framework;

namespace Rezerwo.Api.Tests;

[TestFixture]
public sealed class HttpSmokeTests
{
    [Test]
    public async Task Seeded_http_endpoints_do_not_return_server_errors()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        foreach (var path in new[] { "/offices", "/rooms", "/bookings?mine=true" })
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, path);
            request.Headers.Add("X-User-Id", "1");
            using var response = await client.SendAsync(request);
            Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.OK), path);
        }
    }

    [TestCase("2026-01-15")]
    [TestCase("2026-07-15")]
    public async Task Lisbon_room_availability_resolves_office_time_zone(string date)
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-User-Id", "1");

        var offices = await client.GetStringAsync("/offices");
        Assert.That(offices, Does.Contain("Europe/Lisbon"));

        var rooms = await client.GetFromJsonAsync<JsonElement[]>("/rooms?officeId=2");
        var tejo = rooms!.Single(room => room.GetProperty("name").GetString() == "Tejo");

        using var response = await client.GetAsync(
            $"/rooms/{tejo.GetProperty("id").GetInt32()}/availability?date={date}"
        );
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.OK));
    }
}
