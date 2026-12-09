using System.Net;
using System.Net.Http.Json;
using NUnit.Framework;

namespace Rezerwo.Api.Tests;

[TestFixture]
public sealed class BookingAccessTests
{
    [TestCase("1", HttpStatusCode.NoContent)]
    [TestCase("2", HttpStatusCode.Forbidden)]
    [TestCase("7", HttpStatusCode.NoContent)]
    [TestCase("9", HttpStatusCode.NoContent)]
    public async Task Future_booking_delete_uses_expected_access(string userId, HttpStatusCode expected)
    {
        using var app = new ApiFactory();
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-User-Id", "1");
        var create = await client.PostAsJsonAsync("/bookings", new
        {
            roomId = 1,
            title = "Rezerwacja do anulowania",
            attendeesCount = 1,
            startsAtUtc = "2026-12-15T10:00:00Z",
            endsAtUtc = "2026-12-15T11:00:00Z",
        });
        create.EnsureSuccessStatusCode();
        var booking = await create.Content.ReadFromJsonAsync<BookingResponse>();

        client.DefaultRequestHeaders.Remove("X-User-Id");
        client.DefaultRequestHeaders.Add("X-User-Id", userId);
        var response = await client.DeleteAsync($"/bookings/{booking!.Id}");
        Assert.That(response.StatusCode, Is.EqualTo(expected));
    }

    private sealed record BookingResponse(int Id);
}
