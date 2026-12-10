using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Dapper;
using Microsoft.Extensions.DependencyInjection;
using NUnit.Framework;
using Rezerwo.Api.Infrastructure;

namespace Rezerwo.Api.Tests;

[TestFixture]
public sealed class RoomWeeklyBookingsTests
{
    // ApiFactory clock: Tuesday 2026-12-01 09:00 UTC; the week is Mon 2026-11-30 – Mon 2026-12-07.
    private static readonly DateTimeOffset Day =
        DateTimeOffset.Parse("2026-12-01T00:00:00Z");

    private const int Wisla = 1;

    [Test]
    public async Task Booking_this_week_raises_room_count_by_one()
    {
        using var app = new ApiFactory();
        using var client = Client(app);
        var before = await WeeklyCounts(client);

        var response = await Create(client, Day.AddHours(10), Day.AddHours(11));

        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Created));
        Assert.That((await WeeklyCounts(client))[Wisla], Is.EqualTo(before[Wisla] + 1));
    }

    [Test]
    public async Task Cancelled_booking_is_not_counted()
    {
        using var app = new ApiFactory();
        using var client = Client(app);
        var before = await WeeklyCounts(client);
        var created = await Create(client, Day.AddHours(10), Day.AddHours(11));
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();

        var cancelled = await client.DeleteAsync($"/bookings/{id}");

        Assert.That(cancelled.StatusCode, Is.EqualTo(HttpStatusCode.NoContent));
        Assert.That((await WeeklyCounts(client))[Wisla], Is.EqualTo(before[Wisla]));
    }

    [Test]
    public async Task Booking_next_monday_is_not_counted()
    {
        using var app = new ApiFactory();
        using var client = Client(app);
        var before = await WeeklyCounts(client);

        var response = await Create(client, Day.AddDays(6).AddHours(10), Day.AddDays(6).AddHours(11));

        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.Created));
        Assert.That((await WeeklyCounts(client))[Wisla], Is.EqualTo(before[Wisla]));
    }

    [Test]
    public async Task Lisbon_rooms_without_bookings_return_zero()
    {
        using var app = new ApiFactory();
        using var client = Client(app);

        var rooms = await client.GetFromJsonAsync<JsonElement[]>("/rooms?officeId=2");

        Assert.That(rooms, Is.Not.Empty);
        Assert.That(
            rooms!.Select(r => r.GetProperty("bookings_this_week").GetInt32()),
            Is.All.EqualTo(0)
        );
    }

    // Warsaw week: [2026-11-29T23:00Z, 2026-12-06T23:00Z); Lisbon week: [2026-11-30T00:00Z, 2026-12-07T00:00Z).
    [TestCase(5, "2026-11-29T22:59:00Z", "2026-11-29T23:00:00Z", "2026-12-06T22:59:00Z", "2026-12-06T23:00:00Z", TestName = "Warsaw_week_bounds_follow_office_time_zone")]
    [TestCase(7, "2026-11-29T23:59:00Z", "2026-11-30T00:00:00Z", "2026-12-06T23:59:00Z", "2026-12-07T00:00:00Z", TestName = "Lisbon_week_bounds_follow_office_time_zone")]
    public async Task Week_starts_on_monday_midnight_in_office_time_zone_with_exclusive_end(
        int roomId,
        string beforeStart,
        string atStart,
        string beforeEnd,
        string atEnd
    )
    {
        using var app = new ApiFactory();
        using var client = Client(app);
        var before = await WeeklyCounts(client);

        foreach (var startsAt in new[] { beforeStart, atStart, beforeEnd, atEnd })
            await InsertBooking(app, roomId, DateTimeOffset.Parse(startsAt), "confirmed");

        Assert.That((await WeeklyCounts(client))[roomId], Is.EqualTo(before[roomId] + 2));
    }

    [Test]
    public async Task Week_with_dst_change_ends_at_local_monday_midnight()
    {
        using var app = new ApiFactory();
        // Wednesday before the switch to summer time on 2027-03-28: Warsaw week ends at 22:00Z, not 23:00Z.
        // FakeTimeProvider only moves forward, so the date is after the factory's 2026-12-01.
        app.Clock.SetUtcNow(DateTimeOffset.Parse("2027-03-24T12:00:00Z"));
        using var client = Client(app);
        var before = await WeeklyCounts(client);

        await InsertBooking(app, 5, DateTimeOffset.Parse("2027-03-28T21:59:00Z"), "confirmed");
        await InsertBooking(app, 5, DateTimeOffset.Parse("2027-03-28T22:00:00Z"), "confirmed");

        Assert.That((await WeeklyCounts(client))[5], Is.EqualTo(before[5] + 1));
    }

    [Test]
    public async Task Room_with_only_cancelled_bookings_this_week_returns_zero()
    {
        using var app = new ApiFactory();
        using var client = Client(app);
        const int douro = 8;

        await InsertBooking(app, douro, Day.AddDays(1).AddHours(10), "cancelled");
        await InsertBooking(app, douro, Day.AddDays(2).AddHours(10), "cancelled");

        Assert.That((await WeeklyCounts(client))[douro], Is.EqualTo(0));
    }

    // Inserts directly to reach boundaries that POST /bookings rejects (office hours, minimum notice).
    private static async Task InsertBooking(
        ApiFactory app,
        int roomId,
        DateTimeOffset startsAt,
        string status
    )
    {
        await using var c = app.Services.GetRequiredService<Db>().Open();
        await c.ExecuteAsync(
            "INSERT INTO bookings(room_id,organizer_id,cost_center_id,title,attendees_count,"
                + "starts_at_utc,ends_at_utc,status,cost_minor,cancellation_fee_minor,"
                + "created_at_utc,cancelled_at_utc) VALUES(@roomId,1,1,'Test',1,@start,@end,"
                + "@status,0,0,@start,@cancelled)",
            new
            {
                roomId,
                start = startsAt.UtcDateTime,
                end = startsAt.AddMinutes(30).UtcDateTime,
                status,
                cancelled = status == "cancelled" ? startsAt.UtcDateTime : (DateTime?)null,
            }
        );
    }

    private static HttpClient Client(ApiFactory app)
    {
        var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-User-Id", "1");
        return client;
    }

    private static async Task<Dictionary<int, int>> WeeklyCounts(HttpClient client)
    {
        var rooms = await client.GetFromJsonAsync<JsonElement[]>("/rooms");
        return rooms!.ToDictionary(
            r => r.GetProperty("id").GetInt32(),
            r => r.GetProperty("bookings_this_week").GetInt32()
        );
    }

    private static Task<HttpResponseMessage> Create(
        HttpClient client,
        DateTimeOffset startsAt,
        DateTimeOffset endsAt
    ) =>
        client.PostAsJsonAsync("/bookings", new
        {
            roomId = Wisla,
            title = "Spotkanie testowe",
            attendeesCount = 1,
            startsAtUtc = startsAt,
            endsAtUtc = endsAt,
        });
}
