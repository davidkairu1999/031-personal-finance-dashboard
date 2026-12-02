export const MAX_CENTS = 999_999_999;
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const calendar = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export const dollars = (cents: number): string => currency.format(cents / 100);
export const dateLabel = (day: string): string => calendar.format(new Date(`${day}T00:00:00Z`));
export const monthLabel = (month: string): string => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));

/** Convert decimal text to exact cents, without binary floating-point multiplication. */
export function toCents(value: string, allowZero = false): number {
  const clean = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) throw new Error('Enter a USD amount with at most two decimal places.');
  const [whole, fraction = ''] = clean.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS || cents < (allowZero ? 0 : 1)) {
    throw new Error(allowZero ? 'Enter an amount from $0.00 to $9,999,999.99.' : 'Enter an amount from $0.01 to $9,999,999.99.');
  }
  return cents;
}

export function editAmount(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}
