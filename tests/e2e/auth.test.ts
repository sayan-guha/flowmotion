import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { afterEach, describe, expect, it } from 'vitest';
import { startStudioServer } from '../../src/renderer/index.js';

describe('Live Studio User Management Playwright E2E', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('completes Admin setup, creates Member, enforces isolated workspaces across reload, and records Audit Log', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-e2e-auth-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const server = await startStudioServer({
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      auth: true,
    });
    cleanups.push(server.close);

    const browser = await chromium.launch({ headless: true });
    cleanups.push(() => browser.close());

    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(server.url, { waitUntil: 'networkidle' });

    // 1. First-run Admin Setup
    await page.getByText('Initial Admin Setup').waitFor({ timeout: 30000 });
    await page.getByLabel('Display Name').fill('Studio Admin');
    await page.getByLabel('Username').fill('admin');
    await page.getByLabel('Email').fill('admin@example.com');
    await page.getByLabel('Password', { exact: true }).fill('AdminPassword123!');
    await page.getByLabel('Confirm Password').fill('AdminPassword123!');
    await page.getByRole('button', { name: 'Create Admin Account' }).click();

    // Admin sees claimed composition HelloFlowmotion
    await page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' }).waitFor({ timeout: 30000 });

    // 2. Create Member 'alice' in Manage Users modal
    await page.getByRole('button', { name: 'User account menu' }).click();
    await page.getByRole('menuitem', { name: 'Manage Users' }).click();
    const userDialog = page.getByRole('dialog', { name: 'User Management' });
    await userDialog.waitFor({ timeout: 5000 });
    await userDialog.getByRole('tab', { name: 'Create User' }).click();
    await userDialog.getByLabel('Display Name').fill('Alice Creator');
    await userDialog.getByLabel('Username').fill('alice');
    await userDialog.getByLabel('Email Address').fill('alice@example.com');
    await userDialog.getByLabel('Initial Password').fill('AlicePass123!');
    await userDialog.getByRole('button', { name: 'Create User' }).click();
    await userDialog.getByText('Created member "alice".').waitFor({ timeout: 5000 });
    await userDialog.getByLabel('Close user management').click();

    // 3. Sign out Admin and sign in as Alice
    await page.getByRole('button', { name: 'User account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign Out' }).click();
    await page.getByText('Workspace Access').waitFor({ timeout: 5000 });

    await page.getByLabel('Username or Email').fill('alice');
    await page.getByLabel('Password', { exact: true }).fill('AlicePass123!');
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Alice does NOT see Admin's HelloFlowmotion; sees clean empty workspace
    await page.getByText('No Videos in Your Workspace Yet').waitFor({ timeout: 10000 });
    expect(await page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' }).count()).toBe(0);

    // 4. Alice creates her own video and reloads
    await page.locator('.fm-stage-pane').getByRole('button', { name: '+ New Video' }).click();
    const newVideoDialog = page.getByRole('dialog', { name: 'Start New Video' });
    await newVideoDialog.getByLabel('Video Name').fill('AliceIntro');
    await newVideoDialog.getByRole('button', { name: 'Start New Video' }).click();

    await page.locator('.fm-comp-item', { hasText: 'AliceIntro' }).waitFor({ timeout: 15000 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('.fm-comp-item', { hasText: 'AliceIntro' }).waitFor({ timeout: 15000 });
    expect(await page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' }).count()).toBe(0);

    // 5. Sign back in as Admin and verify Audit Log records user.create and video.create
    await page.getByRole('button', { name: 'User account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign Out' }).click();
    await page.getByLabel('Username or Email').fill('admin');
    await page.getByLabel('Password', { exact: true }).fill('AdminPassword123!');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await page.getByRole('button', { name: 'User account menu' }).click();
    await page.getByRole('menuitem', { name: 'Manage Users' }).click();
    const adminDialog = page.getByRole('dialog', { name: 'User Management' });
    await adminDialog.getByRole('tab', { name: 'Audit Log' }).click();
    await adminDialog.locator('.fm-audit-action', { hasText: 'video.create' }).first().waitFor({ timeout: 5000 });
    await adminDialog.locator('.fm-audit-action', { hasText: 'user.create' }).first().waitFor({ timeout: 5000 });

    expect(pageErrors).toEqual([]);
  });
});
