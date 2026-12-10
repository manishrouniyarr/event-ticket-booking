CREATE TABLE bookings (
  id           SERIAL PRIMARY KEY,
  user_id      INTEGER       NOT NULL REFERENCES users (id),
  -- RESTRICT: an event that has bookings cannot be deleted, so booking history is never lost.
  event_id     INTEGER       NOT NULL REFERENCES events (id) ON DELETE RESTRICT,
  tickets      INTEGER       NOT NULL CHECK (tickets >= 1),
  -- Snapshot of ticket_price * tickets at booking time; later price changes do not touch it.
  total_price  NUMERIC(12,2) NOT NULL CHECK (total_price >= 0),
  status       TEXT          NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  booked_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
  cancelled_at TIMESTAMPTZ
);

CREATE INDEX bookings_user_id_idx ON bookings (user_id);
CREATE INDEX bookings_event_id_idx ON bookings (event_id);
