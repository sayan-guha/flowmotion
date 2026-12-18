// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AbsoluteFill, Composition } from '../../src/core/index.js';
import { StudioApp, scanSceneElements } from '../../src/studio/index.js';

function MultiElementScene() {
  return (
    <AbsoluteFill data-fm-type="background" data-fm-element="Night Sky" style={{ backgroundColor: '#0f172a' }}>
      <h1 style={{ color: '#f8fafc', fontSize: 48 }}>Hero Headline</h1>
      <div
        data-fm-type="speech-bubble"
        data-fm-element="Greeting Bubble"
        style={{ backgroundColor: '#ffffff', color: '#111827', borderRadius: 16, padding: 12 }}
      >
        Hello there!
      </div>
      <svg data-fm-type="character" data-fm-element="Stick Hero" width="120" height="180">
        <circle cx="60" cy="30" r="20" />
        <line x1="60" y1="50" x2="60" y2="120" />
      </svg>
      <img src="/logo.png" alt="Brand Logo" />
      <div
        data-fm-type="object"
        data-fm-element="Accent Orb"
        style={{ width: 60, height: 60, borderRadius: '50%', backgroundColor: '#6366f1' }}
      />
    </AbsoluteFill>
  );
}

function WysiwygTestRoot() {
  return (
    <Composition
      id="MultiScene"
      component={MultiElementScene}
      width={1280}
      height={720}
      fps={30}
      durationInFrames={60}
    />
  );
}

