using Dapper;
using Microsoft.AspNetCore.Mvc;
using Rezerwo.Api.Infrastructure;
using Rezerwo.Api.Rooms;

namespace Rezerwo.Api;

[ApiController, Route("offices")]
public class OfficesController(Db db) : ControllerBase
{
    [HttpGet]
    public async Task<IEnumerable<Office>> List()
    {
        await using var c = db.Open();
        return await c.QueryAsync<Office>(
            "SELECT id,code,name,time_zone,opens_at,closes_at FROM offices"
        );
    }
}
