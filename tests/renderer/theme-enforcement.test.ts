import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  THEME_ENFORCEMENT_SPECS,
  buildThemeSystemSection,
  buildThemeUserPromptReminder,
  inferThemeFromSource,
  startStudioServer,
  validateThemeCompliance,
} from '../../src/renderer/index.js';
import type { AiProviderCallInput, NewVideoThemeId } from '../../src/renderer/index.js';

describe('Strict Theme Enforcement & Primitive Guidelines', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('defines primitives, mandatory rules, and prompt sections for all 4 built-in themes', () => {
    const themeIds: NewVideoThemeId[] = ['stick', 'conversation', 'text-image', 'charts'];
    for (const id of themeIds) {
      const spec = THEME_ENFORCEMENT_SPECS[id];
      expect(spec.importPath).toBe(`flowmotion/themes/${id}`);
      expect(spec.primitives.length).toBeGreaterThanOrEqual(3);
      expect(spec.mandatoryRules.length).toBeGreaterThan(0);

      const sysSection = buildThemeSystemSection(id, true);
      expect(sysSection).toContain(`STRICT THEME ENFORCEMENT`);
      expect(sysSection).toContain(spec.importPath!);
      expect(sysSection).toContain(spec.primitives[0]!.name);

      const userReminder = buildThemeUserPromptReminder(id, true);
      expect(userReminder).toContain(spec.importPath!);
      expect(userReminder).toContain(`<${spec.primitives[0]!.name}>`);
    }

    expect(buildThemeSystemSection('blank', true)).toBe('');
    expect(buildThemeUserPromptReminder('blank', true)).toBe('');
  });

  it('infers theme imports and validates compliance vs violations accurately', () => {
    const validStick = `import { StickFigure, StickStage } from 'flowmotion/themes/stick';
export function S() { return <StickStage><StickFigure pose="wave" /></StickStage>; }`;
    expect(inferThemeFromSource(validStick)).toBe('stick');
    expect(validateThemeCompliance(validStick, 'stick').valid).toBe(true);

    const stickStageOnly = `import { StickStage } from 'flowmotion/themes/stick';
export function S() { return <StickStage><div>No stick figure!</div></StickStage>; }`;
    const stickStageCheck = validateThemeCompliance(stickStageOnly, 'stick');
    expect(stickStageCheck.valid).toBe(false);
    expect(stickStageCheck.violations[0]).toContain('<StickFigure>');

    const fakeChatWindow = `import { AbsoluteFill } from 'flowmotion';
export function C() { return <AbsoluteFill><div className="sms-window">Hi</div></AbsoluteFill>; }`;
    const convCheck = validateThemeCompliance(fakeChatWindow, 'conversation');
    expect(convCheck.valid).toBe(false);
    expect(convCheck.missingImport).toBe(true);
    expect(convCheck.violations.some((v) => v.includes('ConversationCharacter'))).toBe(true);

    const validConv = `import { ConversationSceneTemplate } from 'flowmotion/themes/conversation';
export function C() { return <ConversationSceneTemplate characters={[]} dialogue={[]} />; }`;
    expect(inferThemeFromSource(validConv)).toBe('conversation');
    expect(validateThemeCompliance(validConv, 'conversation').valid).toBe(true);

    const validCharts = `import { StatCounter } from 'flowmotion/themes/charts';
export function D() { return <StatCounter value={10} label="Users" />; }`;
    expect(inferThemeFromSource(validCharts)).toBe('charts');
    expect(validateThemeCompliance(validCharts, 'charts').valid).toBe(true);
  });

  it('injects theme guidelines into system & user prompts and auto-corrects non-compliant strict theme output', async () => {
    const tmpRoot = resolve('.flowmotion');
    await mkdir(tmpRoot, { recursive: true });
    const workDir = await mkdtemp(join(tmpRoot, 'test-theme-enforce-'));
    cleanups.push(() => rm(workDir, { recursive: true, force: true }));

    await cp(resolve('examples/basic'), workDir, { recursive: true });

    const capturedCalls: AiProviderCallInput[] = [];
    let scenario: 'stick-retry' | 'conversation-pass' | 'loose-skip' = 'stick-retry';

    const server = await startStudioServer({
      cwd: workDir,
      entryPoint: join(workDir, 'src', 'index.tsx'),
      port: 0,
      aiProviderOverride: async (input) => {
        capturedCalls.push(input);
        const rootContent = await readFile(join(workDir, 'src', 'Root.tsx'), 'utf8');

        if (scenario === 'stick-retry' && capturedCalls.length === 1) {
          // 1st attempt ignores Stick Animation primitives completely -> strict check MUST trigger retry!
          return {
            provider: input.provider,
            model: 'mock-writer',
            text: JSON.stringify({
              explanation: 'Created generic div scene.',
              compositionId: 'StickHero',
              files: [
                {
                  path: 'src/compositions/StickHero.tsx',
                  content: `import { AbsoluteFill } from 'flowmotion';
export function StickHero() {
  return <AbsoluteFill><div>Plain div without StickFigure</div></AbsoluteFill>;
}`,
                },
              ],
            }),
          };
        }

        if (scenario === 'stick-retry') {
          // 2nd attempt (correction retry) uses proper Stick Animation primitives
          return {
            provider: input.provider,
            model: 'mock-writer',
            text: JSON.stringify({
              explanation: 'Rewrote StickHero using StickStage and StickFigure.',
              compositionId: 'StickHero',
              files: [
                {
                  path: 'src/compositions/StickHero.tsx',
                  content: `import { StickFigure, StickProp, StickStage } from 'flowmotion/themes/stick';
export function StickHero() {
  return (
    <StickStage>
      <StickFigure pose="wave" expression="happy" />
      <StickProp type="lightbulb" />
    </StickStage>
  );
}`,
                },
              ],
            }),
          };
        }

        if (scenario === 'conversation-pass') {
          return {
            provider: input.provider,
            model: 'mock-writer',
            text: JSON.stringify({
              explanation: 'Updated TalkVideo with ConversationSceneTemplate.',
              compositionId: 'TalkVideo',
              files: [
                {
                  path: 'src/compositions/TalkVideo.tsx',
                  content: `import { ConversationSceneTemplate } from 'flowmotion/themes/conversation';
export function TalkVideo() {
  return (
    <ConversationSceneTemplate
      title="Standup"
      characters={[{ id: 'a', name: 'Alex' }, { id: 'b', name: 'Maya' }]}
      dialogue={[{ speakerId: 'a', text: 'Ready?' }, { speakerId: 'b', text: 'Let us go!' }]}
    />
  );
}`,
                },
              ],
            }),
          };
        }

        // loose-skip
        return {
          provider: input.provider,
          model: 'mock-writer',
          text: JSON.stringify({
            explanation: 'Plain scene with strict enforcement disabled.',
            compositionId: 'StickHero',
            files: [
              {
                path: 'src/compositions/StickHero.tsx',
                content: `import { AbsoluteFill } from 'flowmotion';
export function StickHero() {
  return <AbsoluteFill><div>Custom non-stick canvas</div></AbsoluteFill>;
}`,
              },
              {
                path: 'src/Root.tsx',
                content: rootContent,
              },
            ],
          }),
        };
      },
    });
    cleanups.push(server.close);

    const baseUrl = server.url.replace(/\/$/, '');

    // 1. Create a Stick Animation video via /new-video
    const newStickRes = await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'StickHero',
        theme: 'stick',
      }),
    });
    expect(newStickRes.status).toBe(200);
    const newStickJson = (await newStickRes.json()) as {
      theme?: string;
      strictTheme?: boolean;
    };
    expect(newStickJson.theme).toBe('stick');
    expect(newStickJson.strictTheme).toBe(true);

    // 2. Prompt AI Chat on StickHero -> 1st response violates stick theme, middleware auto-retries once!
    scenario = 'stick-retry';
    const chatRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Make the stick person wave next to a lightbulb',
        activeCompositionId: 'StickHero',
        settings: { provider: 'gemini' },
      }),
    });
    expect(chatRes.status).toBe(200);
    const chatJson = (await chatRes.json()) as {
      theme?: string;
      themeCompliance?: {
        theme: string;
        enforced: boolean;
        valid: boolean;
        retried: boolean;
        usedPrimitives: string[];
      };
    };

    expect(capturedCalls).toHaveLength(2);
    expect(capturedCalls[0]!.systemPrompt).toContain('STRICT THEME ENFORCEMENT: "Stick Animation"');
    expect(capturedCalls[0]!.systemPrompt).toContain("flowmotion/themes/stick");
    expect(capturedCalls[0]!.messages[0]!.content).toContain('[STRICT THEME CONTRACT: "Stick Animation"]');
    expect(capturedCalls[1]!.messages.at(-1)?.content).toContain('violated the strict "Stick Animation" theme contract');

    expect(chatJson.theme).toBe('stick');
    expect(chatJson.themeCompliance).toMatchObject({
      theme: 'stick',
      enforced: true,
      valid: true,
      retried: true,
    });
    expect(chatJson.themeCompliance?.usedPrimitives).toContain('StickFigure');
    expect(await readFile(join(workDir, 'src', 'compositions', 'StickHero.tsx'), 'utf8')).toContain(
      "from 'flowmotion/themes/stick'",
    );

    // 3. Conversation compliant on 1st call -> no retry needed
    scenario = 'conversation-pass';
    capturedCalls.length = 0;
    await fetch(`${baseUrl}/__flowmotion/api/ai/new-video`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compositionId: 'TalkVideo',
        theme: 'conversation',
      }),
    });
    const convChatRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Make two coworkers discuss the launch',
        activeCompositionId: 'TalkVideo',
        settings: { provider: 'gemini' },
      }),
    });
    expect(convChatRes.status).toBe(200);
    const convChatJson = (await convChatRes.json()) as {
      themeCompliance?: { theme: string; valid: boolean; retried: boolean };
    };
    expect(capturedCalls).toHaveLength(1);
    expect(capturedCalls[0]!.systemPrompt).toContain("flowmotion/themes/conversation");
    expect(capturedCalls[0]!.messages[0]!.content).toContain('ConversationCharacter');
    expect(convChatJson.themeCompliance).toMatchObject({
      theme: 'conversation',
      valid: true,
      retried: false,
    });

    // 4. With strictTheme: false, middleware does NOT retry non-compliant code
    scenario = 'loose-skip';
    capturedCalls.length = 0;
    const looseRes = await fetch(`${baseUrl}/__flowmotion/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Override with custom canvas',
        activeCompositionId: 'StickHero',
        theme: 'stick',
        strictTheme: false,
        settings: { provider: 'gemini' },
      }),
    });
    expect(looseRes.status).toBe(200);
    const looseJson = (await looseRes.json()) as {
      themeCompliance?: { enforced: boolean; valid: boolean; retried: boolean };
    };
    expect(capturedCalls).toHaveLength(1);
    expect(looseJson.themeCompliance).toMatchObject({
      enforced: false,
      valid: false,
      retried: false,
    });
  }, 60000);
});
