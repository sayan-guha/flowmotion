import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  bundle,
  replaceDefaultPropTextInRoot,
  replaceTextInTsxSource,
  startStudioServer,
} from '../../src/renderer/index.js';

describe('Direct WYSIWYG text replacement (no AI)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('replaceTextInTsxSource handles JSX text, special JSX characters, and string literals', () => {
    const jsxSrc = `
export function Card() {
  return (
    <div style={{ color: '#fff' }}>
      <h1 data-fm-element="Title">Hero Headline</h1>
      <p>Subtitle</p>
    </div>
  );
}
`;
    const updated1 = replaceTextInTsxSource(jsxSrc, 'Hero Headline', 'Launch Day', {
      tagName: 'h1',
      elementLabel: 'Title',
    });
    expect(updated1).toContain('<h1 data-fm-element="Title">Launch Day</h1>');

    const updatedSpecial = replaceTextInTsxSource(jsxSrc, 'Subtitle', '100% <Fast> & {Clean}', {
      tagName: 'p',
    });
    expect(updatedSpecial).toContain('<p>{"100% <Fast> & {Clean}"}</p>');

    const literalSrc = `const headline = 'Old Title';`;
    expect(replaceTextInTsxSource(literalSrc, 'Old Title', "User's Title")).toBe(
      `const headline = 'User\\'s Title';`,
    );
  });

  it('replaceDefaultPropTextInRoot updates matching defaultProps inside the targeted Composition', () => {
    const rootSrc = `
export function Root() {
  return (
    <>
      <Composition
        id="First"
        component={FirstComp}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={60}
        defaultProps={{ title: 'Flowmotion' }}
      />
      <Composition
        id="Second"
        component={SecondComp}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={60}
        defaultProps={{ title: 'Flowmotion' }}
      />
    </>
  );
}
`;
    const res = replaceDefaultPropTextInRoot(rootSrc, 'Second', 'Flowmotion', 'MotionLab');
    expect(res?.propKey).toBe('title');
    expect(res?.content).toContain("defaultProps={{ title: 'Flowmotion' }}");
    expect(res?.content).toContain("defaultProps={{ title: 'MotionLab' }}");
  });

  it('POST /__flowmotion/api/ai/edit-text updates inline TSX and defaultProps, bundles cleanly, and reverts', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-text-edit-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const helloPath = join(workDir, 'src', 'compositions', 'HelloFlowmotion.tsx');
    const rootPath = join(workDir, 'src', 'Root.tsx');
    const originalHello = await readFile(helloPath, 'utf8');
    const originalRoot = await readFile(rootPath, 'utf8');

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);
    const baseUrl = server.url.replace(/\/$/, '');

    // 1. Edit inline JSX text in HelloFlowmotion
    const inlineRes = await fetch(`${baseUrl}/__flowmotion/api/ai/edit-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'HelloFlowmotion',
        oldText: 'Built with React + Flowmotion',
        newText: 'Built with Flowmotion Studio',
        tagName: 'div',
        elementLabel: 'Built with React + Flowmotion',
      }),
    });
    expect(inlineRes.status).toBe(200);
    const inlineJson = (await inlineRes.json()) as {
      updatedFile: string;
      snapshotId: string;
    };
    expect(inlineJson.updatedFile).toBe('src/compositions/HelloFlowmotion.tsx');
    expect(await readFile(helloPath, 'utf8')).toContain('Built with Flowmotion Studio');

    // 2. Edit prop-driven text in HelloFlowmotion (lives in src/Root.tsx defaultProps)
    const propRes = await fetch(`${baseUrl}/__flowmotion/api/ai/edit-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'HelloFlowmotion',
        oldText: 'Flowmotion',
        newText: 'MotionLab',
        tagName: 'h1',
        elementLabel: 'Flowmotion',
      }),
    });
    expect(propRes.status).toBe(200);
    const propJson = (await propRes.json()) as {
      updatedFile: string;
      updatedPropKey?: string;
      snapshotId: string;
    };
    expect(propJson.updatedFile).toBe('src/Root.tsx');
    expect(propJson.updatedPropKey).toBe('title');
    expect(await readFile(rootPath, 'utf8')).toContain("title: 'MotionLab'");

    // Verify modified TSX + Root compile cleanly with Vite
    const b = await bundle({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
    });
    await b.cleanup();

    // 3. Revert both edits cleanly
    const rev1 = await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId: inlineJson.snapshotId }),
    });
    expect(rev1.status).toBe(200);
    expect(await readFile(helloPath, 'utf8')).toBe(originalHello);

    const rev2 = await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshotId: propJson.snapshotId }),
    });
    expect(rev2.status).toBe(200);
    expect(await readFile(rootPath, 'utf8')).toBe(originalRoot);
  });

  it('handles case-insensitive .toUpperCase() defaultProps, flexible whitespace, and ignores import paths', async () => {
    const jsxWithSpacesAndImport = `
import { AbsoluteFill } from 'flowmotion';
export function Card() {
  return (
    <AbsoluteFill data-fm-type="background">
      <text>WORKPLACE STORIES   /   01</text>
      <div fill="flowmotion">Static Caption</div>
    </AbsoluteFill>
  );
}
`;

    // Collapsed spaces from DOM textContent still match multi-space TSX text
    const wsUpdated = replaceTextInTsxSource(
      jsxWithSpacesAndImport,
      'WORKPLACE STORIES / 01',
      'TEAM STORIES / 02',
      { tagName: 'text' },
    );
    expect(wsUpdated).toContain('<text>TEAM STORIES / 02</text>');

    // Case-insensitive literal search skips import specifiers and SVG attributes like fill="flowmotion"
    expect(
      replaceTextInTsxSource(jsxWithSpacesAndImport, 'FLOWMOTION', 'Replaced', {
        caseInsensitive: true,
      }),
    ).toBeNull();

    // Case-insensitive defaultProps match preserves actual prop casing in matchedText
    const rootSnippet = `<Composition id="OfficeRideOffer" component={OfficeRideOffer} width={1280} height={720} fps={30} durationInFrames={390} defaultProps={{ title: 'An office conversation' }} />`;
    const ciRoot = replaceDefaultPropTextInRoot(
      rootSnippet,
      'OfficeRideOffer',
      'AN OFFICE CONVERSATION',
      'Team Catch-Up',
      { caseInsensitive: true },
    );
    expect(ciRoot?.propKey).toBe('title');
    expect(ciRoot?.matchedText).toBe('An office conversation');
    expect(ciRoot?.content).toContain("title: 'Team Catch-Up'");

    // End-to-end middleware edit & revert on synthetic project (immune to examples/basic edits)
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-office-text-edit-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await mkdir(join(workDir, 'src', 'compositions'), { recursive: true });
    await writeFile(
      join(workDir, 'package.json'),
      JSON.stringify({ name: 'text-edit-fixture', type: 'module' }),
      'utf8',
    );
    await writeFile(
      join(workDir, 'src', 'index.tsx'),
      `import { registerRoot } from 'flowmotion';\nimport { Root } from './Root.js';\nregisterRoot(Root);\nexport default Root;\n`,
      'utf8',
    );

    const originalOffice = `import { AbsoluteFill } from 'flowmotion';
export function OfficeRideOffer({ title }: { title: string }) {
  return (
    <AbsoluteFill>
      <svg viewBox="0 0 1280 720">
        <g data-fm-element="Scene heading" data-fm-type="text">
          <text x="67" y="54">{title.toUpperCase()}</text>
          <text x="1233" y="54">WORKPLACE STORIES   /   01</text>
        </g>
      </svg>
    </AbsoluteFill>
  );
}
`;
    const originalRoot = `import { Composition } from 'flowmotion';
import { OfficeRideOffer } from './compositions/OfficeRideOffer.js';
export function Root() {
  return (
    <Composition
      id="OfficeRideOffer"
      component={OfficeRideOffer}
      width={1280}
      height={720}
      fps={30}
      durationInFrames={390}
      defaultProps={{ title: 'An office conversation' }}
    />
  );
}
`;
    const rootPath = join(workDir, 'src', 'Root.tsx');
    const officePath = join(workDir, 'src', 'compositions', 'OfficeRideOffer.tsx');
    await writeFile(officePath, originalOffice, 'utf8');
    await writeFile(rootPath, originalRoot, 'utf8');

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
    });
    cleanups.push(server.close);
    const baseUrl = server.url.replace(/\/$/, '');

    const titleRes = await fetch(`${baseUrl}/__flowmotion/api/ai/edit-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'OfficeRideOffer',
        oldText: 'AN OFFICE CONVERSATION',
        newText: 'Team Catch-Up',
        tagName: 'text',
        elementLabel: 'AN OFFICE CONVERSATION',
      }),
    });
    expect(titleRes.status).toBe(200);
    const titleJson = (await titleRes.json()) as {
      updatedFile: string;
      updatedPropKey?: string;
      oldText: string;
      snapshotId: string;
    };
    expect(titleJson.updatedFile).toBe('src/Root.tsx');
    expect(titleJson.updatedPropKey).toBe('title');
    expect(titleJson.oldText).toBe('An office conversation');
    expect(await readFile(rootPath, 'utf8')).toContain("title: 'Team Catch-Up'");

    const wsRes = await fetch(`${baseUrl}/__flowmotion/api/ai/edit-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'OfficeRideOffer',
        oldText: 'WORKPLACE STORIES / 01',
        newText: 'TEAM STORIES / 02',
        tagName: 'text',
        elementLabel: 'WORKPLACE STORIES / 01',
      }),
    });
    expect(wsRes.status).toBe(200);
    const wsJson = (await wsRes.json()) as { updatedFile: string; snapshotId: string };
    expect(wsJson.updatedFile).toBe('src/compositions/OfficeRideOffer.tsx');
    expect(await readFile(officePath, 'utf8')).toContain('TEAM STORIES / 02');

    // Revert both edits cleanly
    expect(
      (
        await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshotId: titleJson.snapshotId }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/__flowmotion/api/ai/revert`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ snapshotId: wsJson.snapshotId }),
        })
      ).status,
    ).toBe(200);
    expect(await readFile(rootPath, 'utf8')).toBe(originalRoot);
    expect(await readFile(officePath, 'utf8')).toBe(originalOffice);
  });
});
