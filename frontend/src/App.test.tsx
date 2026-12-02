import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { api } from './api';
import type { Budget, Summary, Transaction } from './api';

vi.mock('./api', async importOriginal => {
  const original = await importOriginal<typeof import('./api')>();
  return { ...original, api: Object.fromEntries(Object.keys(original.api).map(k => [k, vi.fn()])) };
});
const categories = [{ id: 'food', name: 'Food', color: '#087c72' }, { id: 'salary', name: 'Salary', color: '#4d7db1' }];
const transaction: Transaction = { id: 'tx-1', description: 'Fictional groceries', amount_cents: 1299, kind: 'expense', category_id: 'food', occurred_on: '2026-12-02', created_at: '2026-12-02T12:00:00Z' };
const summary: Summary = { start: '2026-12-01', end: '2027-01-01', income_cents: 400000, expense_cents: 1299, balance_cents: 398701, transaction_count: 1, categories: [{ category_id: 'food', name: 'Food', color: '#087c72', expense_cents: 1299 }], trend: [{ date: '2026-12-02', income_cents: 400000, expense_cents: 1299, balance_cents: 398701 }] };
const budget: Budget = { category_id: 'food', month: '2026-12', amount_cents: 20000, spent_cents: 1299, remaining_cents: 18701, percentage: 6.495 };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.categories).mockResolvedValue(categories); vi.mocked(api.transactions).mockResolvedValue([transaction]); vi.mocked(api.summary).mockResolvedValue(summary); vi.mocked(api.budgets).mockResolvedValue([budget]);
  vi.mocked(api.saveTransaction).mockResolvedValue(transaction); vi.mocked(api.deleteTransaction).mockResolvedValue(undefined); vi.mocked(api.saveBudget).mockResolvedValue(budget);
});
async function loaded() { render(<App />); await screen.findByRole('button', { name: 'Edit Fictional groceries' }); }

