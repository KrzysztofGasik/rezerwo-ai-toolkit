using NUnit.Framework;
using Rezerwo.Api.Pricing;

namespace Rezerwo.Api.Tests;

public class PricingTests
{
    [TestCase(30, 1)]
    [TestCase(60, 2)]
    [TestCase(120, 4)]
    public void ChargesStandardHalfHours(int minutes, int units)
    {
        var s = new PricingService();
        Assert.That(
            s.Calculate(
                100,
                DateTimeOffset.UnixEpoch,
                DateTimeOffset.UnixEpoch.AddMinutes(minutes)
            ),
            Is.EqualTo(units * 50)
        );
    }

}
