using Dapper;
using Rezerwo.Api.Infrastructure;

namespace Rezerwo.Api.Access;

public sealed class AccessService(Db db)
{
    public async Task<bool> CanManageBooking(
        int bookingId,
        int userId,
        string role,
        int? officeId = null
    )
    {
        if (role == "admin")
            return true;

        await using var connection = db.Open();
        return await connection.ExecuteScalarAsync<long>(
                "SELECT COUNT(*) FROM bookings b JOIN rooms r ON r.id=b.room_id "
                    + "WHERE b.id=@bookingId AND (b.organizer_id=@userId "
                    + "OR (@role='office_manager' AND r.office_id=@officeId))",
                new { bookingId, userId, role, officeId }
            ) > 0;
    }

    public async Task<bool> CanViewDetails(
        int bookingId,
        int userId,
        string role,
        int? officeId = null
    ) => await CanManageBooking(bookingId, userId, role, officeId);
}
