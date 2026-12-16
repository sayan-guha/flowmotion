import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildLanguageSystemSection,
  buildLanguageUserPromptReminder,
  bundle,
  getLanguageSlug,
  getLocalizedStarterCopy,
  getLocalizedVoiceSampleText,
  normalizeVideoLanguage,
  startStudioServer,
} from '../../src/renderer/index.js';
import type { AiProviderCallInput, PersistedVideoRecord } from '../../src/renderer/index.js';

describe('Video Language Chooser & Localization', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('normalizes language codes/names and provides localized samples, starter copy, and prompt rules', () => {
    expect(normalizeVideoLanguage(undefined)).toBe('English');
    expect(normalizeVideoLanguage('hi')).toBe('Hindi');
    expect(normalizeVideoLanguage('spanish')).toBe('Spanish');
    expect(getLanguageSlug('Hindi')).toBe('hi');
    expect(getLanguageSlug('English')).toBe('en');

    expect(getLocalizedVoiceSampleText('nova', 'Hindi')).toContain('नमस्ते');
    expect(getLocalizedVoiceSampleText('nova', 'Hindi')).toContain('Nova');
    expect(getLocalizedVoiceSampleText('coral', 'Spanish')).toContain('Hola');

    const hiStarter = getLocalizedStarterCopy('Hindi');
    expect(hiStarter.conversation.line1).toContain('Flowmotion');
    expect(hiStarter.conversation.line1).not.toBe(getLocalizedStarterCopy('English').conversation.line1);

    expect(buildLanguageSystemSection('English')).toBe('');
    expect(buildLanguageUserPromptReminder('English')).toBe('');

    expect(buildLanguageSystemSection('Hindi')).toContain('VIDEO LANGUAGE REQUIREMENT: Hindi');
    expect(buildLanguageSystemSection('Hindi')).toContain('ALL visible on-screen animation text');
    expect(buildLanguageUserPromptReminder('Hindi')).toContain('[VIDEO LANGUAGE: Hindi]');
  });

  it('propagates chosen language to starter template, auto-narration TTS, localized voice sample cache, and AI chat prompts', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-language-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const ttsCalls: Array<{ text: string; voice?: string; language?: string }> = [];
    const llmCalls: AiProviderCallInput[] = [];
    let clipSeq = 0;

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async (input) => {
        llmCalls.push(input);
        return {
          provider: input.provider,
          model: 'mock-writer',
          text: JSON.stringify({
            explanation: 'Updated Hindi conversation composition.',
            compositionId: 'HindiTalk',
            files: [
              {
                path: 'src/compositions/HindiTalk.tsx',
                content: `import { ConversationSceneTemplate } from 'flowmotion/themes/conversation';
export function HindiTalk() {
  return (
    <ConversationSceneTemplate
      title="चाय चर्चा"
      characters={[{ id: 'a', name: 'आरव' }, { id: 'b', name: 'मीरा' }]}
      dialogue={[{ speakerId: 'a', text: 'हमारा नया उत्पाद तैयार है।' }]}
    />
  );
}`,
              },
            ],
            narrations: [{ text: 'हमारा नया उत्पाद तैयार है।', startFrame: 6, label: 'आरव' }],
          }),
        };
      },
      aiTtsOverride: async ({ projectRoot, text, voice, language }) => {
        ttsCalls.push({ text, voice, language });
        clipSeq++;
        const dir = join(projectRoot, 'public', 'narration');
        await mkdir(dir, { recursive: true });
        const absPath = join(dir, `lang-${clipSeq}.mp3`);
        await writeFile(absPath, Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00]));
        return {
          absPath,
          publicPath: `narration/lang-${clipSeq}.mp3`,
          audioUrl: `/narration/lang-${clipSeq}.mp3`,
          voice: voice ?? 'coral',
          model: 'gpt-4o-mini-tts',
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');

    // 1. Voice sample in Hindi uses localized greeting and caches to nova-hi.mp3
    const sampleRes = await fetch(`${baseUrl}/__flowmotion/api/ai/tts-sample`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice: 'nova', language: 'Hindi' }),
    });
    expect(sampleRes.status).toBe(200);
    const sampleJson = (await sampleRes.json()) as {
      voice: string;
      language: string;
      audioUrl: string;
      sampleText: string;
    };
    expect(sampleJson.audioUrl).toBe('/__flowmotion/api/ai/tts-sample/nova?lang=hi');
    expect(sampleJson.language).toBe('Hindi');
    expect(sampleJson.sampleText).toContain('नमस्ते');
    expect(existsSync(join(workDir, '.flowmotion', 'voice-samples', 'nova-hi.mp3'))).toBe(true);
    expect(ttsCalls[0]).toEqual({
      text: sampleJson.sampleText,
      voice: 'nova',
      language: 'Hindi',
    });

    const streamSampleRes = await fetch(`${baseUrl}${sampleJson.audioUrl}`);
    expect(streamSampleRes.status).toBe(200);
    expect(streamSampleRes.headers.get('content-type')).toBe('audio/mpeg');

    // 2. Create New Video with theme 'conversation', language 'Hindi', autoNarrate true
    const expectedHiCopy = getLocalizedStarterCopy('Hindi').conversation;
    const newRes = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'HindiTalk',
        theme: 'conversation',
        language: 'Hindi',
        autoNarrate: true,
        narrationVoice: 'nova',
      }),
    });
    expect(newRes.status).toBe(200);
    const newJson = (await newRes.json()) as { language?: string };
    expect(newJson.language).toBe('Hindi');

    const compSource = await readFile(join(workDir, 'src', 'compositions', 'HindiTalk.tsx'), 'utf8');
    expect(compSource).toContain(expectedHiCopy.line1);
    expect(compSource).toContain(expectedHiCopy.line2);

    expect(ttsCalls).toHaveLength(3);
    expect(ttsCalls[1]).toEqual({ text: expectedHiCopy.line1, voice: 'nova', language: 'Hindi' });
    expect(ttsCalls[2]).toEqual({ text: expectedHiCopy.line2, voice: 'nova', language: 'Hindi' });

    const sessionRes = await fetch(`${baseUrl}/__flowmotion/api/ai/session/HindiTalk`);
    const sessionJson = (await sessionRes.json()) as PersistedVideoRecord;
    expect(sessionJson.language).toBe('Hindi');

    // Verify localized Unicode TSX compiles cleanly via Vite bundle
    const bundleResult = await bundle({
      entryPoint: join(workDir, 'src', 'index.tsx'),
      outDir: join(workDir, '.fm-lang-bundle-check'),
    });
    expect(existsSync(bundleResult.bundleDir)).toBe(true);
    await bundleResult.cleanup();

    // 3. Prompt AI Chat on HindiTalk -> LLM receives Hindi rule in BOTH systemPrompt & user message, and TTS receives language 'Hindi'
    const chatRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Make them talk about our new launch',
        activeCompositionId: 'HindiTalk',
        settings: { provider: 'gemini' },
      }),
    });
    expect(chatRes.status).toBe(200);
    const chatJson = (await chatRes.json()) as { language?: string };
    expect(chatJson.language).toBe('Hindi');
    expect(llmCalls).toHaveLength(1);
    expect(llmCalls[0]!.systemPrompt).toContain('VIDEO LANGUAGE REQUIREMENT: Hindi');
    expect(llmCalls[0]!.messages[0]!.content).toContain('[VIDEO LANGUAGE: Hindi]');
    expect(ttsCalls).toHaveLength(4);
    expect(ttsCalls[3]).toEqual({
      text: 'हमारा नया उत्पाद तैयार है।',
      voice: 'nova',
      language: 'Hindi',
    });
  }, 60000);
});
