using Dapper;
using Rezerwo.Api.Infrastructure;

namespace Rezerwo.Api.Maintenance;

public sealed class MaintenanceService(Db db, TimeProvider time)
{
    public async Task<int> Anonymize()
    {
        await using var c = db.Open();
        var now = time.GetUtcNow().UtcDateTime;
        return await c.ExecuteAsync(
            "UPDATE users SET email='anonymous+'||id||'@rezerwo.example',"
                + "display_name='Anonymous',anonymized_at=@now "
                + "WHERE anonymized_at IS NULL AND last_active_at < @cutoff",
            new { now, cutoff = now.AddMonths(-12) }
        );
    }
}
