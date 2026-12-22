import { test, expect } from '@playwright/test';

test.describe('Visual content editor security and rendering', () => {
  test('unauthenticated visitors never receive active pencil controls', async ({ page }) => {
    await page.goto('/?edit=1');
    await expect(page.getByRole('heading', { level: 1 })).toContainText("I run servers");
    await expect(page.locator('[data-edit-key="home.headline"]')).toBeVisible();
    await expect(page.locator('.visual-editor-pencil')).toHaveCount(0);
    const api = await page.request.get('/api/admin/content');
    expect([401,403]).toContain(api.status());
  });

  test('site pages contain editable slots without exposing editing buttons publicly', async ({ page }) => {
    const pages: Array<[string,string]> = [
      ['/', 'home.headline'],
      ['/', 'home.work'],
      ['/uses', 'uses.cloud.0.name'],
      ['/now', 'now.engineering.body'],
      ['/projects', 'projects.description'],
      ['/blog', 'blog.description'],
    ];
    for (const [path,key] of pages) {
      await page.goto(path);
      await expect(page.locator('[data-edit-key="' + key + '"]')).toBeVisible();
      await expect(page.locator('.visual-editor-pencil')).toHaveCount(0);
    }
  });

  test('admin endpoints reject unauthorized PUT and invalid origin', async ({ page }) => {
    const response = await page.request.put('/api/admin/content', {
      headers: {'Origin':'https://evil.example','Content-Type':'application/json'},
      data: {key:'home.headline',value:'attacker'},
    });
    expect([401,403]).toContain(response.status());
  });
  test('authorized editing mode opens a pencil dialog and saves content', async ({ page }) => {
    let saved: { key: string; value: string } | undefined;
    await page.route('**/admin/api/content', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200, contentType: 'application/json',
          body: JSON.stringify({
            defaults: {'home.headline': 'I run servers and build Linux tools.'},
            overrides: {},
          }),
        });
        return;
      }
      if (route.request().method() === 'PUT') {
        saved = route.request().postDataJSON();
        await route.fulfill({
          status: 200, contentType: 'application/json',
          body: JSON.stringify({ok:true,...saved}),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/?edit=1');
    const pencil = page.getByRole('button', { name: 'Edit home.headline' });
    await expect(pencil).toBeVisible();
    await pencil.click();
    const dialog = page.getByRole('dialog', { name: 'Edit home.headline' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('textbox', {name:'New text for home.headline'}).fill('Hello from visual CMS');
    await dialog.getByRole('button', { name: 'Save changes' }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', {level:1})).toContainText('Hello from visual CMS');
    expect(saved).toEqual({key:'home.headline',value:'Hello from visual CMS'});
  });

});
