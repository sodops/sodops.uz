import { test, expect } from '@playwright/test';
import { assertNoHorizontalOverflow } from './test-helper';

test.describe('UI/UX refresh regressions', () => {
  test('homepage offers primary portfolio and contact actions', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'See my work' })).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Code on GitHub: wallctl' })).toHaveAttribute('href', 'https://github.com/sodops/wallctl');
    await expect(page.locator('main').getByRole('link', { name: 'me@sodops.uz' })).toHaveAttribute('href', 'mailto:me@sodops.uz');
  });

  test('published pages are free from placeholder copy', async ({ page }) => {
    for (const route of ['/uses', '/now']) {
      await page.goto(route);
      await expect(page.locator('body')).not.toContainText('TODO(sodiq)');
      await assertNoHorizontalOverflow(page);
    }
  });

  test('mobile navigation and theme controls remain usable at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/');
    await assertNoHorizontalOverflow(page);
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
    const theme = page.getByRole('button', { name: 'Toggle theme' });
    await expect(theme).toBeVisible();
    const bounds = await theme.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.width).toBeGreaterThanOrEqual(44);
    expect(bounds!.height).toBeGreaterThanOrEqual(44);
  });

  test('command palette Tab reaches controls without escaping dialog', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Open command palette/i }).click();
    const dialog = page.getByRole('dialog', { name: 'Command Palette' });
    await expect(dialog).toBeVisible();
    const search = dialog.getByRole('combobox');
    await search.fill('project');
    await search.press('Tab');
    const activeWithinModal = await dialog.evaluate((node) => node.contains(document.activeElement));
    expect(activeWithinModal).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('unknown blog tags explain filtered empty state', async ({ page }) => {
    await page.goto('/blog?tag=non-existent-tag-ui-qa');
    await expect(page.getByText(/No posts found for #non-existent-tag-ui-qa/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /Clear filter/i })).toBeVisible();
  });

  test('a phone on its side shows the headline on the first screen', async ({ page }) => {
    await page.setViewportSize({ width: 812, height: 375 });
    for (const route of ['/', '/no-such-page']) {
      await page.goto(route);
      const box = await page.locator('h1').boundingBox();
      expect(box!.y + box!.height).toBeLessThan(375);
      const nav = await page.locator('nav[aria-label="Main navigation"]').boundingBox();
      expect(box!.y).toBeGreaterThanOrEqual(nav!.y + nav!.height);
    }
  });

  test('snow holds still on battery until the visitor starts it', async ({ page }) => {
    await page.addInitScript(() => {
      Object.assign(navigator, { getBattery: async () => Object.assign(new EventTarget(), { charging: false }) });
    });
    await page.goto('/');
    const button = page.locator('[data-snow]');
    await expect(page.locator('[data-snow-note]')).toContainText('on battery');
    await expect(button).toHaveText('Let it snow');
    await button.click();
    await expect(button).toHaveText('Stop the snow');
  });
});
