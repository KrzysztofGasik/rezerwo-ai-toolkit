using Microsoft.Extensions.Time.Testing;
using NUnit.Framework;
using Rezerwo.Api.Pricing;

namespace Rezerwo.Api.Tests;

[TestFixture]
public sealed class BusinessRulesTests
{
    [Test]
    public void Cost_is_charged_for_complete_half_hour_buckets() =>
        Assert.That(
            new PricingService().Calculate(
                12000,
                DateTimeOffset.Parse("2030-01-01T10:00:00Z"),
                DateTimeOffset.Parse("2030-01-01T11:00:00Z")
            ),
            Is.EqualTo(12000)
        );

    [Test]
    public void Cancellation_within_two_hours_has_half_fee()
    {
        var clock = new FakeTimeProvider(DateTimeOffset.Parse("2030-01-01T10:00:00Z"));
        var start = clock.GetUtcNow().AddHours(2);
        Assert.That(
            new PricingService().CancellationFee(1000, start, clock.GetUtcNow()),
            Is.EqualTo(500)
        );
    }

    [Test]
    public void Cancellation_earlier_than_two_hours_is_free()
    {
        var clock = new FakeTimeProvider(DateTimeOffset.Parse("2030-01-01T10:00:00Z"));
        Assert.That(
            new PricingService().CancellationFee(
                1000,
                clock.GetUtcNow().AddHours(2).AddMinutes(1),
                clock.GetUtcNow()
            ),
            Is.Zero
        );
    }
}
