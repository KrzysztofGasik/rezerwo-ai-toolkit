namespace Rezerwo.Api.Bookings;

public sealed record CreateBookingRequest(
    int roomId,
    string title,
    int attendeesCount,
    DateTimeOffset startsAtUtc,
    DateTimeOffset endsAtUtc
);

public sealed record UpdateBookingRequest(
    string? title,
    int? attendeesCount,
    DateTimeOffset? startsAtUtc,
    DateTimeOffset? endsAtUtc
);

public sealed record Booking(
    int id,
    int room_id,
    int organizer_id,
    int cost_center_id,
    string title,
    int attendees_count,
    DateTimeOffset starts_at_utc,
    DateTimeOffset ends_at_utc,
    string status,
    int cost_minor,
    int cancellation_fee_minor,
    DateTimeOffset created_at_utc,
    DateTimeOffset? cancelled_at_utc
);
