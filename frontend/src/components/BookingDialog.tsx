import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import type { Booking, EventItem } from '../api/types';
import { formatDateTime, formatPrice, ticketsLabel } from '../lib/format';
import { Dialog } from './Dialog';
import { Alert, Button } from './ui';

interface BookingDialogProps {
  event: EventItem;
  book: (eventId: number, tickets: number) => Promise<Booking>;
  onBooked: () => void;
  onClose: () => void;
}

/** Lets the user pick how many tickets to book and confirms the booking. */
export function BookingDialog({ event, book, onBooked, onClose }: BookingDialogProps) {
  const max = event.seatsAvailable;
  const [raw, setRaw] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState<Booking | null>(null);

  const tickets = Number(raw);
  const valid = Number.isInteger(tickets) && tickets >= 1;
  const shown = valid ? tickets : 1;
  const step = (delta: number) => setRaw(String(Math.min(max, Math.max(1, shown + delta))));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!valid) return setError('Choose a whole number of tickets, at least 1.');
    if (tickets > max) return setError(`Only ${max} seat${max === 1 ? ' is' : 's are'} left.`);
    setBusy(true);
    try {
      setBooked(await book(event.id, tickets));
      onBooked();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Booking failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (booked) {
    return (
      <Dialog title="You're booked" onClose={onClose}>
        <p className="text-muted">
          {ticketsLabel(booked.tickets)} for <strong className="text-ink">{event.name}</strong> on{' '}
          {formatDateTime(event.startsAt)}. Booking total {formatPrice(booked.totalPrice)}.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Link
            to="/bookings"
            className="inline-flex items-center rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-ink-soft"
          >
            View my bookings
          </Link>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={`Book ${event.name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <p className="text-sm text-muted">
          {formatDateTime(event.startsAt)} at {event.venue}
        </p>

        <div className="flex items-center justify-between gap-4 rounded-xl bg-canvas p-4">
          <div>
            <label htmlFor="tickets" className="font-medium">
              Number of tickets
            </label>
            <p className="text-sm text-muted">{formatPrice(event.ticketPrice)} each</p>
          </div>
          <div className="flex items-center gap-2">
            <StepButton label="Remove a ticket" onClick={() => step(-1)} disabled={shown <= 1}>
              −
            </StepButton>
            <input
              id="tickets"
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              step={1}
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              className="w-16 rounded-lg border border-line bg-paper py-2 text-center text-lg font-bold focus:border-ink focus:outline-none"
            />
            <StepButton label="Add a ticket" onClick={() => step(1)} disabled={shown >= max}>
              +
            </StepButton>
          </div>
        </div>

        <div className="flex items-baseline justify-between">
          <span className="text-muted">Total</span>
          <span className="text-2xl font-bold" data-testid="booking-total">
            {formatPrice(event.ticketPrice * shown)}
          </span>
        </div>

        {error && <Alert>{error}</Alert>}

        <Button type="submit" busy={busy} className="w-full py-3 text-base">
          Book {ticketsLabel(shown)}
        </Button>
      </form>
    </Dialog>
  );
}

function StepButton(props: { label: string; onClick: () => void; disabled: boolean; children: string }) {
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={props.onClick}
      disabled={props.disabled}
      className="size-10 rounded-lg bg-paper text-xl font-bold ring-1 ring-line hover:ring-ink/40 disabled:cursor-not-allowed disabled:text-line"
    >
      {props.children}
    </button>
  );
}
