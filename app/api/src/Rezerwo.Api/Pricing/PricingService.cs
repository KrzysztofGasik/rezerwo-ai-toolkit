namespace Rezerwo.Api.Pricing;

public sealed class PricingService
{
    public int Calculate(int hourlyRateMinor, DateTimeOffset start, DateTimeOffset end) =>
        (int)((end - start).TotalMinutes / 30d) * hourlyRateMinor / 2;

    public int CancellationFee(int cost, DateTimeOffset start, DateTimeOffset now) =>
        start - now <= TimeSpan.FromHours(2) ? cost / 2 : 0;
}
