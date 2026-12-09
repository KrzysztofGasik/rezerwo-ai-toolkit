using Dapper;
using Microsoft.Data.Sqlite;

namespace Rezerwo.Api.Infrastructure;

public static class SqliteExtensions
{
    public static async Task SeedAsync(this Db db, TimeProvider time)
    {
        await using var c = db.Open();
        if (await c.ExecuteScalarAsync<long>("SELECT COUNT(*) FROM offices") > 0)
            return;
        var now = time.GetUtcNow().UtcDateTime;
        await c.ExecuteAsync(
            "INSERT INTO cost_centers(id,code,name) VALUES "
                + "(1,'ENG','Engineering'),(2,'MKT','Marketing'),(3,'SAL','Sales'),(4,'OPS','Operations');"
        );
        await c.ExecuteAsync(
            "INSERT INTO offices(id,code,name,time_zone,opens_at,closes_at) VALUES "
                + "(1,'WAW','Warszawa','Europe/Warsaw','08:00','20:00'),"
                + "(2,'LIS','Lisboa','Europe/Lisbon','08:00','20:00');"
        );
        await c.ExecuteAsync(
            "INSERT INTO users(id,email,display_name,role,office_id,cost_center_id,last_active_at) "
                + "VALUES (1,'anna@rezerwo.example','Anna Kowalska','employee',1,1,@now),"
                + "(2,'piotr@rezerwo.example','Piotr Nowak','employee',1,2,@now),"
                + "(3,'marta@rezerwo.example','Marta Silva','employee',2,1,@now),"
                + "(4,'jan@rezerwo.example','Jan Zielinski','employee',1,3,@now),"
                + "(5,'ola@rezerwo.example','Ola Wisniewska','employee',1,1,@now),"
                + "(6,'ines@rezerwo.example','Ines Costa','employee',2,2,@now),"
                + "(7,'waw.manager@rezerwo.example','Manager Warszawa','office_manager',1,4,@now),"
                + "(8,'lis.manager@rezerwo.example','Manager Lisboa','office_manager',2,4,@now),"
                + "(9,'admin@rezerwo.example','Administrator','admin',1,4,@now),"
                + "(10,'stale.one@rezerwo.example','Stary Uzytkownik 1','employee',1,3,@old),"
                + "(11,'stale.two@rezerwo.example','Stary Uzytkownik 2','employee',1,2,@old),"
                + "(12,'zoe@rezerwo.example','Zoe Martin','employee',2,3,@now)",
            new { now, old = now.AddMonths(-13) }
        );
        var rooms = new[]
        {
            (1, 1, "Wisła", 12, 12000, "[\"projektor\",\"wideokonferencja\",\"tablica\"]", 1),
            (2, 1, "Odra", 8, 8000, "[\"wideokonferencja\",\"tablica\"]", 1),
            (3, 1, "Warta", 6, 6000, "[\"tablica\"]", 1),
            (4, 1, "Narew", 4, 4000, "[\"wideokonferencja\"]", 1),
            (5, 1, "Pilica", 2, 2000, "[]", 1),
            (6, 1, "Bzura", 6, 6000, "[\"tablica\"]", 0),
            (7, 2, "Tejo", 10, 10000, "[\"projektor\",\"wideokonferencja\"]", 1),
            (8, 2, "Douro", 6, 6000, "[\"tablica\"]", 1),
            (9, 2, "Sado", 4, 4000, "[\"wideokonferencja\"]", 1),
        };
        foreach (var r in rooms)
        {
            await c.ExecuteAsync(
                "INSERT INTO rooms(id,office_id,name,capacity,hourly_rate_minor,equipment,is_active) "
                    + "VALUES (@id,@officeId,@name,@capacity,@hourlyRateMinor,@equipment,@isActive)",
                new
                {
                    id = r.Item1,
                    officeId = r.Item2,
                    name = r.Item3,
                    capacity = r.Item4,
                    hourlyRateMinor = r.Item5,
                    equipment = r.Item6,
                    isActive = r.Item7,
                }
            );
        }
        var previousMonth = new DateTime(
            now.Year,
            now.Month,
            1,
            0,
            0,
            0,
            DateTimeKind.Utc
        ).AddMonths(-1);
        var bookingNumber = 0;
        var historicalBookings = db.IsProductionSeed ? 1976 : 56;
        for (var i = 0; i < historicalBookings; i++)
        {
            var day = previousMonth.AddDays(i / 4);
            var start = new DateTime(
                day.Year,
                day.Month,
                day.Day,
                9 + i % 4 * 2,
                0,
                0,
                DateTimeKind.Utc
            );
            var end = start.AddHours(1);
            var roomId = i % 4 + 1;
            var organizer = i % 6 + 1;
            var cc = organizer % 4 + 1;
            var status = i % 10 == 0 ? "cancelled" : "confirmed";
            await InsertBooking(
                c,
                roomId,
                organizer,
                cc,
                $"Spotkanie {++bookingNumber}",
                start,
                end,
                status,
                rooms[roomId - 1].Item5,
                status == "cancelled" && i % 20 == 0 ? rooms[roomId - 1].Item5 / 2 : 0
            );
        }
        for (var i = 0; i < 4; i++)
            await InsertBooking(
                c,
                6,
                1,
                2,
                $"MKT Bzura {i + 1}",
                previousMonth.AddDays(i + 16).AddHours(9),
                previousMonth.AddDays(i + 16).AddHours(10),
                "confirmed",
                6000,
                0
            );
        var upcomingBookings = db.IsProductionSeed ? 20 : 20;
        for (var i = 0; i < upcomingBookings; i++)
        {
            var day = now.Date.AddDays(1 + i / 4);
            var start = new DateTime(
                day.Year,
                day.Month,
                day.Day,
                9 + i % 4 * 2,
                0,
                0,
                DateTimeKind.Utc
            );
            var roomId = i % 5 + 1;
            await InsertBooking(
                c,
                roomId,
                i % 6 + 1,
                (i % 4) + 1,
                $"Nadchodzące spotkanie {++bookingNumber}",
                start,
                start.AddHours(1),
                "confirmed",
                rooms[roomId - 1].Item5,
                0
            );
        }
    }

    private static Task InsertBooking(
        SqliteConnection c,
        int room,
        int user,
        int cc,
        string title,
        DateTime start,
        DateTime end,
        string status,
        int cost,
        int fee
    ) =>
        c.ExecuteAsync(
            "INSERT INTO bookings(room_id,organizer_id,cost_center_id,title,attendees_count,"
                + "starts_at_utc,ends_at_utc,status,cost_minor,cancellation_fee_minor,"
                + "created_at_utc,cancelled_at_utc) VALUES(@room,@user,@cc,@title,1,@start,"
                + "@end,@status,@cost,@fee,@created,@cancelled)",
            new
            {
                room,
                user,
                cc,
                title,
                start,
                end,
                status,
                cost,
                fee,
                created = start.AddDays(-2),
                cancelled = status == "cancelled" ? start.AddHours(-1) : (DateTime?)null,
            }
        );
}
