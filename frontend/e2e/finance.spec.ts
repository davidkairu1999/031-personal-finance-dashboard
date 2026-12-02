import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

test('real transaction create, exact cents, edit, confirmation and persisted deletion', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your financial overview' })).toBeVisible();
  await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Description').fill('Browser persistence specimen');
  await dialog.getByLabel('Amount (USD)').fill('12.345');
  await dialog.getByRole('button', { name: 'Save transaction' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await dialog.getByLabel('Amount (USD)').fill('12.34');
  await dialog.getByRole('combobox', { name: 'Category', exact: true }).selectOption('food');
  await dialog.getByLabel('Transaction date').fill('2026-12-02');
  await dialog.getByRole('button', { name: 'Save transaction' }).click();
  await expect(dialog).not.toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'Browser persistence specimen' });
  await expect(row).toContainText('$12.34');
  const created = await (await request.get('/api/transactions')).json() as Array<{ id: string; description: string; amount_cents: number }>;
  const item = created.find(value => value.description === 'Browser persistence specimen');
  expect(item?.amount_cents).toBe(1234);
  await page.reload();
  await expect(row).toContainText('$12.34');
  await row.getByRole('button', { name: 'Edit Browser persistence specimen', exact: true }).click();
  await dialog.getByLabel('Amount (USD)').fill('0.30');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(row).toContainText('$0.30');
  await row.getByRole('button', { name: 'Delete Browser persistence specimen', exact: true }).click();
  await dialog.getByRole('button', { name: 'Keep transaction' }).click();
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Delete Browser persistence specimen', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Transactions table' })).toBeVisible();
  await expect(row).toHaveCount(0);
  const remaining = await (await request.get('/api/transactions')).json() as Array<{ id: string }>;
  expect(remaining.some(value => value.id === item?.id)).toBe(false);
});

test('half-open filters, chart/table parity and empty state', async ({ page, request }) => {
  await page.goto('/');
  await page.getByLabel('Filter category').selectOption('food');
  await expect(page.locator('.metrics')).toContainText('$530.00');
  await expect(page.getByRole('region', { name: 'Transactions table' }).getByRole('row')).toHaveCount(4);
  await page.getByText('View spending data table', { exact: true }).click();
  await expect(page.getByRole('table', { name: 'Category spending for the selected filters' })).toContainText('$530.00');
  const summary = await (await request.get('/api/summary?start=2026-12-01&end=2027-01-01&category_id=food')).json() as { expense_cents: number };
  expect(summary.expense_cents).toBe(53000);
  await page.getByLabel('Start date', { exact: true }).fill('2026-12-30');
  await expect(page.getByText('No transactions in this range', { exact: true })).toBeVisible();
  await expect(page.locator('.metrics')).toContainText('$0.00');
  await page.getByLabel('End date (exclusive)').fill('2026-12-29');
  await expect(page.getByRole('alert')).toContainText('End date must be after');
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(page.locator('.metrics')).toContainText('$2,515.00');
});

test('monthly budget zero state and unique persisted updates', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Set budget', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Budget category').selectOption('other');
  await dialog.getByLabel('Monthly limit (USD)').fill('0');
  await dialog.getByRole('button', { name: 'Save budget' }).click();
  await expect(page.getByText('$0.00 available · zero-dollar budget', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Edit Other budget' }).click();
  await dialog.getByLabel('Monthly limit (USD)').fill('99.99');
  await dialog.getByRole('button', { name: 'Save budget' }).click();
  await expect(page.getByText('$99.99 available', { exact: true })).toBeVisible();
  const budgets = await (await request.get('/api/budgets?month=2026-12')).json() as Array<{ category_id: string; amount_cents: number }>;
  expect(budgets.filter(item => item.category_id === 'other')).toEqual([expect.objectContaining({ amount_cents: 9999 })]);
  const removed = await request.delete('/api/budgets/other?month=2026-12', { headers: { Origin: 'http://127.0.0.1:8031', 'X-Requested-With': 'Project100' } });
  expect(removed.status()).toBe(204);
});

test('network error recovery retains a functioning application', async ({ page }) => {
  await page.route('**/api/summary**', route => route.abort('failed'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('We couldn’t load your records.');
  await page.unroute('**/api/summary**');
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.locator('.metrics')).toContainText('$2,515.00');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const width of [375, 768, 1440]) {
  test(`responsive real application, keyboard, accessibility and screenshot at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1100 });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    await expect(page.locator('.metrics')).toContainText('$2,515.00');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
    await expect(page.getByLabel('Description', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await mkdir(resolve('../docs/screenshots'), { recursive: true });
    await page.screenshot({ path: resolve(`../docs/screenshots/finance-${width}.png`), fullPage: true });
    expect(errors).toEqual([]);
  });
}
