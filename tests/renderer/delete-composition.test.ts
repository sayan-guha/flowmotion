import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  bundle,
  removeCompositionFromRootSource,
  startStudioServer,
} from '../../src/renderer/index.js';

describe('Delete Composition Workflow', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('removes a composition tag, prunes empty Folder/return null, and keeps shared imports intact', () => {
    const sampleRoot = `import { Composition, Folder } from 'flowmotion';
import { FirstComp, helperMeta } from './compositions/FirstComp.js';
import { SharedComp } from './compositions/SharedComp.js';

export function Root() {
  return (
    <Folder name="Main">
      <Composition
        id="FirstComp"
        component={FirstComp}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={60}
        calculateMetadata={helperMeta}
        defaultProps={{ title: 'Hi' }}
      />
      <Composition
        id="SharedComp"
        component={SharedComp}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={60}
      />
    </Folder>
  );
}
`;

    const afterFirst = removeCompositionFromRootSource(sampleRoot, 'FirstComp');
    expect(afterFirst).not.toBeNull();
    expect(afterFirst!.content).not.toContain('id="FirstComp"');
    expect(afterFirst!.content).not.toContain('./compositions/FirstComp.js');
    expect(afterFirst!.unusedImportSpecifiers).toEqual(['./compositions/FirstComp.js']);
    expect(afterFirst!.content).toContain('<Folder name="Main">');
    expect(afterFirst!.content).toContain('id="SharedComp"');

    // Deleting the last composition also cleans up empty <Folder> and collapses to `return null;`
    const afterLast = removeCompositionFromRootSource(afterFirst!.content, 'SharedComp');
    expect(afterLast).not.toBeNull();
    expect(afterLast!.content).not.toContain('<Folder');
    expect(afterLast!.content).not.toContain('SharedComp');
    expect(afterLast!.content).toContain('return null;');
    expect(afterLast!.unusedImportSpecifiers).toEqual(['./compositions/SharedComp.js']);

    // Partial specifier removal when a module exports two used symbols
    const sharedImportRoot = `import { Composition } from 'flowmotion';
import { Alpha, Beta } from './compositions/Dual.js';

export function Root() {
  return (
    <>
      <Composition id="Alpha" component={Alpha} width={640} height={360} fps={30} durationInFrames={30} />
      <Composition id="Beta" component={Beta} width={640} height={360} fps={30} durationInFrames={30} />
    </>
  );
}
`;
    const afterAlpha = removeCompositionFromRootSource(sharedImportRoot, 'Alpha');
    expect(afterAlpha).not.toBeNull();
    expect(afterAlpha!.content).toContain("import { Beta } from './compositions/Dual.js';");
    expect(afterAlpha!.unusedImportSpecifiers).toEqual([]);
  });

  it('POST /__flowmotion/api/ai/delete-composition removes file & Root entry, bundles cleanly, and reverts', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-delete-comp-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });
    const rootPath = join(workDir, 'src', 'Root.tsx');
    const badgePath = join(workDir, 'src', 'compositions', 'SpinningBadge.tsx');
    const originalRoot = await readFile(rootPath, 'utf8');
    const originalBadge = await readFile(badgePath, 'utf8');

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);
    const baseUrl = server.url.replace(/\/$/, '');

    const delRes = await fetch(`${baseUrl}/__flowmotion/api/ai/delete-composition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'SpinningBadge',
        deleteFile: true,
      }),
    });
    expect(delRes.status).toBe(200);
    const delJson = (await delRes.json()) as {
      compositionId: string;
      updatedRootFile: string;
      removedFiles: string[];
      snapshotId: string;
    };

    expect(delJson.compositionId).toBe('SpinningBadge');
    expect(delJson.updatedRootFile).toBe('src/Root.tsx');
    expect(delJson.removedFiles).toEqual(['src/compositions/SpinningBadge.tsx']);
    expect(delJson.snapshotId).toBeTruthy();

    expect(existsSync(badgePath)).toBe(false);
    const updatedRoot = await readFile(rootPath, 'utf8');
    expect(updatedRoot).not.toContain('SpinningBadge');
    expect(updatedRoot).toContain('HelloFlowmotion');

    // Remaining project compiles cleanly with Vite
    const b = await bundle({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
    });
    await b.cleanup();

    // Revert restores both Root.tsx and SpinningBadge.tsx
    const revRes = await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId: delJson.snapshotId }),
    });
    expect(revRes.status).toBe(200);
    expect(existsSync(badgePath)).toBe(true);
    expect(await readFile(rootPath, 'utf8')).toBe(originalRoot);
    expect(await readFile(badgePath, 'utf8')).toBe(originalBadge);
  });
});
