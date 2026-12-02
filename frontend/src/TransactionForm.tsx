import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, messageFor } from './api';
import type { Category, Transaction } from './api';
import { editAmount, toCents } from './format';

export default function TransactionForm({ categories, transaction, onSaved, onCancel, onBusyChange }: { categories: Category[]; transaction?: Transaction; onSaved: () => void; onCancel: () => void; onBusyChange: (busy: boolean) => void }) {
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [amount, setAmount] = useState(transaction ? editAmount(transaction.amount_cents) : '');
  const [kind, setKind] = useState<'expense' | 'income'>(transaction?.kind ?? 'expense');
  const [category, setCategory] = useState(transaction?.category_id ?? categories.find(c => c.id === 'food')?.id ?? categories[0]?.id ?? '');
  const [date, setDate] = useState(transaction?.occurred_on ?? '2026-12-02');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true); onBusyChange(true);
    try {
      await api.saveTransaction({ description: description.trim(), amount_cents: toCents(amount), kind, category_id: category, occurred_on: date }, transaction?.id);
      onSaved();
    } catch (caught) { setError(messageFor(caught)); } finally { setBusy(false); onBusyChange(false); }
  }
  return <form onSubmit={submit} className="entry-form">
    <p className="muted">Record fictional income or spending in USD.</p>
    <label>Description<input autoFocus required maxLength={160} value={description} onChange={e => setDescription(e.target.value)} placeholder="e.g. Weekly groceries" /></label>
    <div className="form-grid"><label>Amount (USD)<input required inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" /></label>
      <label>Type<select aria-label="Type" value={kind} onChange={e => setKind(e.target.value as 'expense' | 'income')}><option value="expense">Expense</option><option value="income">Income</option></select></label></div>
    <div className="form-grid"><label>Category<select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
      <label>Transaction date<input required type="date" value={date} onChange={e => setDate(e.target.value)} /></label></div>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="form-actions"><button type="button" className="secondary" onClick={onCancel} disabled={busy}>Cancel</button><button disabled={busy}>{busy ? 'Saving…' : transaction ? 'Save changes' : 'Save transaction'}</button></div>
  </form>;
}
