import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { afterEach, describe, expect, it } from 'vitest';
import { startStudioServer } from '../../src/renderer/index.js';

describe('Live Studio Playwright E2E', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('lists compositions, renders on stage, and plays frames in Studio', async () => {
    const server = await startStudioServer({
      entryPoint: resolve('examples/basic/src/index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);

    const browser = await chromium.launch({ headless: true });
    cleanups.push(() => browser.close());

    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(server.url, { waitUntil: 'networkidle' });

    const firstComp = page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' });
    await firstComp.waitFor({ timeout: 15000 });
    await firstComp.click();
    await page.waitForSelector('.fm-meta-pill:has-text("HelloFlowmotion")', { timeout: 10000 });

    const filterInput = page.getByPlaceholder('Filter compositions...');
    await filterInput.fill('SpinningBadge');
    await page.locator('.fm-comp-item', { hasText: 'SpinningBadge' }).waitFor({ timeout: 5000 });
    await filterInput.fill('ProductLaunchIntro');
    await page.locator('.fm-comp-item', { hasText: 'ProductLaunchIntro' }).waitFor({ timeout: 5000 });
    await filterInput.fill('');

    expect(await page.locator('.fm-error-box').allTextContents()).toEqual([]);

    const playBtn = page.getByRole('button', { name: 'Play' });
    await playBtn.click();
    await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 5000 });

    await page.waitForTimeout(350);
    const frameReadout = await page.locator('.fm-stage-pane').innerText();
    expect(frameReadout).not.toContain('0 / 119 (00:00:00)');

    await filterInput.fill('ProductLaunchIntro');
    await page.locator('.fm-comp-item', { hasText: 'ProductLaunchIntro' }).click();
    await page.waitForSelector('.fm-meta-pill:has-text("ProductLaunchIntro")', { timeout: 5000 });

    expect(pageErrors).toEqual([]);
    expect(await page.locator('.fm-error-box').allTextContents()).toEqual([]);
  });

  it('generates a composition via AI Chat, switches & plays on Preview click, and reverts on Undo', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-studio-live-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });
    const originalRoot = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');

    const newCompCode = `import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'flowmotion';

export function LivePreviewDemo() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps });
  return (
    <AbsoluteFill style={{ backgroundColor: '#1e1b4b', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ transform: \`scale(\${s})\`, color: '#fff', fontSize: 54, fontWeight: 800 }}>
        LivePreviewDemo
      </div>
    </AbsoluteFill>
  );
}
`;

    const updatedRootCode = originalRoot
      .replace(
        "import { SpinningBadge } from './compositions/SpinningBadge.js';",
        "import { SpinningBadge } from './compositions/SpinningBadge.js';\nimport { LivePreviewDemo } from './compositions/LivePreviewDemo.js';",
      )
      .replace(
        '    </Folder>',
        `      <Composition
        id="LivePreviewDemo"
        component={LivePreviewDemo}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={60}
      />
    </Folder>`,
      );

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider }) => ({
        provider,
        model: 'mock-live-model',
        text: JSON.stringify({
          explanation: 'Created LivePreviewDemo composition.',
          compositionId: 'LivePreviewDemo',
          files: [
            { path: 'src/compositions/LivePreviewDemo.tsx', content: newCompCode },
            { path: 'src/Root.tsx', content: updatedRootCode },
          ],
        }),
      }),
    });
    cleanups.push(server.close);

    const browser = await chromium.launch({ headless: true });
    cleanups.push(() => browser.close());

    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(server.url, { waitUntil: 'networkidle' });
    const helloBtn = page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' });
    await helloBtn.waitFor({ timeout: 15000 });
    await helloBtn.click();
    await page.waitForSelector('.fm-meta-pill:has-text("HelloFlowmotion")', { timeout: 10000 });

    const chatInput = page.getByPlaceholder(/Describe a video to create or edit/i);
    await chatInput.fill('Create LivePreviewDemo');
    await page.getByRole('button', { name: 'Generate Video' }).click();

    await page.getByRole('button', { name: 'Preview LivePreviewDemo' }).waitFor({ timeout: 15000 });
    await page.locator('.fm-comp-item', { hasText: 'LivePreviewDemo' }).waitFor({ timeout: 15000 });
    await page.waitForSelector('.fm-meta-pill:has-text("LivePreviewDemo")', { timeout: 15000 });

    // Pause LivePreviewDemo, scrub forward, then click Preview in its persistent AI Chat to rewind & play
    const pauseBtn = page.getByRole('button', { name: 'Pause' });
    if ((await pauseBtn.count()) > 0) {
      await pauseBtn.click();
    }
    const slider = page.locator('.fm-player-wrap input[type="range"]');
    await slider.fill('20');

    await page.getByRole('button', { name: 'Preview LivePreviewDemo' }).click();
    await page.waitForSelector('.fm-meta-pill:has-text("LivePreviewDemo")', { timeout: 10000 });
    await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 5000 });

    // Click Undo Changes and confirm file is removed from disk
    await page.getByRole('button', { name: 'Undo Changes' }).click();
    await page.getByRole('button', { name: 'Reverted' }).waitFor({ timeout: 10000 });
    expect(existsSync(join(workDir, 'src', 'compositions', 'LivePreviewDemo.tsx'))).toBe(false);

    expect(pageErrors).toEqual([]);
  });

  it('inspects paused scene elements in bottom tray and selects an element on stage for targeted editing', async () => {
    const server = await startStudioServer({
      entryPoint: resolve('examples/basic/src/index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);

    const browser = await chromium.launch({ headless: true });
    cleanups.push(() => browser.close());

    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(server.url, { waitUntil: 'networkidle' });

    const helloBtn = page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' });
    await helloBtn.waitFor({ timeout: 15000 });
    await helloBtn.click();
    await page.waitForSelector('.fm-meta-pill:has-text("HelloFlowmotion")', { timeout: 10000 });

    const tray = page.getByLabel('Scene Elements WYSIWYG Tray');
    await tray.waitFor({ timeout: 15000 });

    // Step forward to frame 20 so title and logo are visible
    const slider = page.locator('.fm-player-wrap input[type="range"]');
    await slider.fill('20');

    const titleCard = tray.locator('.fm-tray-card', { hasText: 'Flowmotion' });
    await titleCard.waitFor({ timeout: 5000 });
    expect(await tray.locator('.fm-tray-card', { hasText: 'logo.svg' }).count()).toBeGreaterThan(0);

    // Click the element card -> selects it in tray, opens Edit Text popup, highlights on stage, and locks target in AI Chat
    await titleCard.click();
    const popup = page.getByRole('dialog', { name: 'Edit Text Content' });
    await popup.waitFor({ timeout: 5000 });
    expect(await popup.getByLabel('Text content').inputValue()).toBe('Flowmotion');
    await tray.getByPlaceholder(/Prompt to change only "Flowmotion"/i).waitFor({ timeout: 5000 });
    await page.locator('.fm-right-panel .fm-target-pill', { hasText: 'Flowmotion' }).waitFor({
      timeout: 5000,
    });
    expect(await page.locator('.fm-wy-handle').count()).toBe(4);

    expect(pageErrors).toEqual([]);
  });

  it('creates new video non-destructively, persists chat & files per video across reload, and opens More... library popup', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-studio-new-video-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider }) => ({
        provider,
        model: 'mock-chat-model',
        text: JSON.stringify({
          explanation: 'Saved guidance on HelloFlowmotion.',
          files: [],
        }),
      }),
    });
    cleanups.push(server.close);

    const browser = await chromium.launch({ headless: true });
    cleanups.push(() => browser.close());

    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(server.url, { waitUntil: 'networkidle' });
    const helloBtn = page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' });
    await helloBtn.waitFor({ timeout: 15000 });
    await helloBtn.click();
    await page.waitForSelector('.fm-meta-pill:has-text("HelloFlowmotion")', { timeout: 10000 });

    // 1. Prompt AI Chat on HelloFlowmotion so it persists a conversation for HelloFlowmotion
    const chatInput = page.getByPlaceholder(/Describe a video to create or edit/i);
    await chatInput.fill('HelloFlowmotion persistent prompt');
    await page.getByRole('button', { name: 'Generate Video' }).click();
    await page.getByText('Saved guidance on HelloFlowmotion.').waitFor({ timeout: 10000 });

    // 2. Click + New Video -> creates FreshVideo WITHOUT removing HelloFlowmotion or SpinningBadge
    await page.getByRole('button', { name: '+ New Video' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start New Video' });
    await dialog.waitFor({ timeout: 5000 });
    await dialog.getByLabel('Video Name').fill('FreshVideo');
    await dialog.getByRole('button', { name: 'Start New Video' }).click();

    await page.waitForSelector('.fm-meta-pill:has-text("FreshVideo")', { timeout: 15000 });
    await page.locator('.fm-comp-item', { hasText: 'FreshVideo' }).waitFor({ timeout: 15000 });
    expect(await page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' }).count()).toBe(1);

    // New video starts with clean chat while old prompt stays isolated to HelloFlowmotion
    await page.getByText('Started new video "FreshVideo"').waitFor({ timeout: 5000 });
    expect(await page.getByText('HelloFlowmotion persistent prompt').count()).toBe(0);

    // 3. Reload the browser page completely, switch to HelloFlowmotion, and confirm persistent conversation loads from disk
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' }).waitFor({ timeout: 15000 });
    await page.locator('.fm-comp-item', { hasText: 'HelloFlowmotion' }).click();
    await page.getByText('HelloFlowmotion persistent prompt').waitFor({ timeout: 10000 });
    await page.getByText('Saved guidance on HelloFlowmotion.').waitFor({ timeout: 10000 });

    // 4. Create 2 more videos so total exceeds 10 -> sidebar caps at 10 and shows More... popup with search/filters
    for (const extraName of ['ExtraReelOne', 'ExtraReelTwo']) {
      await page.getByRole('button', { name: '+ New Video' }).click();
      const d = page.getByRole('dialog', { name: 'Start New Video' });
      await d.waitFor({ timeout: 5000 });
      await d.getByLabel('Video Name').fill(extraName);
      await d.getByRole('button', { name: 'Start New Video' }).click();
      await page.waitForSelector(`.fm-meta-pill:has-text("${extraName}")`, { timeout: 15000 });
    }

    expect(await page.locator('.fm-comp-item').count()).toBe(10);
    await page.getByRole('button', { name: /More\.\.\./i }).click();
    const libraryDialog = page.getByRole('dialog', { name: 'All Videos' });
    await libraryDialog.waitFor({ timeout: 5000 });
    await libraryDialog.getByLabel('Search videos').fill('SpinningBadge');
    await libraryDialog.getByRole('button', { name: 'Open' }).click();
    await page.waitForSelector('.fm-meta-pill:has-text("SpinningBadge")', { timeout: 10000 });

    expect(pageErrors).toEqual([]);
  });

  it('deletes a composition with Undo and exports SpinningBadge to MP4 from Studio UI', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-studio-del-export-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);

    const browser = await chromium.launch({ headless: true });
    cleanups.push(() => browser.close());

    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(server.url, { waitUntil: 'networkidle' });
    await page.locator('.fm-comp-item').first().waitFor({ timeout: 15000 });
    await page.getByPlaceholder('Filter compositions...').fill('SpinningBadge');
    await page.locator('.fm-comp-item', { hasText: 'SpinningBadge' }).waitFor({ timeout: 15000 });

    // 1. Delete SpinningBadge from sidebar and restore with Undo Delete
    const badgeRow = page.locator('.fm-comp-row', { hasText: 'SpinningBadge' });
    await badgeRow.hover();
    await badgeRow.getByRole('button', { name: 'Delete SpinningBadge' }).click();

    const delDialog = page.getByRole('dialog', { name: 'Delete Composition' });
    await delDialog.waitFor({ timeout: 5000 });
    await delDialog.getByRole('button', { name: 'Delete Composition' }).click();

    await page.getByText('Deleted "SpinningBadge"').waitFor({ timeout: 10000 });
    await page.waitForFunction(
      () => !document.body.innerText.includes('SpinningBadge · 320×320'),
      undefined,
      { timeout: 10000 },
    );
    expect(existsSync(join(workDir, 'src', 'compositions', 'SpinningBadge.tsx'))).toBe(false);

    await page.getByRole('button', { name: 'Undo Delete' }).click();
    await page.locator('.fm-comp-item', { hasText: 'SpinningBadge' }).waitFor({ timeout: 15000 });
    expect(existsSync(join(workDir, 'src', 'compositions', 'SpinningBadge.tsx'))).toBe(true);

    // 2. Select SpinningBadge and export it to MP4
    await page.locator('.fm-comp-item', { hasText: 'SpinningBadge' }).click();
    await page.waitForSelector('.fm-meta-pill:has-text("SpinningBadge")', { timeout: 5000 });

    await page.getByRole('button', { name: 'Export MP4' }).click();
    const exportDialog = page.getByRole('dialog', { name: 'Export Video' });
    await exportDialog.waitFor({ timeout: 5000 });
    await exportDialog.getByLabel('End Frame').fill('9');
    await exportDialog.getByRole('button', { name: 'Export MP4' }).click();

    await exportDialog.getByRole('link', { name: 'Download MP4' }).waitFor({ timeout: 30000 });
    expect(existsSync(join(workDir, 'out', 'SpinningBadge.mp4'))).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  it('auto-generates voiceover narration on new video, lists narration elements in tray, and edits text/voice/startFrame', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-studio-autonarr-e2e-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    let ttsCount = 0;
    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiTtsOverride: async ({ projectRoot, voice, startFrame }) => {
        ttsCount++;
        const dir = join(projectRoot, 'public', 'narration');
        await mkdir(dir, { recursive: true });
        const name = `e2e-nar-${ttsCount}-f${startFrame ?? 0}.mp3`;
        const absPath = join(dir, name);
        await writeFile(absPath, Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00]));
        return {
          absPath,
          publicPath: `narration/${name}`,
          audioUrl: `/narration/${name}`,
          voice: voice ?? 'coral',
          model: 'gpt-4o-mini-tts',
          durationSeconds: 1.5,
        };
      },
    });
    cleanups.push(server.close);

    const browser = await chromium.launch({ headless: true });
    cleanups.push(() => browser.close());

    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(server.url, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '+ New Video' }).waitFor({ timeout: 15000 });

    // Create new Conversation video with Auto-generate narration enabled in voice 'nova'
    await page.getByRole('button', { name: '+ New Video' }).click();
    const dialog = page.getByRole('dialog', { name: 'Start New Video' });
    await dialog.waitFor({ timeout: 5000 });
    await dialog.getByLabel('Video Name').fill('NarratedTalk');
    await dialog.getByLabel('Theme').selectOption('conversation');
    await dialog.getByLabel('Language').selectOption('Spanish');
    await dialog.getByLabel('Auto-generate narration').check();
    await dialog.getByLabel('Voice-over').selectOption('nova');
    await dialog.getByRole('button', { name: 'Preview voice sample' }).click();
    const samplePlayer = dialog.getByLabel('Voice sample player');
    await samplePlayer.waitFor({ timeout: 5000 });
    expect(await samplePlayer.getAttribute('src')).toBe(
      '/__flowmotion/api/ai/tts-sample/nova?lang=es',
    );
    await dialog.getByRole('button', { name: 'Start New Video' }).click();

    await page.waitForSelector('.fm-meta-pill:has-text("NarratedTalk")', { timeout: 20000 });

    const tray = page.getByLabel('Scene Elements WYSIWYG Tray');
    const narCard = tray.locator('.fm-tray-card', {
      hasText: 'Viste las nuevas escenas de Flowmotion',
    });
    await narCard.waitFor({ timeout: 10000 });
    expect(await narCard.innerText()).toContain('nova · f8');

    // Select narration element -> opens Edit Narration popup -> modify text, voice, start frame -> Save
    await narCard.click();
    const narDialog = page.getByRole('dialog', { name: 'Edit Narration' });
    await narDialog.waitFor({ timeout: 5000 });
    await narDialog.getByLabel('Narration text').fill('Updated dialogue narration line!');
    await narDialog.getByLabel('Narration voice').selectOption('alloy');
    await narDialog.getByLabel('Narration start frame').fill('24');
    await narDialog.getByRole('button', { name: 'Save Narration' }).click();

    const updatedCard = tray.locator('.fm-tray-card', {
      hasText: 'Updated dialogue narration line!',
    });
    await updatedCard.waitFor({ timeout: 10000 });
    expect(await updatedCard.innerText()).toContain('alloy · f24');

    expect(pageErrors).toEqual([]);
  });
});
