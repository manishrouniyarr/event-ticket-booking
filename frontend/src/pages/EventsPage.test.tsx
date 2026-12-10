import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { api } from '../api/endpoints';
import type { EventItem } from '../api/types';
import { EventsPage } from './EventsPage';

const base: Omit<EventItem, 'id' | 'name' | 'code'> = {
  venue: 'Hall',
  category: 'concert',
  startsAt: '2099-01-01T18:00:00Z',
  ticketPrice: 500,
  seatsAvailable: 10,
};
const events: EventItem[] = [
  { ...base, id: 1, code: 'OPEN', name: 'Open Show' },
  { ...base, id: 2, code: 'FULL', name: 'Full Show', seatsAvailable: 0 },
  { ...base, id: 3, code: 'LIVE', name: 'Live Now', startsAt: '2000-01-01T00:00:00Z' },
];

const renderPage = () =>
  render(
    <MemoryRouter>
      <EventsPage />
    </MemoryRouter>,
  );

afterEach(() => vi.restoreAllMocks());

describe('EventsPage', () => {
  it('enables Book only for upcoming events with seats left', async () => {
    vi.spyOn(api, 'listEvents').mockResolvedValue(events);
    renderPage();

    const open = await screen.findByRole('article', { name: 'Open Show' });
    expect(within(open).getByRole('button', { name: 'Book Open Show' })).toBeEnabled();

    const full = screen.getByRole('article', { name: 'Full Show' });
    expect(within(full).getByRole('button', { name: /sold out/i })).toBeDisabled();

    const live = screen.getByRole('article', { name: 'Live Now' });
    expect(within(live).getByRole('button', { name: /started/i })).toBeDisabled();
  });

  it('searches with the chosen filters and shows an empty state when nothing matches', async () => {
    vi.spyOn(api, 'listEvents').mockResolvedValue(events);
    const search = vi.spyOn(api, 'searchEvents').mockResolvedValue([]);
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Open Show');

    await user.type(screen.getByLabelText('Venue or city'), 'Pune');
    await user.selectOptions(screen.getByLabelText('Category'), 'sports');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(search).toHaveBeenCalledWith(expect.objectContaining({ venue: 'Pune', category: 'sports' }));
    expect(await screen.findByText('No events match those filters')).toBeInTheDocument();
  });
});
