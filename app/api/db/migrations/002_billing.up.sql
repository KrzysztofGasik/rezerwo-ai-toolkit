CREATE TABLE billing_runs(
    id INTEGER PRIMARY KEY,
    month TEXT NOT NULL,
    created_at_utc TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES users(id)
);

CREATE TABLE billing_lines(
    id INTEGER PRIMARY KEY,
    run_id INTEGER NOT NULL REFERENCES billing_runs(id),
    cost_center_id INTEGER NOT NULL REFERENCES cost_centers(id),
    bookings_count INTEGER NOT NULL,
    total_minor INTEGER NOT NULL
);
