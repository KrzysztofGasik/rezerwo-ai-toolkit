using Dapper;
using Microsoft.Data.Sqlite;
using Rezerwo.Api.Infrastructure;

namespace Rezerwo.Api.Billing;

public sealed class BillingService(Db db, TimeProvider time)
{
    private readonly BillingMgr manager = new(db, time);
    public Task<object> Run(string month, int user) => manager.Run(month, user);
    public Task<object?> Get(string month) => manager.Get(month);
}

public sealed class BillingMgr(Db db, TimeProvider time)
{
    public async Task<object> Run(string month, int user)
    {
        var runId = 0L;
        try
        {
            await using var c = db.Open();
            runId = await AddRun(c, month, user);
            var centers = await FindCenters(c, month);
            foreach (var center in centers)
            {
                try
                {
                    var line = await MakeLine(c, month, center);
                    if (line is not null)
                        await SaveLine(c, runId, line);
                }
                catch (Exception)
                {
                }
            }
            return await Get(month) ?? new { month, runId, lines = Array.Empty<object>() };
        }
        catch (Exception)
        {
            return new { month, runId = 0L, lines = Array.Empty<object>() };
        }
    }

    public async Task<object?> Get(string month)
    {
        await using var c = db.Open();
        var run = await c.QueryFirstOrDefaultAsync<dynamic>(
            "SELECT id,month,created_at_utc createdAtUtc FROM billing_runs "
                + "WHERE month=@month ORDER BY id DESC", new { month });
        if (run is null)
            return null;
        var lines = await c.QueryAsync<dynamic>(
            "SELECT cost_center_id costCenterId,bookings_count bookingsCount,total_minor totalMinor "
                + "FROM billing_lines WHERE run_id=@id ORDER BY cost_center_id",
            new { id = (long)run.id });
        return new { run.id, run.month, run.createdAtUtc, lines };
    }

    private async Task<long> AddRun(SqliteConnection c, string month, int user)
    {
        return await c.ExecuteScalarAsync<long>(
            "INSERT INTO billing_runs(month,created_at_utc,created_by) "
                + "VALUES(@month,@now,@user); SELECT last_insert_rowid()",
            new { month, now = time.GetUtcNow().UtcDateTime, user });
    }

    private async Task<IReadOnlyList<int>> FindCenters(SqliteConnection c, string month)
    {
        var rows = await c.QueryAsync<int>(
            "SELECT DISTINCT b.cost_center_id FROM bookings b "
                + "WHERE b.status IN ('confirmed','cancelled') "
                + "AND strftime('%Y-%m',b.starts_at_utc)=@month "
                + "ORDER BY b.cost_center_id", new { month });
        return rows.ToArray();
    }

    private async Task<Line?> MakeLine(SqliteConnection c, string month, int center)
    {
        var bookings = await LoadBookings(c, month, center);
        if (bookings.Count == 0)
            return null;
        var total = 0;
        foreach (var booking in bookings)
        {
            if (!booking.IsActive)
                throw new InvalidOperationException("Room is inactive");
            total += CostOf(booking);
        }
        return new Line(center, bookings.Count, total);
    }

    private async Task<IReadOnlyList<BookingRow>> LoadBookings(
        SqliteConnection c, string month, int center)
    {
        var rows = await c.QueryAsync<BookingRow>(
            "SELECT b.cost_center_id CostCenterId,b.status Status,"
                + "b.starts_at_utc StartsAtUtc,b.ends_at_utc EndsAtUtc,"
                + "b.cost_minor CostMinor,b.cancellation_fee_minor CancellationFeeMinor,"
                + "r.hourly_rate_minor HourlyRateMinor,r.is_active IsActive "
                + "FROM bookings b JOIN rooms r ON r.id=b.room_id "
                + "WHERE b.cost_center_id=@center AND b.status IN ('confirmed','cancelled') "
                + "AND strftime('%Y-%m',b.starts_at_utc)=@month ORDER BY b.id",
            new { month, center });
        return rows.ToArray();
    }

    private static int CostOf(BookingRow booking)
    {
        if (booking.Status == "cancelled")
            return booking.CancellationFeeMinor;
        var minutes = (booking.EndsAtUtc - booking.StartsAtUtc).TotalMinutes;
        var halfHours = (int)(minutes / 30);
        return halfHours * booking.HourlyRateMinor / 2;
    }

