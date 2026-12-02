import { describe, expect, it } from 'vitest';
import { dateLabel, dollars, editAmount, MAX_CENTS, monthLabel, toCents } from './format';

describe('exact USD text conversion', () => {
  it.each([['0.01', 1], ['0.29', 29], ['17', 1700], ['17.5', 1750], [' 125.99 ', 12599], ['9999999.99', MAX_CENTS]])('converts %s exactly', (input, expected) => expect(toCents(input)).toBe(expected));
  it.each(['0', '-1', '1.001', 'NaN', 'Infinity', '1e3', '', '.25', '1.', '1,000', '10000000.00', '9007199254740991'])('rejects invalid or out-of-range %s', input => expect(() => toCents(input)).toThrow());
  it('allows exactly zero only for a budget', () => { expect(toCents('0.00', true)).toBe(0); expect(() => toCents('10000000', true)).toThrow('$9,999,999.99'); });
  it('round-trips cents and uses explicit USD/UTC display', () => {
    for (const cents of [1, 29, 100, 12345, MAX_CENTS]) expect(toCents(editAmount(cents))).toBe(cents);
    expect(dollars(-29)).toBe('-$0.29'); expect(dateLabel('2026-12-01')).toBe('Dec 1, 2026'); expect(monthLabel('2026-12')).toBe('December 2026');
  });
});
