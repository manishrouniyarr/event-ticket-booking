import type { ReactNode } from 'react';
import type { Category, EventItem } from '../api/types';
import { dayOfMonth, formatDay, formatPrice, formatTime, monthShort, seatsLabel } from '../lib/format';

/** Each category gets a colour dot so a list of tickets is easy to scan. */
export const categoryColor: Record<Category, string> = {
  concert: '#d9468f',
  conference: '#2f6fde',
  sports: '#0f7b5f',
  theatre: '#8a4fd8',
  comedy: '#e0861b',
  other: '#5b6478',
};

export function CategoryTag({ category }: { category: Category }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium capitalize text-muted">
      <span className="size-2 rounded-full" style={{ background: categoryColor[category] }} aria-hidden />
      {category}
    </span>
  );
}

interface TicketCardProps {
  event: EventItem;
  /** Right-hand stub content: price, seats, actions. */
  stub: ReactNode;
  /** Optional overlay, e.g. a CANCELLED stamp. */
  children?: ReactNode;
}

/** The app's signature element: an event drawn as a perforated ticket. */
export function TicketCard({ event, stub, children }: TicketCardProps) {
  return (
    <article className="ticket" aria-label={event.name}>
      <div className="flex gap-5 p-5">
        <div
          className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-canvas py-2 leading-none"
          aria-hidden
        >
          <span className="text-2xl font-bold">{dayOfMonth(event.startsAt)}</span>
          <span className="mt-1 text-xs font-semibold text-muted">{monthShort(event.startsAt)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <CategoryTag category={event.category} />
          <h3 className="mt-1 text-lg font-bold leading-snug text-balance">{event.name}</h3>
          <p className="mt-1 truncate text-sm text-muted" title={event.venue}>
            {event.venue}
          </p>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-sm text-ink-soft">
            <time dateTime={event.startsAt} className="whitespace-nowrap">
              {formatDay(event.startsAt)}, {formatTime(event.startsAt)}
            </time>
            <span className="text-xs text-muted">#{event.code}</span>
          </p>
        </div>
      </div>
      <div className="ticket-stub relative flex items-center justify-between gap-3 px-5 py-3 sm:flex-col sm:items-stretch sm:justify-center sm:py-5">
        {stub}
      </div>
      {children}
    </article>
  );
}

export function PriceAndSeats({ event }: { event: EventItem }) {
  return (
    <div className="sm:text-center">
      <p className="text-xl font-bold">{formatPrice(event.ticketPrice)}</p>
      <p className={`text-sm ${event.seatsAvailable === 0 ? 'font-semibold text-danger' : 'text-muted'}`}>
        {event.seatsAvailable === 0 ? 'Sold out' : seatsLabel(event.seatsAvailable)}
      </p>
    </div>
  );
}
