import type { Booking, EventItem } from '../api/types';
interface Props { event: EventItem; book: (id: number, n: number) => Promise<Booking>; onBooked: () => void; onClose: () => void }
export function BookingDialog(_props: Props) { return null; }
