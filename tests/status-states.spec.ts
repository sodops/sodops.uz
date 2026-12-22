import { test, expect } from '@playwright/test';
import { setupPageGuards } from './test-helper';

test.describe('Status States & Uptime Visualization QA', () => {
  test('renders status page, verifies paused exclusion and bar tooltips', async ({ page }) => {
    const verifyGuards = setupPageGuards(page);
    await page.goto('/projects');

    // 1. Check page title & header
    await expect(page.locator('h1')).toContainText('Projects');

    // 2. Banner assertion
    const banner = page.locator('section').first();
    await expect(banner).toBeVisible();

    // Projects come from D1. CI has an empty database, so 3 and 4 only run where projects exist.
    // 3. A paused project says so and shows no uptime lines
    for (const paused of await page.locator('article', { hasText: 'It is not being checked' }).all()) {
      await expect(paused).toContainText(/coming soon/i);
      await expect(paused.locator('.days')).toHaveCount(0);
    }

    // 4. Uptime is one line per day, each with its own figures, and a summary for screen readers
    for (const days of await page.locator('.days').all()) {
      await expect(days).toHaveAttribute('role', 'img');
      await expect(days).toHaveAttribute('aria-label', /Last 30 days.*degraded.*outage/);
      await expect(days.locator('span')).toHaveCount(30);
      await expect(days.locator('span').last()).toHaveAttribute('title', /^\d{4}-\d\d-\d\d: /);
    }

    // 5. Take screenshot of status states for QA report
    await page.screenshot({ path: 'qa-report/screenshots/status-projects.png', fullPage: true });

    await verifyGuards();
  });
});
