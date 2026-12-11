import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api/endpoints';
import type { MyBooking } from '../api/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TicketCard } from '../components/TicketCard';
import { Alert, Button, Loading, PageHeading } from '../components/ui';
import { formatDateTime, formatPrice, ticketsLabel } from '../lib/format';
import { useLoader } from '../lib/useLoader';

export function MyBookingsPage() {
  const { data: bookings, error, loading, reload } = useLoader(api.myBookings, []);
  const [cancelling, setCancelling] = useState<MyBooking | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <>
      <PageHeading title="My bookings" />
      {notice && (
        <div className="mb-6">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      {loading && !bookings && <Loading label="Loading your bookings" />}
      {bookings?.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-line px-6 py-12 text-center">
          <p className="text-lg font-semibold">You haven't booked anything yet</p>
          <Link to="/" className="mt-4 inline-block font-semibold underline underline-offset-4">
            Browse upcoming events
          </Link>
        </div>
      )}

      <ul className="grid gap-6 xl:grid-cols-2">
        {bookings?.map((b) => (
          <li key={b.id} className={b.status === 'cancelled' ? 'opacity-75' : undefined}>
            <TicketCard
              event={b.event}
              stub={
                <>
                  <div className="sm:text-center">
                    <p className="text-xl font-bold">{ticketsLabel(b.tickets)}</p>
                    <p className="text-sm text-muted">Booking total {formatPrice(b.totalPrice)}</p>
                  </div>
                  {b.cancellable ? (
                    <Button
                      variant="secondary"
                      className="sm:mt-3 sm:w-full"
                      onClick={() => setCancelling(b)}
                    >
                      Cancel booking
                    </Button>
                  ) : (
                    <p className="text-sm font-medium text-muted sm:mt-3 sm:text-center">
                      {b.status === 'cancelled' ? 'Seats released' : 'Event started'}
                    </p>
                  )}
                </>
              }
            >
              {b.status === 'cancelled' && (
                <span className="stamp pointer-events-none absolute right-4 top-4 rounded-md px-2 py-0.5 text-sm font-extrabold text-danger sm:right-60">
                  Cancelled
                </span>
              )}
            </TicketCard>
            <p className="mt-2 px-2 text-xs text-muted">
              Booking #{b.id}, made {formatDateTime(b.bookedAt)}
              {b.cancelledAt && `, cancelled ${formatDateTime(b.cancelledAt)}`}
            </p>
          </li>
        ))}
      </ul>

      {cancelling && (
        <ConfirmDialog
          title="Cancel this booking?"
          message={`${ticketsLabel(cancelling.tickets)} for ${cancelling.event.name} will be released for others to book. This can't be undone.`}
          confirmLabel="Cancel booking"
          onConfirm={async () => {
            await api.cancelBooking(cancelling.id);
            setNotice(`Booking for ${cancelling.event.name} cancelled.`);
            reload();
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </>
  );
}
