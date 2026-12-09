using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Rezerwo.Api.Maintenance;

[ApiController, Authorize(Roles = "admin"), Route("maintenance")]
public class MaintenanceController(MaintenanceService service) : ControllerBase
{
    [HttpPost("anonymize")]
    public async Task<IActionResult> Anonymize()
    {
        return Ok(new { anonymized = await service.Anonymize() });
    }
}