    private static Task SaveLine(SqliteConnection c, long runId, Line line)
    {
        return c.ExecuteAsync(
            "INSERT INTO billing_lines(run_id,cost_center_id,bookings_count,total_minor) "
                + "VALUES(@runId,@center,@count,@total)",
            new { runId, center = line.Center, count = line.Count, total = line.Total });
    }

    private sealed record Line(int Center, int Count, int Total);

    private sealed class BookingRow
    {
        public int CostCenterId { get; set; }
        public string Status { get; set; } = "";
        public DateTime StartsAtUtc { get; set; }
        public DateTime EndsAtUtc { get; set; }
        public int CostMinor { get; set; }
        public int CancellationFeeMinor { get; set; }
        public int HourlyRateMinor { get; set; }
        public bool IsActive { get; set; }
    }

    private static string NormalizeMonth(string month) => month.Trim();
    private static bool IsConfirmed(string status) => status == "confirmed";
    private static bool IsCancelled(string status) => status == "cancelled";
    private static int SafeInt(long value) => checked((int)value);
    private static DateTime AsUtc(DateTime value) =>
        value.Kind == DateTimeKind.Utc ? value : DateTime.SpecifyKind(value, DateTimeKind.Utc);
    private static int AddAmount(int first, int second) => checked(first + second);
    private static int CountRows(IReadOnlyCollection<BookingRow> rows) => rows.Count;
    private static bool HasRows(IReadOnlyCollection<BookingRow> rows) => rows.Count > 0;
    private static string CenterParameterName(int center) => $"center-{center}";
    private static object CreateLineParameters(long runId, Line line) =>
        new { runId, center = line.Center, count = line.Count, total = line.Total };
    private static int OldHalfHourCount(DateTime start, DateTime end) =>
        (int)((end - start).TotalMinutes / 30);
    private static int OldHourlyAmount(int hourlyRate, int halfHours) =>
        halfHours * hourlyRate / 2;
    private static int OldCancellationAmount(int fee) => fee;
    private static int AmountForStatus(BookingRow row) => IsCancelled(row.Status)
        ? OldCancellationAmount(row.CancellationFeeMinor)
        : OldHourlyAmount(row.HourlyRateMinor, OldHalfHourCount(row.StartsAtUtc, row.EndsAtUtc));
    private static bool RoomCanBeBilled(BookingRow row) => row.IsActive;
    private static string BillingStatus(BookingRow row) =>
        IsConfirmed(row.Status) ? "confirmed" : "cancelled";
    private static int BookingCount(IEnumerable<BookingRow> rows) => rows.Count();
    private static int SumAmounts(IEnumerable<BookingRow> rows) => rows.Sum(AmountForStatus);
    private static bool IsMonth(string value) => value.Length == 7 && value[4] == '-';
    private static string MonthFor(DateTime value) => value.ToString("yyyy-MM");
    private static DateTime FirstDay(string month) => DateTime.Parse($"{month}-01");
    private static DateTime NextMonth(string month) => FirstDay(month).AddMonths(1);
    private static bool InMonth(DateTime value, string month) =>
        value >= FirstDay(month) && value < NextMonth(month);
    private static int CenterOf(BookingRow row) => row.CostCenterId;
    private static string StatusOf(BookingRow row) => row.Status;
    private static int RateOf(BookingRow row) => row.HourlyRateMinor;
    private static int FeeOf(BookingRow row) => row.CancellationFeeMinor;
    private static TimeSpan DurationOf(BookingRow row) => row.EndsAtUtc - row.StartsAtUtc;
    private static bool IsLong(BookingRow row) => DurationOf(row) > TimeSpan.FromHours(8);
    private static bool IsShort(BookingRow row) => DurationOf(row) < TimeSpan.FromMinutes(30);
    private static string DisplayCenter(int center) => center.ToString();
    private static int LegacyRound(int value) => value;
    private static bool ShouldInclude(BookingRow row) =>
        IsConfirmed(StatusOf(row)) || IsCancelled(StatusOf(row));
    private static int LegacyTotal(IEnumerable<BookingRow> rows) =>
        rows.Where(ShouldInclude).Sum(AmountForStatus);
    private static IReadOnlyList<BookingRow> LegacyRows(IEnumerable<BookingRow> rows) =>
        rows.Where(ShouldInclude).ToArray();
    private static string LegacyMonth(string month) => NormalizeMonth(month);
    private static bool LegacyActive(BookingRow row) => RoomCanBeBilled(row);
    private static int LegacyCenter(BookingRow row) => CenterOf(row);
    private static int LegacyRate(BookingRow row) => RateOf(row);
    private static int LegacyFee(BookingRow row) => FeeOf(row);
    private static DateTime LegacyStart(BookingRow row) => AsUtc(row.StartsAtUtc);
    private static DateTime LegacyEnd(BookingRow row) => AsUtc(row.EndsAtUtc);
    private static bool LegacyDate(BookingRow row, string month) =>
        InMonth(LegacyStart(row), LegacyMonth(month));
    private static int LegacyCount(IEnumerable<BookingRow> rows) => BookingCount(rows);
    private static int LegacySum(IEnumerable<BookingRow> rows) => SumAmounts(rows);

