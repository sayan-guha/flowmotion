import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildQuestionsSystemPrompt,
  buildStoryboardSystemPrompt,
  bundle,
  formatStoryboardForCodegenPrompt,
  normalizeStoryboard,
  parseQuestionsResponse,
  parseStoryboardResponse,
  startStudioServer,
} from '../../src/renderer/index.js';
import type { AiGenerateResponse, PersistedVideoRecord, VideoStoryboard } from '../../src/renderer/index.js';

describe('Guided Questions & Storyboard Planning Pipeline', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('builds stage prompts, parses questions & storyboard JSON, normalizes scenes, and falls back when files[] is returned', () => {
    const qPrompt = buildQuestionsSystemPrompt(
      {
        projectRoot: '/tmp/proj',
        compositionFiles: ['src/compositions/Hello.tsx'],
        publicAssets: ['logo.png'],
      },
      { theme: 'conversation', strictTheme: true, language: 'Spanish', autoNarrate: true },
    );
    expect(qPrompt).toContain('3 to 5 concise, high-impact clarifying questions');
    expect(qPrompt).toContain('conversation');
    expect(qPrompt).toContain('Spanish');

    const parsedQuestions = parseQuestionsResponse(
      JSON.stringify({
        message: 'A few quick questions:',
        questions: [
          {
            id: 'audience',
            question: 'Who is watching this launch video?',
            placeholder: 'Developers',
            suggestions: ['Developers', 'Founders'],
          },
          'What tone fits best?',
        ],
      }),
    );
    expect(parsedQuestions).not.toBeNull();
    expect(parsedQuestions!.questions).toHaveLength(2);
    expect(parsedQuestions!.questions[0]!.suggestions).toEqual(['Developers', 'Founders']);
    expect(parsedQuestions!.questions[1]).toEqual({ id: 'q2', question: 'What tone fits best?' });

    // Direct codegen fallback returns null
    expect(
      parseQuestionsResponse(
        JSON.stringify({
          explanation: 'Generated directly.',
          compositionId: 'DirectComp',
          files: [{ path: 'src/compositions/DirectComp.tsx', content: 'export const X = 1;' }],
        }),
      ),
    ).toBeNull();

    const sbPrompt = buildStoryboardSystemPrompt(
      { projectRoot: '/tmp/proj', compositionFiles: [], publicAssets: [] },
      { theme: 'stick', strictTheme: true, language: 'English', autoNarrate: true, narrationVoice: 'nova' },
    );
    expect(sbPrompt).toContain('StickStoryTemplate');
    expect(sbPrompt).toContain('Voice: "nova"');

    const parsedSb = parseStoryboardResponse(
      JSON.stringify({
        message: 'Review your storyboard below.',
        storyboard: {
          title: 'Product Launch',
          summary: '2-scene explainer.',
          tone: 'Energetic',
          scenes: [
            {
              title: 'Hook',
              durationSeconds: 3.5,
              visuals: 'Bold logo reveal',
              onScreenText: 'Meet Flowmotion',
              narration: 'Create studio-grade videos in React.',
            },
            {
              title: 'CTA',
              durationSeconds: 4.5,
              visuals: 'Button pulse',
              onScreenText: 'Start today',
              narration: 'Start building right in Studio.',
            },
          ],
        },
      }),
      { theme: 'stick', language: 'English' },
    );

    expect(parsedSb).not.toBeNull();
    expect(parsedSb!.storyboard.totalDurationSeconds).toBe(8);
    expect(parsedSb!.storyboard.scenes[0]!.sceneNumber).toBe(1);
    expect(parsedSb!.storyboard.scenes[1]!.sceneNumber).toBe(2);

    const formatted = formatStoryboardForCodegenPrompt(parsedSb!.storyboard, 30);
    expect(formatted).toContain('durationInFrames={240}');
    expect(formatted).toContain('frames 0–105');
    expect(formatted).toContain('frames 105–240');

    expect(
      parseStoryboardResponse(
        JSON.stringify({
          explanation: 'Generated directly.',
          compositionId: 'DirectComp',
          files: [{ path: 'src/compositions/DirectComp.tsx', content: 'export const X = 1;' }],
        }),
      ),
    ).toBeNull();
  });

  it('runs multi-stage questions -> storyboard -> codegen via /__flowmotion/api/ai/chat and supports files[] fallback', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-storyboard-flow-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const seenSystemPrompts: string[] = [];
    const seenUserMessages: string[] = [];

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider, systemPrompt, messages }) => {
        seenSystemPrompts.push(systemPrompt);
        const lastUser = messages[messages.length - 1]?.content ?? '';
        seenUserMessages.push(lastUser);

        if (systemPrompt.includes('"questions": [')) {
          return {
            provider,
            model: 'mock-planner',
            text: JSON.stringify({
              message: 'Tell me a little more before I write the script:',
              questions: [
                {
                  id: 'q1',
                  question: 'Who is the target audience?',
                  placeholder: 'e.g. Startup founders',
                  suggestions: ['Startup founders', 'Designers'],
                },
                {
                  id: 'q2',
                  question: 'What mood works best?',
                  suggestions: ['Fast & energetic', 'Calm & minimal'],
                },
              ],
            }),
          };
        }

        if (systemPrompt.includes('"storyboard": {')) {
          return {
            provider,
            model: 'mock-planner',
            text: JSON.stringify({
              message: 'Here is your 2-scene script & storyboard.',
              storyboard: {
                title: 'Flow Launch',
                summary: 'Quick product teaser for startup founders.',
                tone: 'Fast & energetic',
                scenes: [
                  {
                    id: 'sc1',
                    sceneNumber: 1,
                    title: 'Opening Hook',
                    durationSeconds: 3,
                    visuals: 'Dark indigo stage with spring headline.',
                    onScreenText: 'Ship Videos Faster',
                    narration: 'Ship studio videos in React.',
                  },
                  {
                    id: 'sc2',
                    sceneNumber: 2,
                    title: 'Call to Action',
                    durationSeconds: 4,
                    visuals: 'Glowing CTA badge.',
                    onScreenText: 'Try Flowmotion',
                    narration: 'Try Flowmotion Studio now.',
                  },
                ],
              },
            }),
          };
        }

        return {
          provider,
          model: 'mock-coder',
          text: JSON.stringify({
            explanation: 'Generated StoryboardLaunch composition.',
            compositionId: 'StoryboardLaunch',
            files: [
              {
                path: 'src/compositions/StoryboardLaunch.tsx',
                content: `import { AbsoluteFill, useCurrentFrame } from 'flowmotion';
export interface StoryboardLaunchProps extends Record<string, unknown> { title?: string; }
export function StoryboardLaunch({ title = 'Edited Flow Launch' }: StoryboardLaunchProps) {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ backgroundColor: '#0f172a', color: '#fff', justifyContent: 'center', alignItems: 'center' }}><h1>{title} ({frame})</h1></AbsoluteFill>;
}
`,
              },
              {
                path: 'src/Root.tsx',
                content: `${await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8')}`.replace(
                  'export function Root() {',
                  `import { StoryboardLaunch } from './compositions/StoryboardLaunch.js';\n\nexport function Root() {`,
                ).replace(
                  '</>',
                  `  <Composition id="StoryboardLaunch" component={StoryboardLaunch} width={1280} height={720} fps={30} durationInFrames={240} defaultProps={{ title: 'Edited Flow Launch' }} />\n    </>`,
                ),
              },
            ],
          }),
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');

    // Stage 1: Questions
    const qRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Make a launch video for my React animator',
        stage: 'questions',
        activeCompositionId: 'HelloFlowmotion',
      }),
    });
    expect(qRes.status).toBe(200);
    const qJson = (await qRes.json()) as AiGenerateResponse;
    expect(qJson.responseType).toBe('questions');
    expect(qJson.questions).toHaveLength(2);
    expect(qJson.files).toEqual([]);

    // Stage 2: Storyboard
    const sbRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: '1. Startup founders\n2. Fast & energetic',
        stage: 'storyboard',
        activeCompositionId: 'HelloFlowmotion',
      }),
    });
    expect(sbRes.status).toBe(200);
    const sbJson = (await sbRes.json()) as AiGenerateResponse;
    expect(sbJson.responseType).toBe('storyboard');
    expect(sbJson.storyboard?.title).toBe('Flow Launch');
    expect(sbJson.storyboard?.scenes).toHaveLength(2);
    expect(sbJson.files).toEqual([]);

    // User edits the storyboard before continuing to codegen
    const editedStoryboard: VideoStoryboard = {
      ...sbJson.storyboard!,
      title: 'Edited Flow Launch',
      scenes: sbJson.storyboard!.scenes.map((sc, i) =>
        i === 0 ? { ...sc, durationSeconds: 4, onScreenText: 'Custom Edited Headline' } : sc,
      ),
    };

    // Stage 3: Generate code with edited storyboard
    const genRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Continue and generate the video from the edited storyboard.',
        stage: 'generate',
        storyboard: editedStoryboard,
        activeCompositionId: 'HelloFlowmotion',
      }),
    });
    expect(genRes.status).toBe(200);
    const genJson = (await genRes.json()) as AiGenerateResponse;
    expect(genJson.responseType).toBe('video');
    expect(genJson.compositionId).toBe('StoryboardLaunch');
    expect(genJson.files.some((f) => f.path === 'src/compositions/StoryboardLaunch.tsx')).toBe(true);
    expect(seenUserMessages[2]).toContain('APPROVED STORYBOARD & SCRIPT');
    expect(seenUserMessages[2]).toContain('Edited Flow Launch');
    expect(seenUserMessages[2]).toContain('Custom Edited Headline');
    expect(seenUserMessages[2]).toContain('durationInFrames={240}');

    const bundleResult = await bundle({
      entryPoint: join(workDir, 'src', 'index.tsx'),
      outDir: join(workDir, '.fm-sb-bundle'),
    });
    expect(existsSync(bundleResult.bundleDir)).toBe(true);
    await bundleResult.cleanup();

    const sessionRes = (await (
      await fetch(`${baseUrl}/__flowmotion/api/ai/session/HelloFlowmotion`)
    ).json()) as PersistedVideoRecord;
    expect(sessionRes.entries.some((e) => e.responseType === 'questions')).toBe(true);
    expect(sessionRes.entries.some((e) => e.responseType === 'storyboard')).toBe(true);
  }, 60000);

  it('seamlessly falls through to codegen if provider returns files[] during questions stage', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-storyboard-fallback-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    let callCount = 0;
    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async ({ provider }) => {
        callCount++;
        return {
          provider,
          model: 'mock-direct',
          text: JSON.stringify({
            explanation: 'Updated directly without questions.',
            files: [],
          }),
        };
      },
    });
    cleanups.push(server.close);

    const res = await fetch(`${server.url.replace(/\/$/, '')}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Quick direct update',
        stage: 'questions',
        activeCompositionId: 'HelloFlowmotion',
      }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as AiGenerateResponse;
    expect(json.responseType).toBe('video');
    expect(json.message).toBe('Updated directly without questions.');
    expect(callCount).toBe(1);
  }, 30000);
});
