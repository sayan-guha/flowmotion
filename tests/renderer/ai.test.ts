import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WorkspaceSnapshotStore,
  buildFlowmotionSystemPrompt,
  callAiProvider,
  getProviderStatuses,
  listAiModels,
  parseAiResponse,
  scanProjectContext,
  validateProjectRelativePath,
} from '../../src/renderer/index.js';

describe('Studio AI prompt, path safety, and workspace snapshots', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('parses raw JSON, fenced JSON, and prose-wrapped JSON responses', () => {
    const raw = parseAiResponse(
      JSON.stringify({
        explanation: 'Created PulseCard',
        compositionId: 'PulseCard',
        files: [{ path: 'src/compositions/PulseCard.tsx', content: 'export const PulseCard = () => null;' }],
      }),
    );
    expect(raw.compositionId).toBe('PulseCard');
    expect(raw.files).toHaveLength(1);

    const fenced = parseAiResponse(
      'Here is your code:\n```json\n{"explanation":"Done","files":[]}\n```\n',
    );
    expect(fenced.explanation).toBe('Done');
    expect(fenced.files).toEqual([]);

    const embedded = parseAiResponse(
      'Sure! {"explanation":"Updated","compositionId":"Intro","files":[]} Hope that helps.',
    );
    expect(embedded.compositionId).toBe('Intro');

    expect(() => parseAiResponse('not valid json')).toThrow();
  });

  it('enforces safe project-relative paths inside src/ and public/', () => {
    const root = resolve('examples/basic');
    const ok = validateProjectRelativePath(root, 'src/compositions/NewScene.tsx');
    expect(ok.relPosix).toBe('src/compositions/NewScene.tsx');

    expect(() => validateProjectRelativePath(root, '../outside.tsx')).toThrow();
    expect(() => validateProjectRelativePath(root, '/etc/passwd')).toThrow();
    expect(() => validateProjectRelativePath(root, 'package.json')).toThrow();
    expect(() => validateProjectRelativePath(root, 'src/node_modules/evil.js')).toThrow();
  });

  it('applies generated files and cleanly reverts snapshots', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'fm-ai-snap-'));
    tempDirs.push(dir);
    await mkdir(join(dir, 'src'), { recursive: true });
    const rootPath = join(dir, 'src', 'Root.tsx');
    await writeFile(rootPath, 'export const Root = () => "original";', 'utf8');

    const store = new WorkspaceSnapshotStore();
    const { snapshotId, applied } = await store.applyFiles(dir, [
      { path: 'src/compositions/Hero.tsx', content: 'export const Hero = () => null;' },
      { path: 'src/Root.tsx', content: 'export const Root = () => "updated";' },
    ]);

    expect(applied.map((f) => `${f.action}:${f.path}`)).toEqual([
      'created:src/compositions/Hero.tsx',
      'updated:src/Root.tsx',
    ]);
    expect(existsSync(join(dir, 'src', 'compositions', 'Hero.tsx'))).toBe(true);
    expect(await readFile(rootPath, 'utf8')).toBe('export const Root = () => "updated";');

    const reverted = await store.revertSnapshot(snapshotId);
    expect(reverted.deleted).toEqual(['src/compositions/Hero.tsx']);
    expect(reverted.restored).toEqual(['src/Root.tsx']);
    expect(existsSync(join(dir, 'src', 'compositions', 'Hero.tsx'))).toBe(false);
    expect(await readFile(rootPath, 'utf8')).toBe('export const Root = () => "original";');
  });

  it('scans project context and builds a grounded Flowmotion system prompt', async () => {
    const context = await scanProjectContext(resolve('examples/basic'), 'HelloFlowmotion');
    expect(context.rootFile?.path).toBe('src/Root.tsx');
    expect(context.compositionFiles).toContain('src/compositions/HelloFlowmotion.tsx');
    expect(context.publicAssets).toContain('logo.svg');
    expect(context.activeCompositionFile?.path).toBe('src/compositions/HelloFlowmotion.tsx');

    const prompt = buildFlowmotionSystemPrompt(context);
    expect(prompt).toContain('useCurrentFrame');
    expect(prompt).toContain('HelloFlowmotion');
    expect(prompt).toContain('logo.svg');
  });

  it('detects provider statuses from env without leaking secrets', () => {
    const status = getProviderStatuses({ OPENAI_API_KEY: 'sk-secret-123' });
    expect(status.defaultProvider).toBe('openai');
    expect(status.providers.find((p) => p.id === 'openai')?.configured).toBe(true);
    expect(status.providers.find((p) => p.id === 'gemini')?.configured).toBe(false);
    expect(JSON.stringify(status)).not.toContain('sk-secret-123');
  });

  it('omits temperature when unset/null and forwards it when specified for OpenAI', async () => {
    const sentBodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        sentBodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '{"explanation":"ok","files":[]}' } }] }),
          { status: 200 },
        );
      }),
    );

    await callAiProvider({
      provider: 'openai',
      model: 'gpt-5-mini',
      apiKey: 'sk-test',
      systemPrompt: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect('temperature' in sentBodies[0]!).toBe(false);

    await callAiProvider({
      provider: 'openai',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test',
      temperature: 0.7,
      systemPrompt: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
    });
    expect(sentBodies[1]!.temperature).toBe(0.7);
  });

  it('lists available models per provider from their API endpoints', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('generativelanguage.googleapis.com')) {
          return new Response(
            JSON.stringify({
              models: [
                {
                  name: 'models/gemini-2.5-flash',
                  displayName: 'Gemini 2.5 Flash',
                  supportedGenerationMethods: ['generateContent'],
                },
                {
                  name: 'models/embedding-001',
                  displayName: 'Embedding',
                  supportedGenerationMethods: ['embedContent'],
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes('api.openai.com/v1/models')) {
          return new Response(
            JSON.stringify({
              data: [
                { id: 'gpt-4o-mini', created: 100 },
                { id: 'gpt-5', created: 200 },
                { id: 'text-embedding-3-small', created: 150 },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes('api.anthropic.com/v1/models')) {
          return new Response(
            JSON.stringify({
              data: [{ id: 'claude-3-5-sonnet-latest', display_name: 'Claude 3.5 Sonnet' }],
            }),
            { status: 200 },
          );
        }
        if (url.includes('/api/tags')) {
          return new Response(
            JSON.stringify({ models: [{ name: 'qwen2.5-coder:7b' }] }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 404 });
      }),
    );

    const gem = await listAiModels({ provider: 'gemini', apiKey: 'g-key' });
    expect(gem).toEqual([{ id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' }]);

    const oai = await listAiModels({ provider: 'openai', apiKey: 'o-key' });
    expect(oai.map((m) => m.id)).toEqual(['gpt-5', 'gpt-4o-mini']);

    const ant = await listAiModels({ provider: 'anthropic', apiKey: 'a-key' });
    expect(ant).toEqual([{ id: 'claude-3-5-sonnet-latest', label: 'Claude 3.5 Sonnet' }]);

    const oll = await listAiModels({ provider: 'ollama' });
    expect(oll).toEqual([{ id: 'qwen2.5-coder:7b', label: 'qwen2.5-coder:7b' }]);
  });
});
