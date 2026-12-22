import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const ROUTES = ['/', '/blog', '/projects', '/projects/ai-home', '/projects/anki-formatter', '/projects/wpe', '/uses', '/now', '/404'];

async function settled(page: import('@playwright/test').Page) {
  await page.waitForTimeout(400); // the wallpaper and its colours are set by scripts
}

test.describe('A11y: Axe-Core WCAG AA Compliance', () => {
  for (const route of ROUTES) {
    test(`axe audit on ${route} (Desktop, light wallpaper)`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('wall', 'raster'));
      await page.goto(route);
      await page.waitForLoadState('domcontentloaded');
      await settled(page);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const seriousViolations = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical'
      );

      expect(
        seriousViolations,
        `Axe violations on ${route}: ${JSON.stringify(seriousViolations, null, 2)}`
      ).toEqual([]);
    });

    test(`axe audit on ${route} (Mobile 360px, dark wallpaper)`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(route);
      await page.waitForLoadState('domcontentloaded');
      await settled(page);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const seriousViolations = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical'
      );

      expect(
        seriousViolations,
        `Axe violations on ${route} (dark 360px): ${JSON.stringify(seriousViolations, null, 2)}`
      ).toEqual([]);
    });
  }

  test('axe audit of the open Overview', async ({ page }) => {
    await page.goto('/#overview');
    await expect(page.locator('html')).toHaveClass(/overview/);
    await settled(page);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });

  test('Skip Link is present, functional, and navigates to #main-content', async ({ page }) => {
    await page.goto('/');
    const skipLink = page.locator('a[href="#main-content"]');
    await expect(skipLink).toBeAttached();

    // Tab to skip link
    await page.keyboard.press('Tab');
    await expect(skipLink).toBeFocused();

    // Trigger skip link
    await page.keyboard.press('Enter');
    const mainEl = page.locator('#main-content');
    await expect(mainEl).toBeVisible();
  });
});
