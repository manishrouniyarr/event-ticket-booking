const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export const formatPrice = (amount: number) => (amount === 0 ? 'Free' : currency.format(amount));

const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });
const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'short' });

export const formatDay = (iso: string) => dayFmt.format(new Date(iso));
export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;
export const dayOfMonth = (iso: string) => new Date(iso).getDate();
export const monthShort = (iso: string) => monthFmt.format(new Date(iso));

/** ISO string -> value for <input type="datetime-local"> in the viewer's time zone. */
export function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const seatsLabel = (n: number) => `${n} seat${n === 1 ? '' : 's'} left`;
export const ticketsLabel = (n: number) => `${n} ticket${n === 1 ? '' : 's'}`;
