using System.Text.Json;
using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Rezerwo.Api.Infrastructure;

namespace Rezerwo.Api.Rooms;

[ApiController, Route("rooms")]
public class RoomsController(Db db, TimeProvider time) : ControllerBase
{
    [HttpGet]
    public async Task<IEnumerable<Room>> List(
        [FromQuery] int? officeId,
        [FromQuery] string? equipment
    )
    {
        await using var c = db.Open();
        var rows = await c.QueryAsync<RoomRow>(
            "SELECT id,office_id,name,capacity,hourly_rate_minor,equipment,is_active "
                + "FROM rooms WHERE (@officeId IS NULL OR office_id=@officeId) AND is_active=1",
            new { officeId }
        );
        var rooms = rows.Select(r => new
            {
                r,
                Equipment = JsonSerializer.Deserialize<string[]>(r.equipment ?? "[]")
                    ?? Array.Empty<string>(),
            })
            .Where(r =>
                equipment is null
                || r.Equipment.Contains(equipment, StringComparer.OrdinalIgnoreCase)
            )
            .ToList();
        var weeklyCounts = await WeeklyBookingCounts(
            c,
            rooms.Select(r => (r.r.id, r.r.office_id)).ToList()
        );
        return rooms.Select(r => new Room(
            r.r.id,
            r.r.office_id,
            r.r.name,
            r.r.capacity,
            r.r.hourly_rate_minor,
            r.Equipment.Length > 0 ? r.Equipment : null,
            r.r.is_active != 0,
            weeklyCounts.GetValueOrDefault(r.r.id)
        ));
    }

    /// <summary>
    /// Confirmed bookings per room that start in the current week (Monday 00:00 to the next
    /// Monday 00:00) in the time zone of the room's office.
    /// </summary>
    private async Task<Dictionary<int, int>> WeeklyBookingCounts(
        System.Data.Common.DbConnection c,
        IReadOnlyCollection<(int id, int office_id)> rooms
    )
    {
        var counts = new Dictionary<int, int>();
        foreach (var office in rooms.GroupBy(r => r.office_id))
        {
            var zoneId = await c.ExecuteScalarAsync<string>(
                "SELECT time_zone FROM offices WHERE id=@id",
                new { id = office.Key }
            );
            if (zoneId is null)
                continue;
            var (start, end) = CurrentWeekUtc(TimeZoneInfo.FindSystemTimeZoneById(zoneId));
            var rows = await c.QueryAsync<(long roomId, long count)>(
                "SELECT room_id, COUNT(*) FROM bookings WHERE status='confirmed' "
                    + "AND starts_at_utc >= @start AND starts_at_utc < @end "
                    + "AND room_id IN @rooms GROUP BY room_id",
                new
                {
                    start,
                    end,
                    rooms = office.Select(r => r.id),
                }
            );
            foreach (var row in rows)
                counts[(int)row.roomId] = (int)row.count;
        }
        return counts;
    }

    private (DateTime start, DateTime end) CurrentWeekUtc(TimeZoneInfo zone)
    {
        var localToday = TimeZoneInfo.ConvertTime(time.GetUtcNow(), zone).Date;
        var daysSinceMonday = ((int)localToday.DayOfWeek + 6) % 7;
        var localMonday = DateTime.SpecifyKind(
            localToday.AddDays(-daysSinceMonday),
            DateTimeKind.Unspecified
        );
        return (
            TimeZoneInfo.ConvertTimeToUtc(localMonday, zone),
            TimeZoneInfo.ConvertTimeToUtc(localMonday.AddDays(7), zone)
        );
    }

    [HttpGet("{id:int}/availability")]
    public async Task<IActionResult> Availability(int id, [FromQuery] DateOnly date)
    {
        await using var c = db.Open();
        var zoneId = await c.ExecuteScalarAsync<string>(
            "SELECT o.time_zone FROM rooms r JOIN offices o ON o.id=r.office_id WHERE r.id=@id",
            new { id }
        );
        if (zoneId is null)
            return new NotFoundResult();
        var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);
        var localStart = new DateTimeOffset(
            date.ToDateTime(TimeOnly.MinValue),
            zone.GetUtcOffset(date.ToDateTime(TimeOnly.MinValue))
        ).ToUniversalTime();
        var localEnd = localStart.AddDays(1);
        var rows = await c.QueryAsync<object>(
            "SELECT starts_at_utc startsAtUtc,ends_at_utc endsAtUtc FROM bookings "
                + "WHERE room_id=@id AND status='confirmed' AND starts_at_utc < @end "
                + "AND ends_at_utc > @start ORDER BY starts_at_utc",
            new
            {
                id,
                start = localStart.UtcDateTime,
                end = localEnd.UtcDateTime,
            }
        );
        return Ok(rows);
    }
}

file sealed record RoomRow(
    int id,
    int office_id,
    string name,
    int capacity,
    int hourly_rate_minor,
    string? equipment,
    int is_active
);
