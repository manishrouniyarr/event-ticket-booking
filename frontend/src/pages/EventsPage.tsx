import { useState, type FormEvent } from 'react';
import { api, type EventFilters } from '../api/endpoints';
import { CATEGORIES, type EventItem } from '../api/types';
import { BookingDialog } from '../components/BookingDialog';
import { PriceAndSeats, TicketCard } from '../components/TicketCard';
import { Alert, Button, Loading, PageHeading, SelectField, TextField } from '../components/ui';
import { availabilityOf } from '../lib/availability';
import { useLoader } from '../lib/useLoader';

const emptyFilters: EventFilters = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
};
const hasFilters = (f: EventFilters) => Object.values(f).some((v) => v);

export function EventsPage() {
  const [draft, setDraft] = useState<EventFilters>(emptyFilters);
  const [applied, setApplied] = useState<EventFilters>(emptyFilters);
  const [booking, setBooking] = useState<EventItem | null>(null);
  const [moreFilters, setMoreFilters] = useState(false);

  const filtering = hasFilters(applied);
  const {
    data: events,
    error,
    loading,
    reload,
  } = useLoader(() => (filtering ? api.searchEvents(applied) : api.listEvents()), [JSON.stringify(applied)]);

  const set = (key: keyof EventFilters) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));
  const search = (e: FormEvent) => {
    e.preventDefault();
    setApplied(draft);
  };
  const clear = () => {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
  };

  return (
    <>
      <PageHeading title="Upcoming events">
        {events && (
          <p className="text-muted">{filtering ? `${events.length} matching` : `${events.length} on sale`}</p>
        )}
      </PageHeading>

      <form
        onSubmit={search}
        role="search"
        aria-label="Search events"
        className="mb-8 grid gap-4 rounded-2xl bg-paper p-5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <TextField label="Event name" placeholder="e.g. Sunburn" value={draft.name} onChange={set('name')} />
        <TextField
          label="Venue or city"
          placeholder="e.g. Mumbai"
          value={draft.venue}
          onChange={set('venue')}
        />
        <div className={`contents ${moreFilters ? '' : 'max-sm:hidden'}`}>
          <SelectField label="Category" value={draft.category} onChange={set('category')}>
            <option value="">Any category</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c} className="capitalize">
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Min price (₹)"
              type="number"
              min={0}
              inputMode="decimal"
              value={draft.minPrice}
              onChange={set('minPrice')}
            />
            <TextField
              label="Max price (₹)"
              type="number"
              min={0}
              inputMode="decimal"
              value={draft.maxPrice}
              onChange={set('maxPrice')}
            />
          </div>
          <TextField label="From" type="date" value={draft.from} onChange={set('from')} />
          <TextField label="To" type="date" value={draft.to} onChange={set('to')} />
        </div>
        <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
          <Button type="submit">Search</Button>
          <Button
            type="button"
            variant="secondary"
            className="sm:hidden"
            aria-expanded={moreFilters}
            onClick={() => setMoreFilters((v) => !v)}
          >
            {moreFilters ? 'Fewer filters' : 'More filters'}
          </Button>
          {(hasFilters(draft) || filtering) && (
            <Button type="button" variant="quiet" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>
      </form>

      {error && <Alert>{error}</Alert>}
      {loading && !events && <Loading label="Loading events" />}
      {events && events.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-line px-6 py-12 text-center">
          <p className="text-lg font-semibold">
            {filtering ? 'No events match those filters' : 'No upcoming events yet'}
          </p>
          <p className="mt-1 text-muted">
            {filtering ? 'Try a wider date or price range, or clear the filters.' : 'Check back soon.'}
          </p>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2" aria-busy={loading}>
        {events?.map((event) => (
          <TicketCard
            key={event.id}
            event={event}
            stub={<BookStub event={event} onBook={() => setBooking(event)} />}
          />
        ))}
      </div>

      {booking && (
        <BookingDialog event={booking} book={api.book} onBooked={reload} onClose={() => setBooking(null)} />
      )}
    </>
  );
}

function BookStub({ event, onBook }: { event: EventItem; onBook: () => void }) {
  const availability = availabilityOf(event);
  const label = availability.bookable ? 'Book' : availability.reason === 'started' ? 'Started' : 'Sold out';
  return (
    <>
      <PriceAndSeats event={event} />
      <Button
        onClick={onBook}
        disabled={!availability.bookable}
        aria-label={availability.bookable ? `Book ${event.name}` : `${event.name} is ${label.toLowerCase()}`}
        className="min-w-24 sm:mt-3 sm:w-full"
      >
        {label}
      </Button>
    </>
  );
}
