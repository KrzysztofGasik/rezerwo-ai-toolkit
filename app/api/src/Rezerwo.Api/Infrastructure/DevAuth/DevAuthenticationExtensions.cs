using Microsoft.AspNetCore.Authentication;

namespace Rezerwo.Api.Infrastructure.DevAuth;

public static class DevAuthenticationExtensions
{
    public static IServiceCollection AddDevAuthentication(
        this IServiceCollection services,
        IWebHostEnvironment env
    )
    {
        if (!env.IsDevelopment() && !env.IsEnvironment("Testing"))
            throw new InvalidOperationException(
                "Development authentication is only available in Development or Testing."
            );
        services
            .AddAuthentication("DevHeader")
            .AddScheme<AuthenticationSchemeOptions, DevAuthenticationHandler>("DevHeader", _ =>
            { });
        services.AddAuthorization();
        return services;
    }
}