describe('Studio WYSIWYG Scene Elements & Targeted Prompting', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('scanSceneElements classifies background, text, speech-bubble, character, image, and object', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    render(<MultiElementScene />, { container });

    const items = scanSceneElements(container, 1280, 720);
    const byCategory = new Map(items.map((item) => [item.category, item]));

    expect(byCategory.get('background')?.label).toBe('Night Sky');
    expect(byCategory.get('text')?.label).toBe('Hero Headline');
    expect(byCategory.get('speech-bubble')?.label).toBe('Greeting Bubble');
    expect(byCategory.get('character')?.label).toBe('Stick Hero');
    expect(byCategory.get('image')?.label).toBe('Brand Logo');
    expect(byCategory.get('object')?.label).toBe('Accent Orb');

    container.remove();
  });

  it('displays elements below Player, lets user select one, and prompts to edit only that object', async () => {
    const sentRequests: Array<{
      prompt?: string;
      targetElement?: { label: string; category: string; frame: number };
    }> = [];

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

      if (url.endsWith('/__flowmotion/api/ai/chat')) {
        sentRequests.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(
          JSON.stringify({
            message: 'Updated only Greeting Bubble.',
            compositionId: 'MultiScene',
            files: [],
            provider: 'gemini',
            model: 'gemini-2.5-flash',
          }),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={WysiwygTestRoot} />);

    // Tray below Player lists scanned scene elements
    const tray = await screen.findByLabelText('Scene Elements WYSIWYG Tray');
    const trayScope = within(tray);
    const bubbleBtn = await trayScope.findByRole('button', { name: /SPEECH.*Greeting Bubble/i });
    expect(trayScope.getByRole('button', { name: /CHAR.*Stick Hero/i })).toBeTruthy();
    expect(trayScope.getByRole('button', { name: /TEXT.*Hero Headline/i })).toBeTruthy();

    fireEvent.click(bubbleBtn);

    // Quick-prompt bar appears in bottom tray and target lock appears in AI Chat
    const quickInput = await screen.findByPlaceholderText(/Prompt to change only "Greeting Bubble"/i);
    expect(screen.getByText(/Editing only:/i)).toBeTruthy();

    fireEvent.change(quickInput, { target: { value: 'Make the bubble text Welcome!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Selected' }));

    await waitFor(() => {
      expect(sentRequests.length).toBe(1);
    });
    expect(sentRequests[0]!.prompt).toBe('Make the bubble text Welcome!');
    expect(sentRequests[0]!.targetElement?.label).toBe('Greeting Bubble');
    expect(sentRequests[0]!.targetElement?.category).toBe('speech-bubble');
    expect(sentRequests[0]!.targetElement?.frame).toBe(0);

    expect(await screen.findByText('Updated only Greeting Bubble.')).toBeTruthy();
  });

  it('opens Add Narration for a selected text element, calls OpenAI TTS, and supports Undo Narration', async () => {
    const sentTtsBodies: Array<Record<string, unknown>> = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/__flowmotion/api/ai/status')) {
        return new Response(
          JSON.stringify({
            defaultProvider: 'openai',
            projectRoot: '/project',
            providers: [
              {
                id: 'openai',
                label: 'OpenAI / Compatible',
                configured: true,
                defaultModel: 'gpt-4o-mini',
                envVar: 'OPENAI_API_KEY',
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/tts')) {
        sentTtsBodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        return new Response(
          JSON.stringify({
            publicPath: 'narration/hero-headline-f0.mp3',
            audioUrl: '/narration/hero-headline-f0.mp3',
            voice: 'nova',
            model: 'gpt-4o-mini-tts',
            startFrame: 0,
            durationSeconds: 1.4,
            attachedFile: 'src/compositions/MultiScene.tsx',
            snapshotId: 'tts-snap-1',
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/revert')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={WysiwygTestRoot} />);

    const tray = await screen.findByLabelText('Scene Elements WYSIWYG Tray');
    const trayScope = within(tray);
    const headlineBtn = await trayScope.findByRole('button', { name: /TEXT.*Hero Headline/i });
    fireEvent.click(headlineBtn);

    const addNarrationBtn = await trayScope.findByRole('button', { name: 'Add Narration' });
    fireEvent.click(addNarrationBtn);

    const scriptBox = (await trayScope.findByLabelText(/Narration Script/i)) as HTMLTextAreaElement;
    expect(scriptBox.value).toBe('Hero Headline');

    const voiceSelect = trayScope.getByLabelText('Voice') as HTMLSelectElement;
    fireEvent.change(voiceSelect, { target: { value: 'nova' } });

    fireEvent.click(trayScope.getByRole('button', { name: 'Generate & Add Voiceover' }));

    await waitFor(() => {
      expect(sentTtsBodies.length).toBe(1);
    });
    expect(sentTtsBodies[0]!.text).toBe('Hero Headline');
    expect(sentTtsBodies[0]!.voice).toBe('nova');
    expect(sentTtsBodies[0]!.compositionId).toBe('MultiScene');

    expect(
      await trayScope.findByText(/Added staticFile\('narration\/hero-headline-f0\.mp3'\) @ f0/i),
    ).toBeTruthy();

    fireEvent.click(trayScope.getByRole('button', { name: 'Undo Narration' }));
    await waitFor(() => {
      expect(trayScope.getByRole('button', { name: 'Narration Undone' })).toBeTruthy();
    });
  });

  it('opens a floating Edit Text popup automatically on text selection and saves without AI', async () => {
    const editRequests: Array<Record<string, unknown>> = [];
    const chatRequests: Array<Record<string, unknown>> = [];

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
                configured: false,
                defaultModel: 'gemini-2.5-flash',
                envVar: 'GEMINI_API_KEY',
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/chat')) {
        chatRequests.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
        return new Response('{}', { status: 200 });
      }

      if (url.endsWith('/__flowmotion/api/ai/edit-text')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        editRequests.push(body);
        return new Response(
          JSON.stringify({
            updatedFile: 'src/compositions/MultiScene.tsx',
            oldText: body.oldText,
            newText: body.newText,
            snapshotId: 'txt-snap-1',
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/revert')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={WysiwygTestRoot} />);

    const tray = await screen.findByLabelText('Scene Elements WYSIWYG Tray');
    const trayScope = within(tray);
    const headlineBtn = await trayScope.findByRole('button', { name: /TEXT.*Hero Headline/i });

    // Selecting a text element opens the popup automatically (even without an AI key)
    fireEvent.click(headlineBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Edit Text Content' });
    const textInput = within(dialog).getByLabelText('Text content') as HTMLTextAreaElement;
    expect(textInput.value).toBe('Hero Headline');

    fireEvent.change(textInput, { target: { value: 'Direct Edited Title' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Text' }));

    await waitFor(() => {
      expect(editRequests.length).toBe(1);
    });
    expect(chatRequests.length).toBe(0);
    expect(editRequests[0]!.oldText).toBe('Hero Headline');
    expect(editRequests[0]!.newText).toBe('Direct Edited Title');
    expect(editRequests[0]!.compositionId).toBe('MultiScene');

    expect(
      await within(dialog).findByText('Saved to src/compositions/MultiScene.tsx'),
    ).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      expect(textInput.value).toBe('Hero Headline');
    });
  });

  it('hides primary Voice-over selector when Auto-generate narration is checked, shows auto-voice note, and caps duration at 300s', async () => {
    const newVideoBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/__flowmotion/api/ai/new-video')) {
          const parsed = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          newVideoBodies.push(parsed);
          return new Response(
            JSON.stringify({
              compositionId: 'MultiScene',
              createdFiles: ['src/compositions/MultiScene.tsx'],
              removedFiles: [],
              snapshotId: 'snap-new-1',
            }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 200 });
      }),
    );

    render(<StudioApp rootComponent={WysiwygTestRoot} />);

    fireEvent.click(await screen.findByRole('button', { name: '+ New Video' }));
    const dialog = await screen.findByRole('dialog', { name: 'Start New Video' });

    expect(within(dialog).queryByLabelText('Voice-over')).toBeNull();
    const langSelect = (await within(dialog).findByLabelText('Language')) as HTMLSelectElement;
    expect(langSelect.value).toBe('English');
    fireEvent.change(langSelect, { target: { value: 'Hindi' } });

    const durInput = within(dialog).getByLabelText(/Duration \(seconds/i) as HTMLInputElement;
    expect(durInput.max).toBe('300');
    fireEvent.change(durInput, { target: { value: '500' } });

    fireEvent.click(within(dialog).getByLabelText('Auto-generate narration'));

    expect(within(dialog).queryByLabelText('Voice-over')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Preview voice sample' })).toBeNull();
    expect(
      within(dialog).getByText(/Appropriate voices will be selected automatically based on the storyboard, speakers, and language/i),
    ).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Start New Video' }));

    await waitFor(() => {
      expect(newVideoBodies.length).toBe(1);
    });
    expect(newVideoBodies[0]!.language).toBe('Hindi');
    expect(newVideoBodies[0]!.autoNarrate).toBe(true);
    expect(newVideoBodies[0]!.narrationVoice).toBeUndefined();
    expect(newVideoBodies[0]!.durationInFrames).toBe(9000);
  });

  it('filters visible Scene Elements and Narration elements using the search input', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/__flowmotion/api/ai/session/MultiScene')) {
          return new Response(
            JSON.stringify({
              compositionId: 'MultiScene',
              autoNarrate: true,
              narrations: [
                {
                  id: 'nar-search-1',
                  text: 'Quantum rocket launch briefing',
                  voice: 'nova',
                  model: 'gpt-4o-mini-tts',
                  startFrame: 10,
                  publicPath: 'narration/rocket.mp3',
                  audioUrl: '/narration/rocket.mp3',
                  createdAt: Date.now(),
                },
              ],
              entries: [],
              uploadedFiles: [],
            }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 200 });
      }),
    );

    render(<StudioApp rootComponent={WysiwygTestRoot} />);

    const tray = await screen.findByLabelText('Scene Elements WYSIWYG Tray');
    const trayScope = within(tray);
    await trayScope.findByRole('button', { name: /TEXT.*Hero Headline/i });

    const searchInput = trayScope.getByLabelText('Search scene elements') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'Greeting' } });

    expect(trayScope.queryByRole('button', { name: /TEXT.*Hero Headline/i })).toBeNull();
    expect(trayScope.getByRole('button', { name: /SPEECH.*Greeting Bubble/i })).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: 'Quantum' } });
    expect(trayScope.queryByRole('button', { name: /SPEECH.*Greeting Bubble/i })).toBeNull();
    expect(trayScope.getByRole('button', { name: /VO.*Quantum rocket launch briefing/i })).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: 'nonexistent-item' } });
    expect(trayScope.getByText(/No scene elements matching "nonexistent-item"\./)).toBeTruthy();

    fireEvent.click(trayScope.getByRole('button', { name: 'Clear scene elements search' }));
    expect(searchInput.value).toBe('');
    expect(trayScope.getByRole('button', { name: /TEXT.*Hero Headline/i })).toBeTruthy();
  });

  it('lists narration elements in tray and opens Edit Narration popup to edit text, voice, and start frame', async () => {
    const updateBodies: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/__flowmotion/api/ai/session/MultiScene')) {
          return new Response(
            JSON.stringify({
              compositionId: 'MultiScene',
              autoNarrate: true,
              narrationVoice: 'nova',
              narrations: [
                {
                  id: 'nar-test-1',
                  text: 'First spoken line',
                  voice: 'nova',
                  model: 'gpt-4o-mini-tts',
                  startFrame: 12,
                  publicPath: 'narration/line1-f12.mp3',
                  audioUrl: '/narration/line1-f12.mp3',
                  createdAt: Date.now(),
                },
              ],
              entries: [],
              uploadedFiles: [],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/__flowmotion/api/ai/update-narration')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          updateBodies.push(body);
          return new Response(
            JSON.stringify({
              narration: {
                id: 'nar-test-1',
                text: body.text,
                voice: body.voice,
                model: 'gpt-4o-mini-tts',
                startFrame: body.startFrame,
                publicPath: 'narration/line1-updated.mp3',
                audioUrl: '/narration/line1-updated.mp3',
                createdAt: Date.now(),
              },
              updatedFile: 'src/compositions/MultiScene.tsx',
              regeneratedAudio: true,
              snapshotId: 'nar-snap-1',
            }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 200 });
      }),
    );

    render(<StudioApp rootComponent={WysiwygTestRoot} />);

    const tray = await screen.findByLabelText('Scene Elements WYSIWYG Tray');
    const trayScope = within(tray);

    const narCard = await trayScope.findByRole('button', { name: /VO.*First spoken line/i });
    fireEvent.click(narCard);

    const dialog = await screen.findByRole('dialog', { name: 'Edit Narration' });
    const textInput = within(dialog).getByLabelText('Narration text') as HTMLTextAreaElement;
    const voiceSelect = within(dialog).getByLabelText('Narration voice') as HTMLSelectElement;
    const frameInput = within(dialog).getByLabelText('Narration start frame') as HTMLInputElement;

    expect(textInput.value).toBe('First spoken line');
    expect(voiceSelect.value).toBe('nova');
    expect(frameInput.value).toBe('12');

    fireEvent.change(textInput, { target: { value: 'Edited narration sentence' } });
    fireEvent.change(voiceSelect, { target: { value: 'alloy' } });
    fireEvent.change(frameInput, { target: { value: '28' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Narration' }));

    await waitFor(() => {
      expect(updateBodies.length).toBe(1);
    });
    expect(updateBodies[0]).toMatchObject({
      compositionId: 'MultiScene',
      narrationId: 'nar-test-1',
      text: 'Edited narration sentence',
      voice: 'alloy',
      startFrame: 28,
    });

    await trayScope.findByRole('button', { name: /VO.*Edited narration sentence.*alloy · f28/i });
  });
});
