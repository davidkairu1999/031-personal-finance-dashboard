import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, messageFor } from './api';
import type { Budget, Category, Filters, Summary, Transaction } from './api';
import { dateLabel, dollars, editAmount, monthLabel, toCents } from './format';
import Dialog from './Dialog';
import TransactionForm from './TransactionForm';

type Data = { categories: Category[]; transactions: Transaction[]; summary: Summary; budgets: Budget[] };
const initialFilters = { start: '2026-12-01', end: '2027-01-01', category_id: '' };

function Icon({ type }: { type: 'overview' | 'transactions' | 'budgets' | 'plus' | 'wallet' }) {
  const paths = { overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z', transactions: 'M4 6h16 M4 12h16 M4 18h16', budgets: 'M4 20V10 M12 20V4 M20 20v-7', plus: 'M12 5v14 M5 12h14', wallet: 'M3 6h18v15H3z M3 6V3h14v3 M16 12h5v5h-5z' };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[type]} /></svg>;
}

function BudgetPanel({ categories, budgets, month, setMonth, onChanged }: { categories: Category[]; budgets: Budget[]; month: string; setMonth: (value: string) => void; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState('food');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const total = budgets.reduce((sum, b) => sum + b.amount_cents, 0);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try { await api.saveBudget(category, month, toCents(amount, true)); setEditing(false); onChanged(); }
    catch (caught) { setError(messageFor(caught)); } finally { setBusy(false); }
  }
  function openEditor(budget?: Budget) {
    setCategory(budget?.category_id ?? categories.find(c => c.id === 'food')?.id ?? categories[0]?.id ?? '');
    setAmount(budget ? editAmount(budget.amount_cents) : ''); setError(''); setEditing(true);
  }
  return <section id="budgets" className="panel budgets" aria-labelledby="budget-title">
    <div className="section-heading"><div><p className="eyebrow">PLAN AHEAD</p><h2 id="budget-title">Monthly budgets</h2></div><button className="text-button" onClick={() => openEditor()}>Set budget</button></div>
    <label className="month-control">Budget month<input type="month" value={month} required onChange={e => { if (e.target.value) setMonth(e.target.value); }} /></label>
    <p className="budget-total">{dollars(total)} <span>allocated · full month</span></p>
    <p className="small muted">Budgets use all expenses in {monthLabel(month)}, independent of the overview filters.</p>
    {budgets.length === 0 && <p className="empty">No budgets yet. Set a monthly limit for a category to start.</p>}
    <div className="budget-list">{budgets.map(b => {
      const c = categories.find(item => item.id === b.category_id);
      const over = b.remaining_cents < 0;
      return <article key={b.category_id} className="budget-item"><div className="budget-label"><strong>{c?.name ?? b.category_id}</strong><button className="text-button" aria-label={`Edit ${c?.name ?? b.category_id} budget`} onClick={() => openEditor(b)}>Edit</button></div>
        <div className="budget-values"><span>{dollars(b.spent_cents)} <span className="muted">of {dollars(b.amount_cents)}</span></span><span className={over ? 'warning-text' : 'muted'}>{b.percentage === null ? 'Zero-dollar limit' : `${Math.round(b.percentage)}%`}</span></div>
        <div className="progress-track" aria-hidden="true"><span style={{ width: `${Math.min(b.percentage ?? (b.spent_cents ? 100 : 0), 100)}%`, background: over ? '#ae5131' : c?.color ?? '#087c72' }} /></div>
        <p className={`small ${over ? 'warning-text' : 'muted'}`}>{over ? `${dollars(-b.remaining_cents)} over budget` : `${dollars(b.remaining_cents)} available`}{b.amount_cents === 0 ? ' · zero-dollar budget' : ''}</p>
      </article>;
    })}</div>
    {editing && <Dialog title="Set monthly budget" busy={busy} onClose={() => setEditing(false)}><form className="entry-form" onSubmit={submit}><p className="muted">Set a category limit for {monthLabel(month)}. Saving replaces that category’s existing limit.</p><label>Budget category<select value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Monthly limit (USD)<input autoFocus required inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" /></label>{error && <p role="alert" className="error">{error}</p>}<div className="form-actions"><button className="secondary" type="button" onClick={() => setEditing(false)} disabled={busy}>Cancel</button><button disabled={busy}>{busy ? 'Saving…' : 'Save budget'}</button></div></form></Dialog>}
  </section>;
}

function Spending({ summary, category, onSelect }: { summary: Summary; category: string; onSelect: (id: string) => void }) {
  const spending = summary.categories.filter(c => c.expense_cents > 0);
  const max = Math.max(1, ...spending.map(c => c.expense_cents));
  return <section className="panel spending" aria-labelledby="spending-title"><div className="section-heading"><div><p className="eyebrow">WHERE IT GOES</p><h2 id="spending-title">Spending by category</h2></div><span className="pill">USD</span></div>
    <p className="muted small">Select a category to explore its transactions.</p>
    {spending.length === 0 ? <p className="empty">No expenses in this date range.</p> : <div className="category-bars">{spending.map(c => <button className="category-bar" aria-label={`Filter by ${c.name}, ${dollars(c.expense_cents)} expenses`} key={c.category_id} aria-pressed={category === c.category_id} onClick={() => onSelect(category === c.category_id ? '' : c.category_id)}><span className="bar-label"><span>{c.name}</span><strong>{dollars(c.expense_cents)}</strong></span><span className="bar-track" aria-hidden="true"><span style={{ width: `${c.expense_cents / max * 100}%`, background: c.color }} /></span></button>)}</div>}
    <details><summary>View spending data table</summary><table className="compact-table"><caption className="sr-only">Category spending for the selected filters</caption><thead><tr><th scope="col">Category</th><th scope="col">Expenses</th></tr></thead><tbody>{summary.categories.map(c => <tr key={c.category_id}><th scope="row">{c.name}</th><td>{dollars(c.expense_cents)}</td></tr>)}</tbody></table></details>
  </section>;
}

function CashFlow({ summary }: { summary: Summary }) {
  const [selectedDate, setSelectedDate] = useState('');
  const max = Math.max(1, ...summary.trend.flatMap(t => [t.income_cents, t.expense_cents]));
  const point = summary.trend.find(t => t.date === selectedDate);
  return <section className="panel cashflow" aria-labelledby="cashflow-title"><div className="section-heading"><div><p className="eyebrow">THE BIG PICTURE</p><h2 id="cashflow-title">Cash flow</h2></div><div className="legend"><span><i className="income-key" />Income</span><span><i className="expense-key" />Expenses</span></div></div>
    {summary.trend.length ? <><div className="flow-chart" aria-label="Daily income and expenses">{summary.trend.map(t => <button className="day-bar" key={t.date} aria-pressed={selectedDate === t.date} aria-label={`${t.date.slice(5).replace('-', '/')} · ${dateLabel(t.date)}: income ${dollars(t.income_cents)}, expenses ${dollars(t.expense_cents)}`} onClick={() => setSelectedDate(t.date)}><span className="bar-pair" aria-hidden="true"><span className="income-bar" style={{ height: `${t.income_cents / max * 100}%` }} /><span className="expense-bar" style={{ height: `${t.expense_cents / max * 100}%` }} /></span><span className="day-label">{t.date.slice(5).replace('-', '/')}</span></button>)}</div><p className="small muted chart-detail" aria-live="polite">{point ? `${dateLabel(point.date)} · Income ${dollars(point.income_cents)} · Expenses ${dollars(point.expense_cents)} · Net ${dollars(point.balance_cents)}` : 'Select a day for the exact amounts. Only dates with transactions are shown.'}</p></> : <p className="empty">Your cash flow appears after adding a transaction in this range.</p>}
    <details><summary>View daily cash flow table</summary><div className="table-scroll" role="region" aria-label="Daily cash flow data" tabIndex={0}><table className="compact-table"><caption className="sr-only">Daily cash flow for the selected filters</caption><thead><tr><th scope="col">Date</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Net</th></tr></thead><tbody>{summary.trend.map(t => <tr key={t.date}><th scope="row">{dateLabel(t.date)}</th><td>{dollars(t.income_cents)}</td><td>{dollars(t.expense_cents)}</td><td>{dollars(t.balance_cents)}</td></tr>)}</tbody></table></div></details>
  </section>;
}

export default function App() {
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [month, setMonth] = useState('2026-12');
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState<Transaction | 'new' | null>(null);
  const [editorBusy, setEditorBusy] = useState(false);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const requestSerial = useRef(0);
  const invalidRange = Boolean(filters.start && filters.end && filters.start >= filters.end);
  useEffect(() => {
    if (invalidRange) { setLoading(false); return; }
    const controller = new AbortController();
    const serial = ++requestSerial.current;
    setLoading(true); setError('');
    Promise.all([api.categories(controller.signal), api.transactions(filters, controller.signal), api.summary(filters, controller.signal), api.budgets(month, controller.signal)])
      .then(([categories, transactions, summary, budgets]) => { if (!controller.signal.aborted && serial === requestSerial.current) setData({ categories, transactions, summary, budgets }); })
      .catch(caught => { if (!controller.signal.aborted && serial === requestSerial.current) setError(messageFor(caught)); })
      .finally(() => { if (!controller.signal.aborted && serial === requestSerial.current) setLoading(false); });
    return () => controller.abort();
  }, [filters, month, revision, invalidRange]);
  function refresh(message: string) { setNotice(message); setRevision(r => r + 1); }
  async function remove() {
    if (!deleting) return;
    setDeleteBusy(true); setDeleteError('');
    try { await api.deleteTransaction(deleting.id); setDeleting(null); refresh('Transaction deleted.'); }
    catch (caught) { setDeleteError(messageFor(caught)); } finally { setDeleteBusy(false); }
  }
  const filterChanged = filters.start !== initialFilters.start || filters.end !== initialFilters.end || Boolean(filters.category_id);
  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <aside className="sidebar"><a className="brand" href="#overview" aria-label="Ledger home"><span className="brand-mark"><Icon type="wallet" /></span><span>ledger<span className="brand-dot">.</span></span></a><p className="workspace-label">PERSONAL WORKSPACE</p><nav aria-label="Main navigation"><a className="active" href="#overview"><Icon type="overview" />Overview</a><a href="#transactions"><Icon type="transactions" />Transactions</a><a href="#budgets"><Icon type="budgets" />Budgets</a></nav><div className="sidebar-note"><span className="demo-mark">L</span><div><strong>Fictional workspace</strong><p>Local records · USD</p></div></div></aside>
    <main id="main"><div className="topline"><span>Personal finance / <strong>Overview</strong></span><span className="local-badge">Synthetic data only</span></div>
      <header id="overview" className="page-header"><div><p className="eyebrow">A CLEARER VIEW OF YOUR MONEY</p><h1>Your financial overview</h1><p>Income, spending, and monthly plans in one place.</p></div><button className="add-button" onClick={() => setEditor('new')} disabled={!data}><Icon type="plus" />Add transaction</button></header>
      <section className="filter-panel" aria-label="Overview filters"><label>Start date<input aria-describedby="date-help" type="date" value={filters.start} onChange={e => setFilters({ ...filters, start: e.target.value })} /></label><label>End date (exclusive)<input aria-describedby="date-help" type="date" value={filters.end} onChange={e => setFilters({ ...filters, end: e.target.value })} /></label><label>Filter category<select value={filters.category_id} onChange={e => setFilters({ ...filters, category_id: e.target.value })}><option value="">All categories</option>{data?.categories.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label><button className="secondary" onClick={() => setFilters(initialFilters)} disabled={!filterChanged}>Reset filters</button><p id="date-help" className="small muted">Includes the start date; excludes the end date. Overview totals and transactions use the same filters.</p></section>
      {invalidRange && <p role="alert" className="error">End date must be after the start date.</p>}
      <div className="status-line" role="status" aria-live="polite">{loading ? 'Loading your financial workspace…' : notice}</div>
      {error && <div role="alert" className="error error-panel"><strong>We couldn’t load your records.</strong><p>{error}</p><button className="secondary" onClick={() => setRevision(r => r + 1)}>Retry loading</button></div>}
      {data && !invalidRange && !error && <div aria-busy={loading} inert={loading} className={loading ? 'data-content refreshing' : 'data-content'}>
        <section className="metrics" aria-label="Financial summary"><article className="metric balance"><div className="metric-label">Net balance <Icon type="wallet" /></div><strong>{dollars(data.summary.balance_cents)}</strong><span>Income minus expenses in this range</span></article><article className="metric"><div className="metric-label">Total income <span className="metric-symbol income-symbol">+</span></div><strong>{dollars(data.summary.income_cents)}</strong><span>Recorded income · USD</span></article><article className="metric"><div className="metric-label">Total expenses <span className="metric-symbol expense-symbol">−</span></div><strong>{dollars(data.summary.expense_cents)}</strong><span>{data.summary.transaction_count} total transactions in this range</span></article></section>
        <div className="dashboard-grid"><div className="dashboard-main"><CashFlow summary={data.summary} /><Spending summary={data.summary} category={filters.category_id} onSelect={category_id => setFilters({ ...filters, category_id })} /></div><BudgetPanel categories={data.categories} budgets={data.budgets} month={month} setMonth={setMonth} onChanged={() => refresh('Monthly budget saved.')} /></div>
        <section id="transactions" className="panel transactions" aria-labelledby="transactions-title"><div className="section-heading"><div><p className="eyebrow">YOUR ACTIVITY</p><h2 id="transactions-title">Transactions <span className="count">{data.transactions.length}</span></h2></div><span className="muted small">Most recent first</span></div>
          {data.transactions.length === 0 ? <div className="empty"><strong>No transactions in this range</strong><p>Try a different filter or add your first fictional record.</p></div> : <div className="table-scroll" role="region" aria-label="Transactions table" tabIndex={0}><table><caption className="sr-only">Transactions matching the current date and category filters</caption><thead><tr><th scope="col">Description</th><th scope="col">Category</th><th scope="col">Date</th><th scope="col" className="amount-cell">Amount</th><th scope="col">Actions</th></tr></thead><tbody>{data.transactions.map(t => {
            const category = data.categories.find(c => c.id === t.category_id);
            return <tr key={t.id}><th scope="row"><div className="transaction-name"><span className={`transaction-icon ${t.kind}`}>{t.kind === 'income' ? '+' : '−'}</span><span>{t.description}<small>{t.kind === 'income' ? 'Income' : 'Expense'}</small></span></div></th><td><span className="category-tag">{category?.name ?? t.category_id}</span></td><td className="date-cell">{dateLabel(t.occurred_on)}</td><td className={`amount-cell ${t.kind === 'income' ? 'positive' : ''}`}>{t.kind === 'income' ? '+' : '−'}{dollars(t.amount_cents)}</td><td><div className="row-actions"><button className="text-button" aria-label={`Edit ${t.description}`} onClick={() => setEditor(t)}>Edit</button><button className="text-button danger-text" aria-label={`Delete ${t.description}`} onClick={() => { setDeleteError(''); setDeleting(t); }}>Delete</button></div></td></tr>;
          })}</tbody></table></div>}
        </section>
      </div>}
      <footer>Built for practice. All records are fictional. <span>Project 031 · Personal Finance Dashboard</span></footer>
    </main>
    {editor && data && <Dialog title={editor === 'new' ? 'Add transaction' : 'Edit transaction'} busy={editorBusy} onClose={() => setEditor(null)}><TransactionForm onBusyChange={setEditorBusy} categories={data.categories} transaction={editor === 'new' ? undefined : editor} onCancel={() => setEditor(null)} onSaved={() => { setEditor(null); refresh(editor === 'new' ? 'Transaction added.' : 'Transaction updated.'); }} /></Dialog>}
    {deleting && <Dialog title="Delete transaction?" busy={deleteBusy} onClose={() => setDeleting(null)}><p>Delete “{deleting.description}” for {dollars(deleting.amount_cents)}? This removes the record from your totals.</p>{deleteError && <p className="error" role="alert">{deleteError}</p>}<div className="form-actions"><button className="secondary" onClick={() => setDeleting(null)} disabled={deleteBusy}>Keep transaction</button><button className="danger" onClick={() => void remove()} disabled={deleteBusy}>{deleteBusy ? 'Deleting…' : 'Confirm deletion'}</button></div></Dialog>}
  </div>;
}
