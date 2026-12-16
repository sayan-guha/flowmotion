// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Composition } from '../../src/core/index.js';
import { StudioApp } from '../../src/studio/index.js';

function SampleComp() {
  return <div data-testid="sample-stage">Sample</div>;
}

function SecondComp() {
  return <div data-testid="second-stage">Second</div>;
}

function TestRoot({ includeLaunch = false }: { includeLaunch?: boolean }) {
  return (
    <>
      <Composition
        id="SampleVideo"
        component={SampleComp}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={120}
      />
      {includeLaunch && (
        <Composition
          id="ProductLaunch"
          component={SecondComp}
          width={1280}
          height={720}
          fps={30}
          durationInFrames={240}
        />
      )}
    </>
  );
}

describe('StudioApp Guided Questions, Storyboard Preview & Edit Dialog', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('asks clarifying questions, renders storyboard with Continue/Edit buttons, edits in popup, and generates video', async () => {
    const chatRequests: Array<Record<string, unknown>> = [];
    const sessionPutPayloads: Array<Record<string, unknown>> = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/__flowmotion/api/ai/status')) {
        return new Response(
          JSON.stringify({
            defaultProvider: 'gemini',
            projectRoot: '/project',
            providers: [
              {
                id: 'gemini',
                label: 'Google Gemini',
                configured: true,
                defaultModel: 'gemini-2.5-flash',
                envVar: 'GEMINI_API_KEY',
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.includes('/__flowmotion/api/ai/session/') && init?.method === 'PUT') {
        sessionPutPayloads.push(JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      if (url.endsWith('/__flowmotion/api/ai/chat')) {
        const payload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        chatRequests.push(payload);

        if (payload.stage === 'questions') {
          return new Response(
            JSON.stringify({
              responseType: 'questions',
              message: 'Quick questions to dial in your launch video:',
              questions: [
                {
                  id: 'q1',
                  question: 'Who is your primary audience?',
                  placeholder: 'Founders or devs',
                  suggestions: ['Developers', 'Founders'],
                },
                {
                  id: 'q2',
                  question: 'What tone should the script have?',
                  suggestions: ['Bold & punchy', 'Warm & helpful'],
                },
              ],
              files: [],
              provider: 'gemini',
              model: 'gemini-2.5-flash',
            }),
            { status: 200 },
          );
        }

        if (payload.stage === 'storyboard') {
          return new Response(
            JSON.stringify({
              responseType: 'storyboard',
              message: 'Drafted your script & storyboard. Click Continue or Edit to tweak it.',
              storyboard: {
                id: 'sb-1',
                title: 'Initial Launch Script',
                summary: 'Two-scene product reveal.',
                tone: 'Bold & punchy',
                totalDurationSeconds: 7,
                scenes: [
                  {
                    id: 'sc-1',
                    sceneNumber: 1,
                    title: 'Hook Scene',
                    durationSeconds: 3,
                    visuals: 'Kinetic typography reveal',
                    onScreenText: 'Build Fast',
                    narration: 'Create React motion graphics fast.',
                  },
                  {
                    id: 'sc-2',
                    sceneNumber: 2,
                    title: 'CTA Scene',
                    durationSeconds: 4,
                    visuals: 'Studio demo card',
                    onScreenText: 'Try Flowmotion',
                    narration: 'Export cleanly to MP4.',
                  },
                ],
              },
              files: [],
              provider: 'gemini',
              model: 'gemini-2.5-flash',
            }),
            { status: 200 },
          );
        }

        return new Response(
          JSON.stringify({
            responseType: 'video',
            message: 'Generated ProductLaunch composition from your edited storyboard.',
            compositionId: 'ProductLaunch',
            snapshotId: 'snap-launch',
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            files: [
              {
                path: 'src/compositions/ProductLaunch.tsx',
                action: 'created',
                content: 'export function ProductLaunch() { return null; }',
              },
            ],
          }),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={() => <TestRoot includeLaunch={false} />} />);

    // 1. User prompts for a video -> triggers clarifying questions stage
    const promptBox = await screen.findByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(promptBox, { target: { value: 'Create a launch video for my app' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    expect(await screen.findByText('Quick questions to dial in your launch video:')).toBeTruthy();
    expect(screen.getByText('1. Who is your primary audience?')).toBeTruthy();
    expect(chatRequests[0]!.stage).toBe('questions');

    // 2. Answer clarifying questions using suggestion chip + text input, then Generate Storyboard
    fireEvent.click(screen.getByRole('button', { name: 'Developers' }));
    const toneInput = screen.getByLabelText('Answer 2: What tone should the script have?');
    fireEvent.change(toneInput, { target: { value: 'Bold & punchy with energetic beats' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Storyboard' }));

    expect(await screen.findByText('Initial Launch Script')).toBeTruthy();
    expect(chatRequests[1]!.stage).toBe('storyboard');
    expect(String(chatRequests[1]!.prompt)).toContain('Developers');
    expect(String(chatRequests[1]!.prompt)).toContain('Bold & punchy with energetic beats');

    const continueBtn = screen.getByRole('button', { name: 'Continue' });
    const editBtn = screen.getByRole('button', { name: 'Edit' });
    expect(continueBtn).toBeTruthy();
    expect(editBtn).toBeTruthy();

    // 3. Click Edit -> opens editable Storyboard & Script wizard dialog popup
    fireEvent.click(editBtn);
    const dialog = await screen.findByRole('dialog', { name: 'Edit Storyboard & Script' });

    // Initial wizard step is Overview (only Overview fields rendered)
    expect(within(dialog).getByLabelText('Storyboard Title')).toBeTruthy();
    expect(within(dialog).queryByLabelText('Scene 1 narration')).toBeNull();

    fireEvent.change(within(dialog).getByLabelText('Storyboard Title'), {
      target: { value: 'Custom Launch Storyboard' },
    });

    // Step Next -> renders Scene 1 page only
    fireEvent.click(within(dialog).getByRole('button', { name: /Next/i }));
    expect(within(dialog).queryByLabelText('Storyboard Title')).toBeNull();
    expect(within(dialog).queryByLabelText('Scene 2 narration')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Scene 1 narration'), {
      target: { value: 'Updated opening voiceover line!' },
    });

    // + Add Scene jumps directly to Scene 3 page
    fireEvent.click(within(dialog).getByRole('button', { name: /\+ Add Scene/i }));
    expect(within(dialog).queryByLabelText('Scene 1 narration')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Scene 3 title'), {
      target: { value: 'Outro Scene' },
    });

    // Previous -> renders Scene 2 page
    fireEvent.click(within(dialog).getByRole('button', { name: /Previous/i }));
    expect(within(dialog).getByLabelText('Scene 2 title')).toBeTruthy();
    expect(within(dialog).queryByLabelText('Scene 3 title')).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

    // Modal closes, storyboard card reflects edited title/narration/3 scenes + Edited pill, and saves to session
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit Storyboard & Script' })).toBeNull();
    });
    expect(screen.getByText('Custom Launch Storyboard')).toBeTruthy();
    expect(screen.getByText('Edited')).toBeTruthy();
    expect(screen.getByText(/Updated opening voiceover line!/i)).toBeTruthy();
    expect(screen.getByText(/3 scenes/i)).toBeTruthy();
    expect(sessionPutPayloads.length).toBeGreaterThanOrEqual(1);

    // 4. Click Continue -> sends stage: 'generate' with the edited storyboard payload
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(
      await screen.findByText('Generated ProductLaunch composition from your edited storyboard.'),
    ).toBeTruthy();
    expect(chatRequests[2]!.stage).toBe('generate');
    const sentSb = chatRequests[2]!.storyboard as {
      title: string;
      scenes: Array<{ title: string; narration: string }>;
    };
    expect(sentSb.title).toBe('Custom Launch Storyboard');
    expect(sentSb.scenes).toHaveLength(3);
    expect(sentSb.scenes[0]!.narration).toBe('Updated opening voiceover line!');
    expect(sentSb.scenes[2]!.title).toBe('Outro Scene');
    expect(screen.getByRole('button', { name: 'Preview ProductLaunch' })).toBeTruthy();
  });

  it('supports Save & Continue from the edit dialog and bypassing via Guided Plan checkbox', async () => {
    const stagesSent: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/__flowmotion/api/ai/status')) {
          return new Response(
            JSON.stringify({
              defaultProvider: 'gemini',
              projectRoot: '/project',
              providers: [
                {
                  id: 'gemini',
                  label: 'Google Gemini',
                  configured: true,
                  defaultModel: 'gemini-2.5-flash',
                  envVar: 'GEMINI_API_KEY',
                },
              ],
            }),
            { status: 200 },
          );
        }

        if (url.endsWith('/__flowmotion/api/ai/chat')) {
          const payload = JSON.parse(String(init?.body ?? '{}')) as {
            stage?: string;
            storyboard?: { title?: string };
          };
          stagesSent.push(payload.stage ?? 'none');
          if (payload.stage === 'questions') {
            return new Response(
              JSON.stringify({
                responseType: 'questions',
                message: 'One question:',
                questions: [{ id: 'q1', question: 'Video length?' }],
                files: [],
                provider: 'gemini',
                model: 'gemini-2.5-flash',
              }),
              { status: 200 },
            );
          }
          if (payload.stage === 'storyboard') {
            return new Response(
              JSON.stringify({
                responseType: 'storyboard',
                message: 'Storyboard ready.',
                storyboard: {
                  id: 'sb-2',
                  title: 'Draft B',
                  summary: 'Summary B',
                  tone: 'Clean',
                  totalDurationSeconds: 4,
                  scenes: [
                    {
                      id: 's1',
                      sceneNumber: 1,
                      title: 'Intro',
                      durationSeconds: 4,
                      visuals: 'Fade in',
                      onScreenText: 'Hello',
                      narration: 'Hello world',
                    },
                  ],
                },
                files: [],
                provider: 'gemini',
                model: 'gemini-2.5-flash',
              }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              responseType: 'video',
              message: `Generated ${payload.storyboard?.title ?? 'direct'}.`,
              compositionId: 'SampleVideo',
              files: [
                {
                  path: 'src/compositions/SampleVideo.tsx',
                  action: 'updated',
                  content: 'export function SampleVideo() { return null; }',
                },
              ],
              provider: 'gemini',
              model: 'gemini-2.5-flash',
            }),
            { status: 200 },
          );
        }

        return new Response('{}', { status: 404 });
      }),
    );

    render(<StudioApp rootComponent={() => <TestRoot />} />);

    // Theme, Language, and Guided Plan live inside the Settings drawer
    expect(screen.queryByLabelText('Video theme')).toBeNull();
    expect(screen.queryByLabelText('Video language')).toBeNull();
    expect(screen.queryByLabelText('Guided storyboard planning')).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    expect(await screen.findByLabelText('Video theme')).toBeTruthy();
    expect(screen.getByLabelText('Video language')).toBeTruthy();

    // First test turning off Guided Plan goes directly to 'generate'
    const guidedToggle = await screen.findByLabelText('Guided storyboard planning');
    fireEvent.click(guidedToggle);

    const promptBox = await screen.findByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(promptBox, { target: { value: 'Quick direct animation' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));
    expect(await screen.findByText('Generated direct.')).toBeTruthy();
    expect(stagesSent).toEqual(['generate']);

    // Turn Guided Plan back on and test Skip Questions -> Edit -> Save & Continue
    fireEvent.click(guidedToggle);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    fireEvent.change(promptBox, { target: { value: 'New guided video' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));
    expect(await screen.findByText('One question:')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Skip Questions' }));
    expect(await screen.findByText('Draft B')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Storyboard & Script' });
    fireEvent.change(within(dialog).getByLabelText('Storyboard Title'), {
      target: { value: 'Draft B Revised' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save & Continue' }));

    expect(await screen.findByText('Generated Draft B Revised.')).toBeTruthy();
    expect(stagesSent).toEqual(['generate', 'questions', 'storyboard', 'generate']);
  });

  it('keeps Start New Video, Export Video, and Edit Storyboard dialogs open when clicking outside on the backdrop', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/__flowmotion/api/ai/status')) {
          return new Response(
            JSON.stringify({
              defaultProvider: 'gemini',
              projectRoot: '/project',
              providers: [
                {
                  id: 'gemini',
                  label: 'Google Gemini',
                  configured: true,
                  defaultModel: 'gemini-2.5-flash',
                  envVar: 'GEMINI_API_KEY',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/__flowmotion/api/ai/chat')) {
          const payload = JSON.parse(String(init?.body ?? '{}')) as { stage?: string };
          if (payload.stage === 'questions') {
            return new Response(
              JSON.stringify({
                responseType: 'questions',
                message: 'One question:',
                questions: [{ id: 'q1', question: 'Goal?' }],
                files: [],
                provider: 'gemini',
                model: 'gemini-2.5-flash',
              }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              responseType: 'storyboard',
              message: 'Storyboard ready.',
              storyboard: {
                id: 'sb-persist',
                title: 'Persistent Board',
                summary: 'Test summary',
                tone: 'Clean',
                totalDurationSeconds: 4,
                scenes: [
                  {
                    id: 's1',
                    sceneNumber: 1,
                    title: 'Opening',
                    durationSeconds: 4,
                    visuals: 'Title card',
                    onScreenText: 'Hi',
                    narration: 'Hello',
                  },
                ],
              },
              files: [],
              provider: 'gemini',
              model: 'gemini-2.5-flash',
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ videos: [] }), { status: 200 });
      }),
    );

    render(<StudioApp rootComponent={() => <TestRoot />} />);

    // 1. Start New Video modal stays open on backdrop click, closes on Cancel
    fireEvent.click(await screen.findByRole('button', { name: '+ New Video' }));
    const newVideoDialog = await screen.findByRole('dialog', { name: 'Start New Video' });
    fireEvent.click(newVideoDialog.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Start New Video' })).toBeTruthy();
    fireEvent.click(within(newVideoDialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Start New Video' })).toBeNull();

    // 2. Export Video modal stays open on backdrop click, closes on Cancel
    fireEvent.click(screen.getByRole('button', { name: 'Export MP4' }));
    const exportDialog = await screen.findByRole('dialog', { name: 'Export Video' });
    fireEvent.click(exportDialog.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Export Video' })).toBeTruthy();
    fireEvent.click(within(exportDialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Export Video' })).toBeNull();

    // 3. Edit Storyboard & Script dialog stays open on backdrop click, closes on Cancel
    const promptBox = await screen.findByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(promptBox, { target: { value: 'Persistent modal test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));
    expect(await screen.findByText('One question:')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip Questions' }));
    expect(await screen.findByText('Persistent Board')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const sbDialog = await screen.findByRole('dialog', { name: 'Edit Storyboard & Script' });
    fireEvent.click(sbDialog.parentElement!);
    expect(screen.getByRole('dialog', { name: 'Edit Storyboard & Script' })).toBeTruthy();
    fireEvent.click(within(sbDialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Edit Storyboard & Script' })).toBeNull();
  });

  it('supports collapsing Clips/Dock panes, progressive TTS Options disclosure, and inline Show all N scenes without nested scroll', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/__flowmotion/api/ai/status')) {
          return new Response(
            JSON.stringify({
              defaultProvider: 'gemini',
              projectRoot: '/project',
              providers: [
                {
                  id: 'gemini',
                  label: 'Google Gemini',
                  configured: true,
                  defaultModel: 'gemini-2.5-flash',
                  envVar: 'GEMINI_API_KEY',
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/__flowmotion/api/ai/chat')) {
          const payload = JSON.parse(String(init?.body ?? '{}')) as { stage?: string };
          if (payload.stage === 'questions') {
            return new Response(
              JSON.stringify({
                responseType: 'questions',
                message: 'Quick check:',
                questions: [{ id: 'q1', question: 'Audience?' }],
                files: [],
                provider: 'gemini',
                model: 'gemini-2.5-flash',
              }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              responseType: 'storyboard',
              message: '5-scene storyboard ready.',
              storyboard: {
                id: 'sb-5',
                title: 'Five Act Reel',
                summary: 'Multi-scene test',
                tone: 'Crisp',
                totalDurationSeconds: 15,
                scenes: [1, 2, 3, 4, 5].map((n) => ({
                  id: `s${n}`,
                  sceneNumber: n,
                  title: `Act ${n} Title`,
                  durationSeconds: 3,
                  visuals: `Visual ${n}`,
                  onScreenText: `Headline ${n}`,
                  narration: `Voice ${n}`,
                })),
              },
              files: [],
              provider: 'gemini',
              model: 'gemini-2.5-flash',
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ videos: [] }), { status: 200 });
      }),
    );

    render(<StudioApp rootComponent={() => <TestRoot />} />);

    // 1. Toggle Clips bin off and back on
    expect(await screen.findByPlaceholderText('Filter compositions...')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clips' }));
    expect(screen.queryByPlaceholderText('Filter compositions...')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clips' }));
    expect(screen.getByPlaceholderText('Filter compositions...')).toBeTruthy();

    // 2. Toggle Dock off and back on
    expect(screen.getByPlaceholderText(/Describe a video to create or edit/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dock' }));
    expect(screen.queryByPlaceholderText(/Describe a video to create or edit/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dock' }));

    // 3. + Narration hides advanced TTS options until Options is clicked
    const tray = await screen.findByLabelText('Scene Elements WYSIWYG Tray');
    fireEvent.click(within(tray).getByRole('button', { name: '+ Narration' }));
    expect(within(tray).queryByLabelText('TTS Model')).toBeNull();
    fireEvent.click(within(tray).getByRole('button', { name: 'Options' }));
    expect(within(tray).getByLabelText('TTS Model')).toBeTruthy();

    // 4. 5-scene storyboard shows first 3 scenes inline + "Show all 5 scenes" disclosure
    const promptBox = await screen.findByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(promptBox, { target: { value: 'Five act video' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));
    expect(await screen.findByText('Quick check:')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip Questions' }));

    expect(await screen.findByText('Five Act Reel')).toBeTruthy();
    expect(screen.getByText(/Scene 3: Act 3 Title/)).toBeTruthy();
    expect(screen.queryByText(/Scene 5: Act 5 Title/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show all 5 scenes' }));
    expect(screen.getByText(/Scene 5: Act 5 Title/)).toBeTruthy();
  });
});
