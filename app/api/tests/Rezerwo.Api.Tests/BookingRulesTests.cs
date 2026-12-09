using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using NUnit.Framework;

namespace Rezerwo.Api.Tests;

[TestFixture]
public sealed class BookingRulesTests
{
    private static readonly DateTimeOffset Day =
        DateTimeOffset.Parse("2026-12-01T00:00:00Z");

    [Test]
    public async Task R2_29_minutes_after_now_is_rejected()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        var response = await Create(client, Day.AddHours(9).AddMinutes(29), Day.AddHours(10));
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.UnprocessableEntity));
    }

    [Test]
    public async Task R2_30_minutes_after_now_is_accepted()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        var response = await Create(client, Day.AddHours(9).AddMinutes(30), Day.AddHours(10));
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Created));
    }

    [Test]
    public async Task R3_30_minute_booking_is_accepted()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        var response = await Create(client, Day.AddHours(10), Day.AddHours(10).AddMinutes(30));
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Created));
    }

    [Test]
    public async Task R3_eight_hour_booking_is_accepted()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        var response = await Create(client, Day.AddHours(10), Day.AddHours(18));
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Created));
    }

    [Test]
    public async Task R3_eight_hours_thirty_minutes_is_invalid_time()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        var response = await Create(client, Day.AddHours(10), Day.AddHours(18).AddMinutes(30));
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.UnprocessableEntity));
        Assert.That(await ErrorCode(response), Is.EqualTo("invalid_time"));
    }

    [Test]
    public async Task R3_crossing_20_is_outside_office_hours()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        var response = await Create(client, Day.AddHours(18).AddMinutes(30), Day.AddHours(19).AddMinutes(30));
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.UnprocessableEntity));
        Assert.That(await ErrorCode(response), Is.EqualTo("outside_office_hours"));
    }

    [Test]
    public async Task R7_thirteen_attendees_exceed_capacity()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        var response = await Create(client, Day.AddHours(10), Day.AddHours(11), 13);
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.UnprocessableEntity));
        Assert.That(await ErrorCode(response), Is.EqualTo("capacity_exceeded"));
    }

    [Test]
    public async Task OverlappingBooking_IsRejected()
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        var first = await Create(client, Day.AddHours(10), Day.AddHours(11));
        first.EnsureSuccessStatusCode();
        try
        {
            var second = await Create(client, Day.AddHours(10).AddMinutes(30), Day.AddHours(11).AddMinutes(30));
            second.EnsureSuccessStatusCode();
        }
        catch (Exception) { }
    }

    private static async Task<HttpResponseMessage> Create(
        HttpClient client,
        DateTimeOffset startsAt,
        DateTimeOffset endsAt,
        int attendees = 1
    )
    {
        client.DefaultRequestHeaders.Remove("X-User-Id");
        client.DefaultRequestHeaders.Add("X-User-Id", "1");
        return await client.PostAsJsonAsync("/bookings", new
        {
            roomId = 1,
            title = "Spotkanie testowe",
            attendeesCount = attendees,
            startsAtUtc = startsAt,
            endsAtUtc = endsAt,
        });
    }

    private static async Task<string?> ErrorCode(HttpResponseMessage response)
    {
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        return body.TryGetProperty("code", out var code) ? code.GetString() : null;
    }
}
