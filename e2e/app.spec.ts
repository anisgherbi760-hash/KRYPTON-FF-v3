import { expect, test } from '@playwright/test';

async function dismissIntroIfPresent(page: import('@playwright/test').Page) {
  await page.waitForTimeout(400);
  const skipBtn = page.getByRole('button', { name: /تخطي|skip|دخول|enter/i }).first();
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click();
    await page.waitForTimeout(350);
  }
}

test.describe('KRYPTON FF Responsive, Comparison Modal & Admin E2E', () => {
  test('renders cleanly with zero horizontal overflow in Arabic (RTL) and English (LTR) across 390px and 1440px', async ({
    page,
  }) => {
    // 1. Mobile 390x844 Arabic RTL
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await dismissIntroIfPresent(page);

    const rtlDir = await page.evaluate(() => document.documentElement.dir);
    expect(rtlDir).toBe('rtl');
    const mobileRtlOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(mobileRtlOverflow).toBe(true);

    // 2. Desktop 1440x900 Arabic RTL
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    const desktopRtlOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(desktopRtlOverflow).toBe(true);

    // 3. Switch to English LTR via localStorage + reload
    await page.evaluate(() => {
      window.localStorage.setItem('krypton_lang', 'en');
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await dismissIntroIfPresent(page);

    const ltrDir = await page.evaluate(() => document.documentElement.dir);
    expect(ltrDir).toBe('ltr');
    const desktopLtrOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(desktopLtrOverflow).toBe(true);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const mobileLtrOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(mobileLtrOverflow).toBe(true);
  });

  test('Comparison Modal opens unclipped via portal and renders equal-sized stacked (390px) and side-by-side (1440px) buttons', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('krypton_lang', 'en');
    });

    // Desktop check first
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await dismissIntroIfPresent(page);

    await page.getByRole('button', { name: 'FF Checker', exact: true }).click();
    const compareCardBtn = page.getByRole('button', { name: /Player Comparison/i });
    await expect(compareCardBtn).toBeVisible();
    await compareCardBtn.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const dialogBox = await dialog.boundingBox();
    expect(dialogBox).not.toBeNull();
    expect(dialogBox!.y).toBeGreaterThanOrEqual(0);

    const addBtn = dialog.getByRole('button', { name: /Add Player/i });
    const startBtn = dialog.getByRole('button', { name: /Compare Accounts/i });
    await expect(addBtn).toBeVisible();
    await expect(startBtn).toBeVisible();

    const desktopAddBox = await addBtn.boundingBox();
    const desktopStartBox = await startBtn.boundingBox();
    expect(desktopAddBox).not.toBeNull();
    expect(desktopStartBox).not.toBeNull();
    expect(Math.abs(desktopAddBox!.height - desktopStartBox!.height)).toBeLessThanOrEqual(2);
    expect(Math.abs(desktopAddBox!.width - desktopStartBox!.width)).toBeLessThanOrEqual(2);
    // Side by side on desktop
    expect(Math.abs(desktopAddBox!.y - desktopStartBox!.y)).toBeLessThanOrEqual(2);

    // Switch to Mobile 390x844 while dialog is open
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);

    const mobileDialogBox = await dialog.boundingBox();
    expect(mobileDialogBox).not.toBeNull();
    expect(mobileDialogBox!.y).toBeGreaterThanOrEqual(0);

    const mobileAddBox = await addBtn.boundingBox();
    const mobileStartBox = await startBtn.boundingBox();
    expect(mobileAddBox).not.toBeNull();
    expect(mobileStartBox).not.toBeNull();
    expect(Math.abs(mobileAddBox!.height - mobileStartBox!.height)).toBeLessThanOrEqual(2);
    expect(Math.abs(mobileAddBox!.width - mobileStartBox!.width)).toBeLessThanOrEqual(2);
    // Stacked vertically on mobile
    expect(mobileStartBox!.y).toBeGreaterThan(mobileAddBox!.y + mobileAddBox!.height - 2);

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(noOverflow).toBe(true);
  });

  test('Admin Dashboard /admin displays KPIs, responsive users with plugin toggle & pagination, and resolvable error logs without exposing secrets', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('krypton_lang', 'en');
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await dismissIntroIfPresent(page);

    // Authenticate as seeded admin using real /api/auth/login endpoint inside browser context
    const loginResult = await page.evaluate(async () => {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: 'admin@krypton-e2e.test',
          password: 'AdminPass#1234',
        }),
      });
      return { status: res.status, body: await res.json() };
    });
    expect(loginResult.status).toBe(200);

    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'en', exact: true }).click();

    // Overview KPIs
    await expect(page.getByText('Total Checks')).toBeVisible();
    await expect(page.getByText('Success Rate')).toBeVisible();
    await expect(page.getByText('Avg Response Time')).toBeVisible();

    // Users section: desktop table, cursor pagination (25/page), and plugin access toggle
    await page.getByRole('button', { name: 'Users', exact: true }).click();
    await expect(page.locator('table').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Load More Users/i })).toBeVisible();

    // Toggle plugin permission on first row
    const restrictedBtn = page.getByRole('button', { name: 'Restricted', exact: true }).first();
    await expect(restrictedBtn).toBeVisible();
    await restrictedBtn.click();
    await expect(page.getByText(/Plugin access enabled/i)).toBeVisible();

    // Mobile 390px view renders mobile cards cleanly with zero horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await expect(page.locator('table').first()).toBeHidden();
    const adminMobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
    );
    expect(adminMobileOverflow).toBe(true);

    // Back to desktop 1440px and test Error Logs "تم الحل" button
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Error Logs', exact: true }).click();
    await expect(page.getByRole('cell', { name: /Simulated upstream 503 outage/i })).toBeVisible();

    const resolveBtn = page.locator('table').getByRole('button', { name: 'تم الحل', exact: true }).first();
    await expect(resolveBtn).toBeVisible();
    await resolveBtn.click();
    await expect(page.locator('table').getByText('تم الحل').first()).toBeVisible();

    // Check FF API Manager exposes env var name without exposing plaintext secret value
    await page.getByRole('button', { name: 'FF API Manager', exact: true }).click();
    await expect(page.getByText(/FREEFIRE_COMMUNITY_API_KEY/).first()).toBeVisible();
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('ffc_e2e_test_placeholder_key');
  });
});