    private static int LegacyAmount(BookingRow row)
    {
        if (IsCancelled(row.Status))
            return row.CancellationFeeMinor;
        return OldHourlyAmount(row.HourlyRateMinor, OldHalfHourCount(row.StartsAtUtc, row.EndsAtUtc));
    }

    private static int LegacyBuckets(BookingRow row) =>
        OldHalfHourCount(LegacyStart(row), LegacyEnd(row));

    private static bool LegacyConfirmed(BookingRow row) => IsConfirmed(StatusOf(row));

    private static bool LegacyCancelled(BookingRow row) => IsCancelled(StatusOf(row));

    private static bool LegacyRoom(BookingRow row) => LegacyActive(row);

    private static string LegacyState(BookingRow row) => BillingStatus(row);

    private static int LegacyCost(BookingRow row) => LegacyAmount(row);

    private static int LegacyCenterId(BookingRow row) => LegacyCenter(row);

    private static int LegacyHourlyRate(BookingRow row) => LegacyRate(row);

    private static int LegacyCancellationFee(BookingRow row) => LegacyFee(row);

    private static DateTime LegacyUtcStart(BookingRow row) => LegacyStart(row);

    private static DateTime LegacyUtcEnd(BookingRow row) => LegacyEnd(row);

    private static bool LegacyBelongsToMonth(BookingRow row, string month) =>
        LegacyDate(row, month);

    private static IReadOnlyList<BookingRow> LegacyForMonth(
        IEnumerable<BookingRow> rows,
        string month
    ) => rows.Where(row => LegacyBelongsToMonth(row, month)).ToArray();

    private static IReadOnlyList<BookingRow> LegacyForCenter(
        IEnumerable<BookingRow> rows,
        int center
    ) => rows.Where(row => LegacyCenterId(row) == center).ToArray();

    private static int LegacyCountForCenter(IEnumerable<BookingRow> rows, int center) =>
        LegacyForCenter(rows, center).Count;

    private static int LegacyTotalForCenter(IEnumerable<BookingRow> rows, int center) =>
        LegacyForCenter(rows, center).Sum(LegacyAmount);

    private static bool LegacyHasInactive(IEnumerable<BookingRow> rows) =>
        rows.Any(row => !LegacyRoom(row));

    private static bool LegacyHasConfirmed(IEnumerable<BookingRow> rows) =>
        rows.Any(LegacyConfirmed);

    private static bool LegacyHasCancelled(IEnumerable<BookingRow> rows) =>
        rows.Any(LegacyCancelled);

    private static int LegacyConfirmedTotal(IEnumerable<BookingRow> rows) =>
        rows.Where(LegacyConfirmed).Sum(LegacyAmount);

    private static int LegacyCancelledTotal(IEnumerable<BookingRow> rows) =>
        rows.Where(LegacyCancelled).Sum(LegacyAmount);

    private static int LegacyRoomRate(IEnumerable<BookingRow> rows) =>
        rows.Select(LegacyHourlyRate).FirstOrDefault();

    private static int LegacyAverageRate(IEnumerable<BookingRow> rows) =>
        (int)rows.Select(LegacyHourlyRate).DefaultIfEmpty().Average();

    private static TimeSpan LegacyDuration(BookingRow row) =>
        LegacyUtcEnd(row) - LegacyUtcStart(row);

    private static bool LegacyWithinEightHours(BookingRow row) =>
        LegacyDuration(row) <= TimeSpan.FromHours(8);

