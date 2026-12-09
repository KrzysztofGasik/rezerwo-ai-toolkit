using System.Security.Claims;
using System.Text.Encodings.Web;
using Dapper;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Rezerwo.Api.Infrastructure.DevAuth;

public sealed class DevAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    Rezerwo.Api.Infrastructure.Db db
) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (
            !Request.Headers.TryGetValue("X-User-Id", out var value)
            || !int.TryParse(value, out var id)
        )
            return AuthenticateResult.Fail("Authentication required");
        await using var c = db.Open();
        var row = await c.QuerySingleOrDefaultAsync<UserRow>(
            "SELECT id,display_name,role,office_id FROM users WHERE id=@id",
            new { id }
        );
        return row is null
            ? AuthenticateResult.Fail("Unknown user")
            : AuthenticateResult.Success(
                new AuthenticationTicket(
                    new ClaimsPrincipal(
                        new ClaimsIdentity(
                            new[]
                            {
                                new Claim(ClaimTypes.NameIdentifier, row.id.ToString()),
                                new Claim(ClaimTypes.Name, row.display_name),
                                new Claim(ClaimTypes.Role, row.role),
                                new Claim("office_id", row.office_id.ToString()),
                            },
                            Scheme.Name
                        )
                    ),
                    Scheme.Name
                )
            );
    }

    private sealed record UserRow(long id, string display_name, string role, long office_id);
}
