import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { api } from '../api/endpoints';
import { CATEGORIES, type Category, type EventItem } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Dialog } from '../components/Dialog';
import { CategoryTag } from '../components/TicketCard';
import { Alert, Button, Loading, PageHeading, SelectField, TextField } from '../components/ui';
import { formatDateTime, formatPrice, toLocalInput } from '../lib/format';
import { useLoader } from '../lib/useLoader';

type Modal =
  | { kind: 'create' }
  | { kind: 'edit'; event: EventItem }
  | { kind: 'seats'; event: EventItem }
  | { kind: 'delete'; event: EventItem };

export function AdminPage() {
  const { data: events, error, loading, reload } = useLoader(api.listEvents, []);
  const [modal, setModal] = useState<Modal | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const close = () => setModal(null);
  const done = (message: string) => {
    setNotice(message);
    reload();
  };

  return (
    <>
      <PageHeading title="Manage events">
        <Button onClick={() => setModal({ kind: 'create' })}>New event</Button>
      </PageHeading>
      {notice && (
        <div className="mb-6">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      {loading && !events && <Loading label="Loading events" />}

      {events && (
        <div className="overflow-x-auto rounded-2xl bg-paper">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Upcoming events</caption>
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Event
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Starts
                </th>
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  Price
                </th>
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  Seats left
                </th>
                <th scope="col" className="px-5 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-muted">
                    No upcoming events. Create one to put it on sale.
                  </td>
                </tr>
              )}
              {events.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-4">
                    <p className="font-semibold">{e.name}</p>
                    <p className="flex items-center gap-3 text-muted">
                      <span>#{e.code}</span>
                      <CategoryTag category={e.category} />
                    </p>
                  </td>
                  <td className="px-5 py-4 text-ink-soft">{formatDateTime(e.startsAt)}</td>
                  <td className="px-5 py-4 text-right">{formatPrice(e.ticketPrice)}</td>
                  <td
                    className={`px-5 py-4 text-right font-semibold ${e.seatsAvailable === 0 ? 'text-danger' : ''}`}
                  >
                    {e.seatsAvailable}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="quiet"
                        onClick={() => setModal({ kind: 'edit', event: e })}
                        aria-label={`Edit ${e.name}`}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="quiet"
                        onClick={() => setModal({ kind: 'seats', event: e })}
                        aria-label={`Add seats to ${e.name}`}
                      >
                        Add seats
                      </Button>
                      <Button
                        variant="quiet"
                        className="text-danger hover:bg-danger-soft"
                        onClick={() => setModal({ kind: 'delete', event: e })}
                        aria-label={`Delete ${e.name}`}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(modal?.kind === 'create' || modal?.kind === 'edit') && (
        <EventFormDialog
          event={modal.kind === 'edit' ? modal.event : undefined}
          onClose={close}
          onSaved={(saved) =>
            done(modal.kind === 'edit' ? `Saved changes to ${saved.name}.` : `Created ${saved.name}.`)
          }
        />
      )}
      {modal?.kind === 'seats' && (
        <AddSeatsDialog
          event={modal.event}
          onClose={close}
          onSaved={(e) => done(`${e.name} now has ${e.seatsAvailable} seats left.`)}
        />
      )}
      {modal?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete ${modal.event.name}?`}
          message="The event will be removed from sale. Events that already have bookings can't be deleted."
          confirmLabel="Delete event"
          onConfirm={async () => {
            await api.deleteEvent(modal.event.id);
            done(`Deleted ${modal.event.name}.`);
          }}
          onClose={close}
        />
      )}
    </>
  );
}

interface FormState {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPrice: string;
  seatsAvailable: string;
}

function EventFormDialog({
  event,
  onClose,
  onSaved,
}: {
  event?: EventItem;
  onClose: () => void;
  onSaved: (e: EventItem) => void;
}) {
  const editing = Boolean(event);
  const [form, setForm] = useState<FormState>({
    code: event?.code ?? '',
    name: event?.name ?? '',
    venue: event?.venue ?? '',
    category: event?.category ?? 'concert',
    startsAt: event ? toLocalInput(event.startsAt) : '',
    ticketPrice: event ? String(event.ticketPrice) : '',
    seatsAvailable: event ? String(event.seatsAvailable) : '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof FormState) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.startsAt) return setError('Choose when the event starts.');
    const fields = {
      code: form.code,
      name: form.name,
      venue: form.venue,
      category: form.category,
      startsAt: new Date(form.startsAt).toISOString(),
      ticketPrice: Number(form.ticketPrice),
    };
    setBusy(true);
    try {
      const saved = event
        ? await api.updateEvent(event.id, fields)
        : await api.createEvent({ ...fields, seatsAvailable: Number(form.seatsAvailable) });
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the event.');
      setBusy(false);
    }
  };

  return (
    <Dialog title={editing ? `Edit ${event?.name}` : 'New event'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextField label="Event name" required value={form.name} onChange={set('name')} />
        </div>
        <TextField
          label="Event code"
          required
          hint="Unique, e.g. SUNBURN-26"
          value={form.code}
          onChange={set('code')}
        />
        <SelectField label="Category" value={form.category} onChange={set('category')}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c[0].toUpperCase() + c.slice(1)}
            </option>
          ))}
        </SelectField>
        <div className="sm:col-span-2">
          <TextField label="Venue" required value={form.venue} onChange={set('venue')} />
        </div>
        <TextField
          label="Date and time"
          type="datetime-local"
          required
          value={form.startsAt}
          onChange={set('startsAt')}
        />
        <TextField
          label="Ticket price (₹)"
          type="number"
          min={0}
          step="0.01"
          required
          value={form.ticketPrice}
          onChange={set('ticketPrice')}
        />
        {editing ? (
          <p className="text-sm text-muted sm:col-span-2">
            Seats left: <strong className="text-ink">{event?.seatsAvailable}</strong>. Use Add seats to
            release more.
          </p>
        ) : (
          <TextField
            label="Seats"
            type="number"
            min={0}
            step={1}
            required
            value={form.seatsAvailable}
            onChange={set('seatsAvailable')}
          />
        )}
        {error && (
          <div className="sm:col-span-2">
            <Alert>{error}</Alert>
          </div>
        )}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            {editing ? 'Save changes' : 'Create event'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function AddSeatsDialog({
  event,
  onClose,
  onSaved,
}: {
  event: EventItem;
  onClose: () => void;
  onSaved: (e: EventItem) => void;
}) {
  const [seats, setSeats] = useState('50');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      onSaved(await api.addSeats(event.id, Number(seats)));
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add seats.');
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Add seats to ${event.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">Currently {event.seatsAvailable} seats left.</p>
        <TextField
          label="Seats to add"
          type="number"
          min={1}
          step={1}
          required
          value={seats}
          onChange={(e) => setSeats(e.target.value)}
        />
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            Add seats
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