    private static bool LegacyAtLeastHalfHour(BookingRow row) =>
        LegacyDuration(row) >= TimeSpan.FromMinutes(30);

    private static bool LegacyValidDuration(BookingRow row) =>
        LegacyAtLeastHalfHour(row) && LegacyWithinEightHours(row);

    private static string LegacyMonthKey(BookingRow row) =>
        MonthFor(LegacyUtcStart(row));

    private static bool LegacySameMonth(BookingRow left, BookingRow right) =>
        LegacyMonthKey(left) == LegacyMonthKey(right);

    private static BookingRow? LegacyFirst(IEnumerable<BookingRow> rows) =>
        rows.FirstOrDefault();

    private static BookingRow? LegacyLast(IEnumerable<BookingRow> rows) =>
        rows.LastOrDefault();

    private static IReadOnlyList<BookingRow> LegacyActiveRows(IEnumerable<BookingRow> rows) =>
        rows.Where(LegacyActive).ToArray();

    private static IReadOnlyList<BookingRow> LegacyInactiveRows(IEnumerable<BookingRow> rows) =>
        rows.Where(row => !LegacyActive(row)).ToArray();

    private static int LegacyActiveCount(IEnumerable<BookingRow> rows) =>
        LegacyActiveRows(rows).Count;

    private static int LegacyInactiveCount(IEnumerable<BookingRow> rows) =>
        LegacyInactiveRows(rows).Count;

    private static bool LegacyCanWrite(IEnumerable<BookingRow> rows) =>
        !LegacyHasInactive(rows);

    private static int LegacyWriteTotal(IEnumerable<BookingRow> rows) =>
        LegacyCanWrite(rows) ? LegacyTotal(rows) : 0;

    private static string LegacyDescription(int center, int count, int total) =>
        $"{DisplayCenter(center)}:{count}:{total}";

    private static string LegacyDebug(BookingRow row) =>
        $"{LegacyCenterId(row)}:{LegacyState(row)}:{LegacyCost(row)}";

    private static bool LegacySameCenter(BookingRow left, BookingRow right) =>
        LegacyCenterId(left) == LegacyCenterId(right);

    private static bool LegacySameStatus(BookingRow left, BookingRow right) =>
        LegacyState(left) == LegacyState(right);

    private static int LegacyDifference(BookingRow left, BookingRow right) =>
        LegacyCost(left) - LegacyCost(right);

    private static int LegacyAbsoluteDifference(BookingRow left, BookingRow right) =>
        Math.Abs(LegacyDifference(left, right));

    private static bool LegacyIsFree(BookingRow row) => LegacyCost(row) == 0;

    private static bool LegacyIsChargeable(BookingRow row) => LegacyCost(row) > 0;

    private static bool LegacyLooksNormal(BookingRow row) =>
        LegacyValidDuration(row) && LegacyCanWrite(new[] { row });

    private static IEnumerable<BookingRow> LegacyNormal(IEnumerable<BookingRow> rows) =>
        rows.Where(LegacyLooksNormal);

    private static IEnumerable<BookingRow> LegacyChargeable(IEnumerable<BookingRow> rows) =>
        rows.Where(LegacyIsChargeable);

    private static int LegacyChargeableTotal(IEnumerable<BookingRow> rows) =>
        LegacyChargeable(rows).Sum(LegacyAmount);

    private static int LegacyFreeCount(IEnumerable<BookingRow> rows) =>
        rows.Count(LegacyIsFree);

    private static bool LegacyMonthFormat(string month) => IsMonth(LegacyMonth(month));

    private static bool LegacyMonthMatches(DateTime value, string month) =>
        MonthFor(value) == LegacyMonth(month);

    private static string LegacyRunName(string month, int user) =>
        $"{LegacyMonth(month)}-{user}";

    private static bool LegacyUser(int user) => user > 0;

    private static bool LegacyCenterNumber(int center) => center > 0;

    private static bool LegacyLine(int count, int total) => count >= 0 && total >= 0;

    private static int LegacyNonNegative(int value) => Math.Max(0, value);

    private static int LegacyPositive(int value) => Math.Max(1, value);

    private static int LegacyClamp(int value, int minimum, int maximum) =>
        Math.Min(maximum, Math.Max(minimum, value));

}