describe('finance workspace', () => {
  it('renders server totals and exposes both chart tables', async () => {
    await loaded(); const user = userEvent.setup();
    expect(within(screen.getByRole('region', { name: 'Financial summary' })).getByText('$3,987.01')).toBeInTheDocument(); expect(screen.getByText('Fictional groceries')).toBeInTheDocument();
    await user.click(screen.getByText('View daily cash flow table')); expect(screen.getByRole('table', { name: 'Daily cash flow for the selected filters' })).toBeInTheDocument();
    await user.click(screen.getByText('View spending data table')); expect(screen.getByRole('table', { name: 'Category spending for the selected filters' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Dec 2, 2026: income/ })); expect(screen.getByText(/Dec 2, 2026 · Income/)).toBeInTheDocument();
  });
  it('keeps transaction and summary filters in sync and rejects reversed dates', async () => {
    await loaded(); const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Filter category'), 'food');
    await waitFor(() => expect(api.summary).toHaveBeenLastCalledWith({ start: '2026-12-01', end: '2027-01-01', category_id: 'food' }, expect.any(AbortSignal)));
    expect(api.transactions).toHaveBeenLastCalledWith({ start: '2026-12-01', end: '2027-01-01', category_id: 'food' }, expect.any(AbortSignal));
    fireEvent.change(screen.getByLabelText('End date (exclusive)'), { target: { value: '2026-11-01' } }); expect(await screen.findByRole('alert')).toHaveTextContent('End date must be after');
    await user.click(screen.getByRole('button', { name: 'Reset filters' })); await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
  it('creates a transaction with exact cents and reloads persisted values', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    const form = within(screen.getByRole('dialog')); await user.type(form.getByLabelText('Description'), 'Synthetic lunch'); await user.type(form.getByLabelText('Amount (USD)'), '0.29'); await user.click(form.getByRole('button', { name: 'Save transaction' }));
    await waitFor(() => expect(api.saveTransaction).toHaveBeenCalledWith({ description: 'Synthetic lunch', amount_cents: 29, kind: 'expense', category_id: 'food', occurred_on: '2026-12-02' }, undefined));
    expect(await screen.findByText('Transaction added.')).toBeInTheDocument(); await waitFor(() => expect(api.transactions).toHaveBeenCalledTimes(2));
  });
  it('retains a draft on validation and API failures', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    const form = within(screen.getByRole('dialog')); await user.type(form.getByLabelText('Description'), 'Draft stays'); await user.type(form.getByLabelText('Amount (USD)'), '1.001'); await user.click(form.getByRole('button', { name: 'Save transaction' }));
    expect(await form.findByRole('alert')).toHaveTextContent('two decimal places'); expect(api.saveTransaction).not.toHaveBeenCalled();
    await user.clear(form.getByLabelText('Amount (USD)')); await user.type(form.getByLabelText('Amount (USD)'), '15'); vi.mocked(api.saveTransaction).mockRejectedValueOnce(new Error('Connection lost')); await user.click(form.getByRole('button', { name: 'Save transaction' }));
    expect(await form.findByRole('alert')).toHaveTextContent('Connection lost'); expect(form.getByLabelText('Description')).toHaveValue('Draft stays'); await user.click(form.getByRole('button', { name: 'Cancel' })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it('edits an existing transaction and requires explicit deletion', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Edit Fictional groceries' }));
    const form = within(screen.getByRole('dialog')); expect(form.getByLabelText('Amount (USD)')).toHaveValue('12.99'); await user.clear(form.getByLabelText('Amount (USD)')); await user.type(form.getByLabelText('Amount (USD)'), '20.01'); await user.selectOptions(form.getByLabelText('Type'), 'income'); await user.selectOptions(form.getByLabelText('Category'), 'salary'); fireEvent.change(form.getByLabelText('Transaction date'), { target: { value: '2026-12-03' } }); await user.click(form.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.saveTransaction).toHaveBeenCalledWith(expect.objectContaining({ amount_cents: 2001, kind: 'income', category_id: 'salary', occurred_on: '2026-12-03' }), 'tx-1'));
    await user.click(await screen.findByRole('button', { name: 'Delete Fictional groceries' })); expect(api.deleteTransaction).not.toHaveBeenCalled(); await user.click(screen.getByRole('button', { name: 'Keep transaction' })); expect(api.deleteTransaction).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete Fictional groceries' })); await user.click(screen.getByRole('button', { name: 'Confirm deletion' })); await waitFor(() => expect(api.deleteTransaction).toHaveBeenCalledWith('tx-1')); expect(await screen.findByText('Transaction deleted.')).toBeInTheDocument();
  });
  it('preserves failed delete confirmation and allows retry', async () => {
    await loaded(); const user = userEvent.setup(); vi.mocked(api.deleteTransaction).mockRejectedValueOnce(new Error('Delete failed')); await user.click(screen.getByRole('button', { name: 'Delete Fictional groceries' })); await user.click(screen.getByRole('button', { name: 'Confirm deletion' })); expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed'); expect(screen.getByRole('dialog')).toBeInTheDocument(); await user.click(screen.getByRole('button', { name: 'Confirm deletion' })); await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('supports a zero budget and preserves a failed budget draft', async () => {
    vi.mocked(api.budgets).mockResolvedValue([{ ...budget, amount_cents: 0, remaining_cents: -1299, percentage: null }]); await loaded(); const user = userEvent.setup(); expect(screen.getByText('Zero-dollar limit')).toBeInTheDocument(); expect(screen.getByText('$12.99 over budget · zero-dollar budget')).toBeInTheDocument(); await user.click(screen.getByRole('button', { name: 'Edit Food budget' }));
    const form = within(screen.getByRole('dialog')); expect(form.getByLabelText('Monthly limit (USD)')).toHaveValue('0.00'); vi.mocked(api.saveBudget).mockRejectedValueOnce(new Error('Try later')); await user.click(form.getByRole('button', { name: 'Save budget' })); expect(await form.findByRole('alert')).toHaveTextContent('Try later'); await user.click(form.getByRole('button', { name: 'Save budget' })); await waitFor(() => expect(api.saveBudget).toHaveBeenLastCalledWith('food', '2026-12', 0)); expect(await screen.findByText('Monthly budget saved.')).toBeInTheDocument();
  });
  it('sets a new monthly budget and applies category chart selection', async () => {
    await loaded(); const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Set budget' })); const form = within(screen.getByRole('dialog')); await user.selectOptions(form.getByLabelText('Budget category'), 'salary'); await user.type(form.getByLabelText('Monthly limit (USD)'), '300.50'); await user.click(form.getByRole('button', { name: 'Save budget' })); await waitFor(() => expect(api.saveBudget).toHaveBeenCalledWith('salary', '2026-12', 30050));
    await user.click(await screen.findByRole('button', { name: 'Filter by Food, $12.99 expenses' })); await waitFor(() => expect(screen.getByLabelText('Filter category')).toHaveValue('food')); await user.click(await screen.findByRole('button', { name: 'Filter by Food, $12.99 expenses' })); await waitFor(() => expect(screen.getByLabelText('Filter category')).toHaveValue(''));
    fireEvent.change(screen.getByLabelText('Budget month'), { target: { value: '2027-01' } }); await waitFor(() => expect(api.budgets).toHaveBeenLastCalledWith('2027-01', expect.any(AbortSignal)));
  });
  it('shows empty states and recovers from initial network failure', async () => {
    vi.mocked(api.categories).mockRejectedValueOnce(new Error('Offline')); vi.mocked(api.transactions).mockResolvedValue([]); vi.mocked(api.summary).mockResolvedValue({ ...summary, categories: [], trend: [], transaction_count: 0, expense_cents: 0, income_cents: 0, balance_cents: 0 }); vi.mocked(api.budgets).mockResolvedValue([]); render(<App />); const user = userEvent.setup(); expect(await screen.findByRole('alert')).toHaveTextContent('Offline'); await user.click(screen.getByRole('button', { name: 'Retry loading' })); expect(await screen.findByText('No transactions in this range')).toBeInTheDocument(); expect(screen.getByText('No expenses in this date range.')).toBeInTheDocument(); expect(screen.getByText(/No budgets yet/)).toBeInTheDocument();
  });
});
