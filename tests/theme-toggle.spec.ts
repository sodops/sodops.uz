import { test, expect, type Page } from '@playwright/test';

const background = (page: Page) => page.locator('html').evaluate((el) => getComputedStyle(el).backgroundColor);

test.describe('A wallpaper is a theme', () => {
  test('dark is the default; the chosen wallpaper changes the colours and stays on every page', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    const root = page.locator('html');
    const raster = page.getByRole('button', { name: 'Raster theme' });
    await expect(root).toHaveClass(/dark/);
    const dark = await background(page);

    await page.getByRole('button', { name: 'Colour theme' }).click();
    await raster.click();
    await expect(root).not.toHaveClass(/dark/);
    await expect(raster).toHaveAttribute('aria-pressed', 'true');
    expect(await background(page)).not.toBe(dark);
    await page.keyboard.press('Escape');
    await expect(raster).toBeHidden();

    await page.locator('nav[aria-label="Main navigation"] a[href="/blog"]').click();
    await expect(page).toHaveURL(/\/blog/);
    await expect(root).not.toHaveClass(/dark/);
    expect(await background(page)).not.toBe(dark);
  });

  test('the command palette switches to the next wallpaper', async ({ page }) => {
    await page.goto('/blog');
    await page.getByRole('button', { name: /Open command palette/i }).click();
    const dialog = page.getByRole('dialog', { name: 'Command Palette' });
    const input = dialog.getByRole('combobox');
    await input.fill('theme');
    await input.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-wall', 'taxi');
  });
});
