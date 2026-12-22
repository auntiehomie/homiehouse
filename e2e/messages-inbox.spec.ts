import { expect, test } from '@playwright/test';

test('Messages shows the inbox and a pencil button that opens a new message', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hh_migration_guide_v1', 'dismissed');
  });
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/search-users?**', route => route.fulfill({
    json: { users: [{ fid: 42, username: 'friend', display_name: 'A Friend' }] },
  }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/messages', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'Messages', exact: true })).toBeVisible();
  await expect(page.getByText('No messages yet')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Encrypted message test' })).toHaveCount(0);
  await expect(page.getByText(/Route:/)).toHaveCount(0);

  await page.getByRole('button', { name: 'New message' }).click();
  await expect(page.getByRole('heading', { name: 'New message' })).toBeVisible();
  await page.getByLabel('To', { exact: true }).fill('@fri');
  await page.getByRole('button', { name: /A Friend/ }).click();
  await expect(page.getByText('@friend')).toBeVisible();
  await page.getByLabel('Message', { exact: true }).fill('hello');
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();

  await page.getByRole('button', { name: 'Back to messages' }).click();
  await expect(page.getByRole('heading', { name: 'Messages', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('A profile link opens a new message to that person', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hh_migration_guide_v1', 'dismissed');
  });
  const origin = new URL(baseURL!).origin;
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.route('**/api/profile?**', route => route.fulfill({
    json: { user: { fid: 42, username: 'friend', display_name: 'A Friend' } },
  }));
  await page.goto('/messages?recipient=42', { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'New message' })).toBeVisible();
  await expect(page.getByText('A Friend')).toBeVisible();
});
