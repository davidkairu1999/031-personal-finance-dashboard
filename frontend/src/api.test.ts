import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, filterQuery, messageFor } from './api';

const transaction = { id: 'tx-1', description: 'Synthetic lunch', amount_cents: 1299, kind: 'expense' as const, category_id: 'food', occurred_on: '2026-12-02', created_at: '2026-12-02T12:00:00+00:00' };
const budget = { category_id: 'food', month: '2026-12', amount_cents: 20000, spent_cents: 1299, remaining_cents: 18701, percentage: 6.495 };
const fetcher = vi.fn<typeof fetch>();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
beforeEach(() => { fetcher.mockReset(); vi.stubGlobal('fetch', fetcher); });
afterEach(() => vi.unstubAllGlobals());

describe('validated API boundary', () => {
  it('encodes active filters identically for list and summary', async () => {
    const filters = { start: '2026-12-01', end: '2027-01-01', category_id: 'food' };
    fetcher.mockResolvedValueOnce(json([transaction])).mockResolvedValueOnce(json({ start: filters.start, end: filters.end, income_cents: 0, expense_cents: 1299, balance_cents: -1299, transaction_count: 1, categories: [], trend: [] }));
    const signal = new AbortController().signal;
    await api.transactions(filters, signal); await api.summary(filters, signal);
    expect(fetcher.mock.calls[0][0]).toBe('/api/transactions?start=2026-12-01&end=2027-01-01&category_id=food');
    expect(fetcher.mock.calls[1][0]).toBe('/api/summary?start=2026-12-01&end=2027-01-01&category_id=food');
    expect(fetcher.mock.calls[0][1]?.signal).toBe(signal);
    expect(filterQuery({ start: '', end: '', category_id: '' })).toBe('');
  });
  it('sends exact integer cents and mandatory mutation headers', async () => {
    fetcher.mockResolvedValueOnce(json(transaction)).mockResolvedValueOnce(json(transaction)).mockResolvedValueOnce(new Response(null, { status: 204 }));
    const { description, amount_cents, kind, category_id, occurred_on } = transaction;
    const input = { description, amount_cents, kind, category_id, occurred_on };
    expect(await api.saveTransaction(input)).toEqual(transaction); await api.saveTransaction(input, 'tx/1'); await api.deleteTransaction('tx/1');
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify(input), headers: { 'X-Requested-With': 'Project100' } });
    expect(fetcher.mock.calls[1][0]).toBe('/api/transactions/tx%2F1'); expect(fetcher.mock.calls[1][1]?.method).toBe('PUT'); expect(fetcher.mock.calls[2][1]?.method).toBe('DELETE');
  });
  it('validates category and budget responses with zero percentages', async () => {
    fetcher.mockResolvedValueOnce(json([{ id: 'food', name: 'Food', color: '#008877' }])).mockResolvedValueOnce(json([budget])).mockResolvedValueOnce(json({ ...budget, amount_cents: 0, remaining_cents: -1299, percentage: null })).mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await api.categories()).toHaveLength(1); expect(await api.budgets('2026-12')).toEqual([budget]); expect((await api.saveBudget('food', '2026-12', 0)).percentage).toBeNull(); await api.deleteBudget('food', '2026-12');
    expect(fetcher.mock.calls[2][1]?.body).toBe(JSON.stringify({ month: '2026-12', amount_cents: 0 }));
  });
  it.each([{ ...transaction, amount_cents: '1299' }, { ...transaction, amount_cents: 1.5 }, { ...transaction, occurred_on: '2026-02-30' }, { ...transaction, kind: 'unknown' }])('rejects malformed successful transaction payloads', async bad => {
    fetcher.mockResolvedValue(json([bad])); await expect(api.transactions({ start: '', end: '', category_id: '' })).rejects.toThrow('unexpected data');
  });
  it('presents server errors and safe validation failures', async () => {
    fetcher.mockResolvedValueOnce(json({ detail: 'Unknown category' }, 404)).mockResolvedValueOnce(json({ detail: [{ loc: ['body', 'amount_cents'] }] }, 422)).mockResolvedValueOnce(new Response('<error>', { status: 503 }));
    await expect(api.categories()).rejects.toThrow('Unknown category'); await expect(api.categories()).rejects.toThrow('Check the values'); await expect(api.categories()).rejects.toThrow('(503)');
    expect(messageFor('unstructured')).toContain('Unable to reach'); expect(messageFor(new Error('Offline'))).toBe('Offline');
  });
});
