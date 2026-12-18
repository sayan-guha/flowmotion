import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startStudioServer } from '../../src/renderer/index.js';

describe('Studio Help Manual Static Docs Middleware', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('serves the HTML manual and screenshot PNGs and blocks path traversal', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-help-docs-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, {
      recursive: true,
      filter: (src) => !/[\\/]\.flowmotion(?:[\\/]|$)/.test(src),
    });

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      auth: false,
    });
    cleanups.push(server.close);
    const baseUrl = server.url.replace(/\/$/, '');

    const htmlRes = await fetch(`${baseUrl}/__flowmotion/docs/Flowmotion_Help_Manual.html`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('content-type')).toContain('text/html');
    const html = await htmlRes.text();
    expect(html).toContain('Flowmotion');
    expect(html).toContain('aria-label="Table of Contents"');
    expect(html).toContain('id="doc-search"');

    // Verify every TOC & in-page hash link resolves to an actual element id in the HTML manual
    const hrefMatches = Array.from(html.matchAll(/href="#([^"]+)"/g)).map((m) => m[1]!);
    expect(hrefMatches.length).toBeGreaterThanOrEqual(20);
    for (const targetId of hrefMatches) {
      expect(html).toContain(`id="${targetId}"`);
    }

    const imgRes = await fetch(`${baseUrl}/__flowmotion/docs/manual-assets/01-studio-overview.png`);
    expect(imgRes.status).toBe(200);
    expect(imgRes.headers.get('content-type')).toBe('image/png');
    const bytes = Buffer.from(await imgRes.arrayBuffer());
    expect(bytes.length).toBeGreaterThan(1000);

    const traversalRes = await fetch(`${baseUrl}/__flowmotion/docs/%2e%2e/package.json`);
    expect([403, 404]).toContain(traversalRes.status);
  });
});
