import { test, expect } from '@playwright/test';
import { setupPageGuards } from './test-helper';
import { OPEN_SOURCE_PROJECTS, projectPath } from '../src/lib/open-source-projects';
import { strings } from '../src/lib/strings';

test.describe('Home page: workspaces and Overview', () => {
  test('Overview opens from the button and the key, and a click enters a workspace', async ({ page }) => {
    const verify = setupPageGuards(page);
    await page.goto('/');
    const root = page.locator('html');
    await page.getByRole('link', { name: 'See the work' }).click();
    await expect(root).toHaveClass(/overview/);
    await page.keyboard.press('Escape');
    await expect(root).not.toHaveClass(/overview/);
    await page.keyboard.press('o');
    await expect(root).toHaveClass(/overview/);
    await page.goBack(); // Back closes Overview, it does not leave the site
    await expect(root).not.toHaveClass(/overview/);
    await expect(page).toHaveURL(/\/(#[\w-]+)?$/);
    await verify();
  });

  test('typing "o" in the search does not open Overview', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Open command palette/i }).click();
    await page.getByRole('combobox').pressSequentially('voice bot');
    await expect(page.locator('html')).not.toHaveClass(/overview/);
    await expect(page.getByRole('dialog').getByText('Audio to Voice Bot')).toBeVisible();
  });

  test('a phone gets the workspaces as cards', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('link', { name: 'All work' }).click();
    await expect(page.locator('html')).toHaveClass(/overview/);
  });

  test('the work and a contact are each one step away', async ({ page }) => {
    const verify = setupPageGuards(page);
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'See the work' })).toBeInViewport();
    await expect(page.locator('main').getByRole('link', { name: 'me@sodops.uz' }).first()).toHaveAttribute('href', 'mailto:me@sodops.uz');
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Services' }).click();
    await expect(page.getByRole('heading', { name: /Tell me what is broken/ })).toBeInViewport();
    const { github, telegram, linkedin } = strings.site;
    for (const href of [github, telegram, linkedin]) await expect(page.locator(`#contact a[href="${href}"]`)).toBeVisible();
    const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(jsonLd.flatMap((t) => JSON.parse(t)['@graph']).find((d) => d['@type'] === 'Person').sameAs).toEqual([github, telegram, linkedin]);
    // the workspace starts right under the bar, with nothing of the one before it
    await expect.poll(() => page.evaluate(() => Math.round(document.querySelector('#services')!.getBoundingClientRect().top - document.querySelector('.bar')!.getBoundingClientRect().bottom))).toBe(0);
    await verify();
  });

  test('the load test raises an alert, and the cards follow the scheduler', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Run a load test' }).click();
    await expect(page.locator('#home [data-severity]')).toHaveText(/WARNING|CRITICAL/, { timeout: 15000 });
    const good = page.locator('[data-anki] ~ .grades [data-q="3"], .grades [data-q="3"]').first();
    await expect(good.locator('small')).toHaveText('27 days'); // four times "Good" are already played
  });

  test('every project has a page of its own, linked from the home page', async ({ page, request }) => {
    await page.goto('/');
    for (const project of OPEN_SOURCE_PROJECTS) {
      const path = projectPath(project);
      await expect(page.locator(`main a[href="${path}"]`).first()).toBeAttached();
      const html = await (await request.get(path)).text();
      expect(html.match(/<title>([^<]*)/)![1].trim()).toBe(`${project.name}: ${project.kind} - sodops.uz`);
      expect(html).toContain('<h1');
      expect(html).not.toContain('<!--uptime-->');
    }
    expect((await request.get('/projects/no-such-project')).status()).toBe(404);
  });
});
