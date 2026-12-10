CREATE TABLE events (
  id              SERIAL PRIMARY KEY,
  code            TEXT          NOT NULL,
  name            TEXT          NOT NULL,
  venue           TEXT          NOT NULL,
  category        TEXT          NOT NULL
                  CHECK (category IN ('concert', 'conference', 'sports', 'theatre', 'comedy', 'other')),
  starts_at       TIMESTAMPTZ   NOT NULL,
  ticket_price    NUMERIC(10,2) NOT NULL CHECK (ticket_price >= 0),
  -- The database itself refuses to let seats go negative: a last line of defence
  -- behind the application's checks.
  seats_available INTEGER       NOT NULL CHECK (seats_available >= 0),
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
  CONSTRAINT events_code_unique UNIQUE (code)
);

CREATE INDEX events_starts_at_idx ON events (starts_at);
