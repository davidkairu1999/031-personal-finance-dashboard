import { z } from 'zod';

const integer = z.number().int().safe();
const money = integer.nonnegative();
const date = z.iso.date();
export const categorySchema = z.object({ id: z.string().min(1), name: z.string().min(1), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) });
export const transactionSchema = z.object({
  id: z.string().min(1), description: z.string(), amount_cents: money.positive(),
  kind: z.enum(['income', 'expense']), category_id: z.string().min(1), occurred_on: date, created_at: z.iso.datetime({ offset: true }),
});
export const summarySchema = z.object({
  start: date.nullable(), end: date.nullable(), income_cents: money, expense_cents: money,
  balance_cents: integer, transaction_count: money,
  categories: z.array(z.object({ category_id: z.string(), name: z.string(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), expense_cents: money })),
  trend: z.array(z.object({ date, income_cents: money, expense_cents: money, balance_cents: integer })),
});
export const budgetSchema = z.object({
  category_id: z.string(), month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  amount_cents: money, spent_cents: money, remaining_cents: integer, percentage: z.number().nonnegative().nullable(),
});
export type Category = z.infer<typeof categorySchema>;
export type Transaction = z.infer<typeof transactionSchema>;
export type TransactionInput = Omit<Transaction, 'id' | 'created_at'>;
export type Summary = z.infer<typeof summarySchema>;
export type Budget = z.infer<typeof budgetSchema>;
export type Filters = { start: string; end: string; category_id: string };

function detailMessage(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('detail' in body)) return;
  if (typeof body.detail === 'string') return body.detail;
  if (Array.isArray(body.detail)) return 'Check the values and try again. Amounts must be whole cents and dates must be valid.';
}

async function request<T>(path: string, schema: z.ZodType<T>, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'Project100', ...options.headers },
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new Error(detailMessage(body) ?? `The server could not complete this request (${response.status}). Try again.`);
  }
  const data: unknown = response.status === 204 ? undefined : await response.json();
  const result = schema.safeParse(data);
  if (!result.success) throw new Error('The server returned unexpected data. Please retry.');
  return result.data;
}

export function filterQuery(filters: Filters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return params.size ? `?${params}` : '';
}

export const api = {
  categories: (signal?: AbortSignal) => request('/categories', z.array(categorySchema), { signal }),
  transactions: (filters: Filters, signal?: AbortSignal) => request(`/transactions${filterQuery(filters)}`, z.array(transactionSchema), { signal }),
  summary: (filters: Filters, signal?: AbortSignal) => request(`/summary${filterQuery(filters)}`, summarySchema, { signal }),
  budgets: (month: string, signal?: AbortSignal) => request(`/budgets?month=${encodeURIComponent(month)}`, z.array(budgetSchema), { signal }),
  saveTransaction: (input: TransactionInput, id?: string) => request(`/transactions${id ? `/${encodeURIComponent(id)}` : ''}`, transactionSchema, { method: id ? 'PUT' : 'POST', body: JSON.stringify(input) }),
  deleteTransaction: (id: string) => request(`/transactions/${encodeURIComponent(id)}`, z.undefined(), { method: 'DELETE' }),
  saveBudget: (categoryId: string, month: string, amount: number) => request(`/budgets/${encodeURIComponent(categoryId)}`, budgetSchema, { method: 'PUT', body: JSON.stringify({ month, amount_cents: amount }) }),
  deleteBudget: (categoryId: string, month: string) => request(`/budgets/${encodeURIComponent(categoryId)}?month=${encodeURIComponent(month)}`, z.undefined(), { method: 'DELETE' }),
};

export function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'Unable to reach the server. Please try again.';
}
