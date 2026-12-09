using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Rezerwo.Api.Billing;

[ApiController, Authorize(Roles = "admin"), Route("billing")]
public class BillingController(BillingMgr service) : ControllerBase
{
    [HttpPost("{month}/run")]
    public async Task<IActionResult> Run(string month)
    {
        return Ok(
            await service.Run(
                month,
                int.Parse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)!.Value)
            )
        );
    }

    [HttpGet("{month}")]
    public async Task<IActionResult> Get(string month)
    {
        var x = await service.Get(month);
        return x is null ? NotFound() : Ok(x);
    }
}
