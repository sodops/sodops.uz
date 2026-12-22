import { test, expect } from '@playwright/test';
import { setupPageGuards } from './test-helper';

test.describe('Home page: the scene and the projects', () => {
  test('the work, a contact and a project page are each one step away', async ({ page }) => {
    const verify = setupPageGuards(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'See my work' }).click();
    await expect(page.getByRole('heading', { name: 'Selected work' })).toBeInViewport();
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(nav.getByRole('link', { name: 'Projects' })).toBeInViewport(); // the navigation follows the page
    await page.getByRole('link', { name: 'How it works: AI HOME' }).click();
    await expect(page).toHaveURL(/\/projects\/ai-home$/);
    await expect(page.getByRole('heading', { name: 'The problem' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Code on GitHub' })).toHaveAttribute('href', 'https://github.com/sodops/AI-Home');
    await nav.getByRole('link', { name: 'Contact' }).click();
    await expect(page.locator('#contact-email')).toBeInViewport();
    await verify();
  });

  test('an unknown project is a 404', async ({ page }) => {
    const response = await page.goto('/projects/no-such-project');
    expect(response?.status()).toBe(404);
  });

  test('a drag cuts the sky along the drawn line', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.scene')).toHaveClass(/is-cut/);
    const half = page.locator('.scene__half--up');
    const before = await half.evaluate((e) => (e as HTMLElement).style.clipPath);
    const h = page.viewportSize()!.height;
    await page.mouse.move(200, h * 0.6);
    await page.mouse.down();
    await page.mouse.move(900, h * 0.75, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => half.evaluate((e) => (e as HTMLElement).style.clipPath)).not.toBe(before);
    await expect(page.locator('.scene')).toHaveClass(/is-cut/);
  });

  test('every project answers', async ({ page }) => {
    const verify = setupPageGuards(page);
    const at = (repo: string) => page.locator(`[data-demo="${repo}"]`);
    const open = (slug: string) => page.goto(`/projects/${slug}`);

    await open('wallctl');
    await at('wallctl').getByRole('button', { name: 'Unplug the charger' }).click();
    await expect(at('wallctl').locator('[data-power-label]')).toHaveText('BAT');

    await open('ai-home');
    await at('AI-Home').getByRole('button', { name: 'Overload the server' }).click();
    await expect(at('AI-Home')).toHaveAttribute('data-severity', 'CRITICAL');
    await expect(at('AI-Home').locator('[data-say]')).toContainText('Caught on reading 1');

    await open('anki-formatter');
    const anki = at('anki-formatter');
    await anki.locator('[data-flip]').click();
    await anki.getByRole('button', { name: /Good/ }).click();
    await expect(anki.locator('[data-say]')).toContainText('comes back in 10 min');

    await open('nix-flake-gnome');
    await at('nix-flake-gnome').locator('[data-nix="blur"]').click();
    await expect(at('nix-flake-gnome').locator('[data-gnome]')).not.toHaveAttribute('data-gnome', /blur/);

    await open('nm2vbot');
    const bot = at('nm2vbot');
    await bot.scrollIntoViewIfNeeded();
    await expect(bot.locator('[data-say]')).toBeVisible();
    await bot.getByRole('button', { name: 'Send it to the bot' }).click();
    await expect(bot.locator('[data-say]')).toContainText('1:00');

    await open('wpe');
    const wpe = at('wpe');
    await wpe.locator('input').fill('wpe start 1002');
    await wpe.locator('input').press('Enter');
    await expect(wpe.locator('[data-out]')).toContainText('Starting wallpaper (ID: 1002)');

    await open('talim');
    const quiz = at('talim');
    for (const answer of [1, 0, 2, 1, 0]) await quiz.locator(`fieldset:not([hidden]) [data-answer="${answer}"]`).click();
    await expect(quiz.locator('[data-cert]')).toBeVisible(); // four of five is 80%
    await expect(quiz.locator('[data-pct]')).toHaveText('80%');
    await verify();
  });
});
