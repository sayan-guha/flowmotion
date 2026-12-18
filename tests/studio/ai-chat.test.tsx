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

function DynamicRoot({ includeSecond = false }: { includeSecond?: boolean }) {
  return (
    <>
      <Composition
        id="SampleVideo"
        component={SampleComp}
        width={640}
        height={360}
        fps={30}
        durationInFrames={30}
      />
      {includeSecond && (
        <Composition
          id="SparkleTitle"
          component={SecondComp}
          width={640}
          height={360}
          fps={30}
          durationInFrames={45}
        />
      )}
    </>
  );
}

describe('StudioApp AI Chat Window', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders AI Chat by default, sends prompts, shows generated code, and supports Undo', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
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
        return new Response(
          JSON.stringify({
            message: 'Created SparkleTitle composition.',
            compositionId: 'SparkleTitle',
            snapshotId: 'snap-123',
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            files: [
              {
                path: 'src/compositions/SparkleTitle.tsx',
                action: 'created',
                content: 'export function SparkleTitle() { return null; }',
              },
            ],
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

    render(<StudioApp rootComponent={() => <DynamicRoot includeSecond={false} />} />);

    const textarea = await screen.findByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(textarea, { target: { value: 'Make a sparkle title video' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    expect(await screen.findByText('Created SparkleTitle composition.')).toBeTruthy();
    expect(screen.getByText('+ src/compositions/SparkleTitle.tsx')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'View Code' }));
    expect(await screen.findByText(/export function SparkleTitle/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Undo Changes' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Reverted' })).toBeTruthy();
    });

    const revertCall = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith('/__flowmotion/api/ai/revert'),
    );
    expect(revertCall).toBeTruthy();
  });

  it('updates compositions live on re-render and starts playback when Preview is clicked', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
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
        return new Response(
          JSON.stringify({
            message: 'Created SparkleTitle composition.',
            compositionId: 'SparkleTitle',
            snapshotId: 'snap-456',
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            files: [
              {
                path: 'src/compositions/SparkleTitle.tsx',
                action: 'created',
                content: 'export function SparkleTitle() { return null; }',
              },
            ],
          }),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    let showSecond = false;
    const MutableRoot = () => <DynamicRoot includeSecond={showSecond} />;

    const { rerender } = render(<StudioApp rootComponent={MutableRoot} />);

    // Initially only SampleVideo is registered
    expect(await screen.findByTestId('sample-stage')).toBeTruthy();

    const textarea = await screen.findByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(textarea, { target: { value: 'Create SparkleTitle' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    const previewBtn = await screen.findByRole('button', { name: 'Preview SparkleTitle' });

    // Simulate Vite Fast Refresh updating Root with the new SparkleTitle composition
    showSecond = true;
    rerender(<StudioApp rootComponent={MutableRoot} />);

    // Studio auto-selects SparkleTitle once registered
    expect(await screen.findByTestId('second-stage')).toBeTruthy();

    // Pause playback first, then click Preview SparkleTitle and verify it plays
    const pauseBtn = await screen.findByRole('button', { name: 'Pause' }, { timeout: 5000 });
    fireEvent.click(pauseBtn);
    expect(await screen.findByRole('button', { name: 'Play' })).toBeTruthy();

    fireEvent.click(previewBtn);
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeTruthy();

    // Simulate Undo removing SparkleTitle from Root
    showSecond = false;
    rerender(<StudioApp rootComponent={MutableRoot} />);
    await waitFor(() => {
      expect(screen.queryByTestId('second-stage')).toBeNull();
      expect(screen.getByTestId('sample-stage')).toBeTruthy();
    });
  });

  it('lets the user configure or omit temperature in AI Settings', async () => {
    const sentSettings: Array<Record<string, unknown>> = [];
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
                defaultBaseUrl: 'https://api.openai.com/v1',
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/chat')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { settings?: Record<string, unknown> };
        sentSettings.push(body.settings ?? {});
        return new Response(
          JSON.stringify({
            message: 'OK',
            files: [],
            provider: 'openai',
            model: 'gpt-4o-mini',
          }),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={() => <DynamicRoot includeSecond={false} />} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    const tempInput = await screen.findByPlaceholderText('Omit');
    fireEvent.change(tempInput, { target: { value: '0.8' } });

    const textarea = screen.getByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(textarea, { target: { value: 'Test temp' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    await waitFor(() => {
      expect(sentSettings.length).toBe(1);
    });
    expect(sentSettings[0]!.temperature).toBe(0.8);

    fireEvent.click(screen.getByRole('button', { name: 'Default' }));
    expect((tempInput as HTMLInputElement).value).toBe('');
  });

  it('loads available models for the configured provider/key and lets user select one', async () => {
    const sentSettings: Array<Record<string, unknown>> = [];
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
                defaultBaseUrl: 'https://api.openai.com/v1',
              },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/models')) {
        return new Response(
          JSON.stringify({
            provider: 'openai',
            models: [
              { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
              { id: 'gpt-5-mini', label: 'gpt-5-mini' },
              { id: 'o3-mini', label: 'o3-mini' },
            ],
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/chat')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { settings?: Record<string, unknown> };
        sentSettings.push(body.settings ?? {});
        return new Response(
          JSON.stringify({
            message: 'OK',
            files: [],
            provider: 'openai',
            model: String(body.settings?.model ?? 'gpt-4o-mini'),
          }),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={() => <DynamicRoot includeSecond={false} />} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    const modelSelect = (await screen.findByRole('combobox', { name: 'Model' })) as HTMLSelectElement;
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'gpt-5-mini' })).toBeTruthy();
    });

    fireEvent.change(modelSelect, { target: { value: 'gpt-5-mini' } });
    expect(modelSelect.value).toBe('gpt-5-mini');

    const textarea = screen.getByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(textarea, { target: { value: 'Use selected model' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    await waitFor(() => {
      expect(sentSettings.length).toBe(1);
    });
    expect(sentSettings[0]!.model).toBe('gpt-5-mini');
  });

  it('attaches image and text files and sends them with the chat prompt', async () => {
    const sentPayloads: Array<{
      prompt?: string;
      attachments?: Array<{ name: string; mimeType: string; dataBase64: string }>;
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
        sentPayloads.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(
          JSON.stringify({
            message: 'Built video using your brand guide and logo.',
            files: [],
            savedAssets: [
              {
                name: 'logo.png',
                kind: 'image',
                mimeType: 'image/png',
                publicPath: 'uploads/logo.png',
              },
            ],
            provider: 'gemini',
            model: 'gemini-2.5-flash',
          }),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={() => <DynamicRoot includeSecond={false} />} />);

    const fileInput = await screen.findByLabelText('Upload guide files');
    const imgFile = new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', {
      type: 'image/png',
    });
    const txtFile = new File(['Scene 1: Intro'], 'script.txt', {
      type: 'text/plain',
    });

    fireEvent.change(fileInput, { target: { files: [imgFile, txtFile] } });

    expect(await screen.findByText('logo.png')).toBeTruthy();
    expect(await screen.findByText('script.txt')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    await waitFor(() => {
      expect(sentPayloads.length).toBe(1);
    });
    expect(sentPayloads[0]!.attachments).toHaveLength(2);
    expect(sentPayloads[0]!.attachments![0]!.name).toBe('logo.png');
    expect(sentPayloads[0]!.attachments![0]!.mimeType).toBe('image/png');
    expect(sentPayloads[0]!.attachments![1]!.name).toBe('script.txt');
    expect(
      Buffer.from(sentPayloads[0]!.attachments![1]!.dataBase64, 'base64').toString('utf8'),
    ).toBe('Scene 1: Intro');

    expect(await screen.findByText("staticFile('uploads/logo.png')")).toBeTruthy();
  });

  it('clears conversation and triggers workspace reset via + New Video button with Undo Reset', async () => {
    const newVideoPayloads: Array<Record<string, unknown>> = [];
    const revertPayloads: Array<Record<string, unknown>> = [];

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
        return new Response(
          JSON.stringify({
            message: 'Created old intro composition.',
            compositionId: 'SampleVideo',
            snapshotId: 'snap-old',
            provider: 'gemini',
            model: 'gemini-2.5-flash',
            files: [],
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/new-video')) {
        newVideoPayloads.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(
          JSON.stringify({
            compositionId: 'BrandIntro',
            createdFiles: ['src/compositions/BrandIntro.tsx', 'src/Root.tsx'],
            removedFiles: ['src/compositions/SampleVideo.tsx'],
            snapshotId: 'snap-reset-1',
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/revert')) {
        revertPayloads.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={() => <DynamicRoot includeSecond={false} />} />);

    const textarea = await screen.findByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(textarea, { target: { value: 'Old chat prompt message' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    expect(await screen.findByText('Old chat prompt message')).toBeTruthy();
    expect(await screen.findByText('Created old intro composition.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /\+ New Video/i }));
    const dialog = await screen.findByRole('dialog', { name: 'Start New Video' });
    expect(dialog).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Video Name'), {
      target: { value: 'Brand Intro' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start New Video' }));

    await waitFor(() => {
      expect(newVideoPayloads).toHaveLength(1);
    });
    expect(newVideoPayloads[0]).toMatchObject({
      compositionId: 'Brand Intro',
      width: 1280,
      height: 720,
      fps: 30,
      durationInFrames: 120,
    });

    expect(await screen.findByText('Started new video "BrandIntro"')).toBeTruthy();
    expect(screen.queryByText('Old chat prompt message')).toBeNull();
    expect(screen.queryByText('Created old intro composition.')).toBeNull();
    expect(window.sessionStorage.getItem('flowmotion_ai_chat_history_v1')).toBe('[]');

    fireEvent.click(screen.getByRole('button', { name: 'Undo Reset' }));
    await waitFor(() => {
      expect(revertPayloads).toHaveLength(1);
    });
    expect(revertPayloads[0]).toEqual({ snapshotId: 'snap-reset-1' });
    expect(await screen.findByText('Restored previous videos')).toBeTruthy();
  });

  it('supports deleting a composition with Undo Delete and exporting MP4 with progress/download', async () => {
    const deletePayloads: Array<Record<string, unknown>> = [];
    const revertPayloads: Array<Record<string, unknown>> = [];
    const exportPayloads: Array<Record<string, unknown>> = [];
    let statusCalls = 0;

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

      if (url.endsWith('/__flowmotion/api/ai/delete-composition')) {
        deletePayloads.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(
          JSON.stringify({
            compositionId: 'SampleVideo',
            updatedRootFile: 'src/Root.tsx',
            removedFiles: ['src/compositions/SampleVideo.tsx'],
            snapshotId: 'snap-del-1',
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/revert')) {
        revertPayloads.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }

      if (url.endsWith('/__flowmotion/api/export/start')) {
        exportPayloads.push(JSON.parse(String(init?.body ?? '{}')));
        return new Response(
          JSON.stringify({
            jobId: 'job-mp4-1',
            compositionId: 'SampleVideo',
            codec: 'h264',
            status: 'rendering',
            stage: 'rendering',
            progress: 0.4,
            renderedFrames: 12,
            encodedFrames: 10,
            totalFrames: 30,
            fileName: 'SampleVideo.mp4',
            outputPath: 'out/SampleVideo.mp4',
            startedAt: Date.now(),
          }),
          { status: 202 },
        );
      }

      if (url.endsWith('/__flowmotion/api/export/status/job-mp4-1')) {
        statusCalls++;
        return new Response(
          JSON.stringify({
            jobId: 'job-mp4-1',
            compositionId: 'SampleVideo',
            codec: 'h264',
            status: 'done',
            stage: 'done',
            progress: 1,
            renderedFrames: 30,
            encodedFrames: 30,
            totalFrames: 30,
            fileName: 'SampleVideo.mp4',
            outputPath: 'out/SampleVideo.mp4',
            fileSizeBytes: 123456,
            downloadUrl: '/__flowmotion/api/export/download/job-mp4-1',
            startedAt: Date.now(),
            finishedAt: Date.now(),
          }),
          { status: 200 },
        );
      }

      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<StudioApp rootComponent={() => <DynamicRoot includeSecond />} />);

    // 1. Delete Composition flow + Undo Delete
    const delBtn = await screen.findByRole('button', { name: 'Delete SampleVideo' });
    fireEvent.click(delBtn);

    const delDialog = await screen.findByRole('dialog', { name: 'Delete Composition' });
    fireEvent.click(within(delDialog).getByRole('button', { name: 'Delete Composition' }));

    await waitFor(() => {
      expect(deletePayloads).toHaveLength(1);
    });
    expect(deletePayloads[0]).toEqual({
      compositionId: 'SampleVideo',
      deleteFile: true,
    });
    expect(await screen.findByText('Deleted "SampleVideo"')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Undo Delete' }));
    await waitFor(() => {
      expect(revertPayloads).toEqual([{ snapshotId: 'snap-del-1' }]);
    });
    expect(await screen.findByText('Restored "SampleVideo"')).toBeTruthy();

    // 2. Export MP4 modal flow
    fireEvent.click(screen.getByRole('button', { name: /^SparkleTitle/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Export MP4' }));

    const exportDialog = await screen.findByRole('dialog', { name: 'Export Video' });
    fireEvent.click(within(exportDialog).getByRole('button', { name: 'Export MP4' }));

    await waitFor(() => {
      expect(exportPayloads).toHaveLength(1);
    });
    expect(exportPayloads[0]).toMatchObject({
      compositionId: 'SparkleTitle',
      codec: 'h264',
    });

    const dlLink = await within(exportDialog).findByRole('link', { name: 'Download MP4' });
    expect(dlLink.getAttribute('href')).toBe('/__flowmotion/api/export/download/job-mp4-1');
    expect(statusCalls).toBeGreaterThanOrEqual(1);
  });

  it('caps sidebar at 10 latest videos, persists per-video chats/uploads, and filters in More... popup', async () => {
    const manyIds = Array.from({ length: 12 }, (_, idx) => `VideoItem${idx + 1}`);

    function TwelveRoot() {
      return (
        <>
          {manyIds.map((id, idx) => (
            <Composition
              key={id}
              id={id}
              component={SampleComp}
              width={idx === 10 ? 1080 : 1280}
              height={idx === 10 ? 1920 : 720}
              fps={30}
              durationInFrames={idx === 10 ? 240 : 90}
            />
          ))}
        </>
      );
    }

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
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

      if (url.endsWith('/__flowmotion/api/ai/videos')) {
        const now = 1_700_000_000_000;
        return new Response(
          JSON.stringify({
            videos: manyIds.map((id, idx) => ({
              compositionId: id,
              theme: idx === 10 ? 'stick' : 'blank',
              createdAt: now - idx * 1000,
              updatedAt: now - idx * 1000,
              messageCount: idx === 0 || idx === 10 ? 2 : 0,
              uploadCount: idx === 10 ? 1 : 0,
              lastPrompt: idx === 10 ? 'Vertical stick figure guide' : undefined,
              uploadedFiles:
                idx === 10
                  ? [
                      {
                        id: 'u-11',
                        name: 'brand-brief.pdf',
                        kind: 'pdf',
                        mimeType: 'application/pdf',
                        storedRelPath: '.flowmotion/uploads/brand-brief.pdf',
                        uploadedAt: now,
                      },
                    ]
                  : [],
            })),
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/session/VideoItem1')) {
        return new Response(
          JSON.stringify({
            compositionId: 'VideoItem1',
            createdAt: 100,
            updatedAt: 100,
            entries: [
              { id: 'v1-u', role: 'user', content: 'Session 1 prompt', createdAt: 100 },
            ],
            uploadedFiles: [],
          }),
          { status: 200 },
        );
      }

      if (url.endsWith('/__flowmotion/api/ai/session/VideoItem11')) {
        return new Response(
          JSON.stringify({
            compositionId: 'VideoItem11',
            createdAt: 90,
            updatedAt: 90,
            entries: [
              { id: 'v11-u', role: 'user', content: 'Vertical stick figure guide', createdAt: 90 },
            ],
            uploadedFiles: [
              {
                id: 'u-11',
                name: 'brand-brief.pdf',
                kind: 'pdf',
                mimeType: 'application/pdf',
                storedRelPath: '.flowmotion/uploads/brand-brief.pdf',
                uploadedAt: 90,
              },
            ],
          }),
          { status: 200 },
        );
      }

      return new Response(
        JSON.stringify({ compositionId: 'other', createdAt: 0, updatedAt: 0, entries: [], uploadedFiles: [] }),
        { status: 200 },
      );
    });

    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<StudioApp rootComponent={TwelveRoot} />);

    // Sidebar caps visible compositions to latest 10 and renders More... button
    await waitFor(() => {
      expect(container.querySelectorAll('.fm-comp-item').length).toBe(10);
    });
    expect(screen.queryByRole('button', { name: /^VideoItem11/ })).toBeNull();
    expect(await screen.findByText('Session 1 prompt')).toBeTruthy();

    // Open More... popup
    const moreBtn = screen.getByRole('button', { name: /More\.\.\./i });
    fireEvent.click(moreBtn);

    const libraryDialog = await screen.findByRole('dialog', { name: 'All Videos' });
    expect(within(libraryDialog).getByText('Showing 12 of 12 videos')).toBeTruthy();

    // Filter using Aspect Ratio + Search bar + Uploaded Files checkbox
    fireEvent.change(within(libraryDialog).getByLabelText('Aspect Ratio'), {
      target: { value: '9:16' },
    });
    fireEvent.click(within(libraryDialog).getByLabelText('Has uploaded files'));
    fireEvent.change(within(libraryDialog).getByLabelText('Search videos'), {
      target: { value: 'brand-brief' },
    });

    expect(within(libraryDialog).getByText('Showing 1 of 12 videos')).toBeTruthy();
    expect(within(libraryDialog).getByText('VideoItem11')).toBeTruthy();

    // Opening VideoItem11 closes popup and loads VideoItem11's persisted conversation & uploaded file
    fireEvent.click(within(libraryDialog).getByRole('button', { name: 'Open' }));
    expect(screen.queryByRole('dialog', { name: 'All Videos' })).toBeNull();

    expect(await screen.findByText('Vertical stick figure guide')).toBeTruthy();
    expect(await screen.findByText('brand-brief.pdf')).toBeTruthy();
    expect(screen.queryByText('Session 1 prompt')).toBeNull();
  });

  it('loads and edits active video theme lock, sends strictTheme in /chat, and renders compliance pill', async () => {
    const sentChatBodies: Array<Record<string, unknown>> = [];
    const sentSessionPuts: Array<Record<string, unknown>> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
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
        if (url.includes('/__flowmotion/api/ai/session/SampleVideo') && method === 'GET') {
          return new Response(
            JSON.stringify({
              compositionId: 'SampleVideo',
              theme: 'stick',
              strictTheme: true,
              entries: [],
              uploadedFiles: [],
            }),
            { status: 200 },
          );
        }
        if (url.includes('/__flowmotion/api/ai/session/SampleVideo') && method === 'PUT') {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          sentSessionPuts.push(body);
          return new Response(
            JSON.stringify({
              compositionId: 'SampleVideo',
              theme: body.theme,
              strictTheme: body.strictTheme,
              entries: [],
              uploadedFiles: [],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/__flowmotion/api/ai/chat')) {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          sentChatBodies.push(body);
          return new Response(
            JSON.stringify({
              message: 'Generated strict conversation video.',
              compositionId: 'SampleVideo',
              files: [],
              provider: 'gemini',
              model: 'gemini-2.5-flash',
              theme: 'conversation',
              themeCompliance: {
                theme: 'conversation',
                enforced: true,
                valid: true,
                retried: true,
                usedPrimitives: ['ConversationSceneTemplate'],
                violations: [],
              },
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ videos: [] }), { status: 200 });
      }),
    );

    render(<StudioApp rootComponent={() => <DynamicRoot includeSecond={false} />} />);

    expect(screen.queryByLabelText('Video theme')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));

    const themeSelect = (await screen.findByLabelText('Video theme')) as HTMLSelectElement;
    await waitFor(() => {
      expect(themeSelect.value).toBe('stick');
    });
    const strictCheckbox = screen.getByLabelText('Strict theme enforcement') as HTMLInputElement;
    expect(strictCheckbox.checked).toBe(true);

    // Switch theme to 'conversation' and confirm PUT persists metadata
    fireEvent.change(themeSelect, { target: { value: 'conversation' } });
    await waitFor(() => {
      expect(sentSessionPuts.length).toBeGreaterThanOrEqual(1);
    });
    expect(sentSessionPuts[0]).toEqual({ theme: 'conversation', strictTheme: true });

    const textarea = screen.getByPlaceholderText(/Describe a video to create or edit/i);
    fireEvent.change(textarea, { target: { value: 'Make a cafe chat scene' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    await waitFor(() => {
      expect(sentChatBodies.length).toBe(1);
    });
    expect(sentChatBodies[0]!.theme).toBe('conversation');
    expect(sentChatBodies[0]!.strictTheme).toBe(true);

    expect(
      await screen.findByText(/Theme: Conversation \(Characters\) \(enforced\) ✓/i),
    ).toBeTruthy();
  });

  it('shows generated composition TSX code in the Code tab instead of JSON Input Props and refreshes on click', async () => {
    let fetchCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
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
        if (url.endsWith('/__flowmotion/api/ai/source/SampleVideo')) {
          fetchCount++;
          return new Response(
            JSON.stringify({
              compositionId: 'SampleVideo',
              path: 'src/compositions/SampleVideo.tsx',
              content:
                fetchCount === 1
                  ? `import { AbsoluteFill } from 'flowmotion';\nexport function SampleVideo() {\n  return <AbsoluteFill>V1</AbsoluteFill>;\n}`
                  : `import { AbsoluteFill } from 'flowmotion';\nexport function SampleVideo() {\n  return <AbsoluteFill>V2 Refreshed</AbsoluteFill>;\n}`,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ videos: [] }), { status: 200 });
      }),
    );

    render(<StudioApp rootComponent={() => <DynamicRoot includeSecond={false} />} />);

    const codeButtons = await screen.findAllByRole('button', { name: 'Code' });
    const codeTab =
      codeButtons.find((el) => el.classList.contains('fm-tab')) ?? codeButtons[codeButtons.length - 1]!;
    fireEvent.click(codeTab);

    expect(await screen.findByText('src/compositions/SampleVideo.tsx')).toBeTruthy();
    expect(screen.queryByText('Input Props (JSON)')).toBeNull();
    const codeBlock = screen.getByLabelText('Generated composition code');
    expect(codeBlock.textContent).toContain('return <AbsoluteFill>V1</AbsoluteFill>');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Generated composition code').textContent).toContain(
        'V2 Refreshed',
      );
    });
    expect(fetchCount).toBe(2);
  });

  it('runs storyboard & video generation as background tasks with per-clip sidebar loaders and completion toasts', async () => {
    let resolveSampleStoryboard!: (res: Response) => void;
    let resolveSparkleVideo!: (res: Response) => void;
    const sampleStoryboardDeferred = new Promise<Response>((r) => {
      resolveSampleStoryboard = r;
    });
    const sparkleVideoDeferred = new Promise<Response>((r) => {
      resolveSparkleVideo = r;
    });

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
        if (url.endsWith('/__flowmotion/api/ai/session/SampleVideo')) {
          return new Response(
            JSON.stringify({
              compositionId: 'SampleVideo',
              entries: [
                { id: 'u0', role: 'user', content: 'Plan an intro', createdAt: 1 },
                {
                  id: 'a0',
                  role: 'assistant',
                  content: 'Quick questions:',
                  responseType: 'questions',
                  questions: [{ id: 'q1', question: 'What tone?' }],
                  questionsAnswered: false,
                  createdAt: 2,
                },
              ],
              uploadedFiles: [],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/__flowmotion/api/ai/session/SparkleTitle')) {
          return new Response(
            JSON.stringify({
              compositionId: 'SparkleTitle',
              entries: [
                { id: 's-u0', role: 'user', content: 'Existing spark', createdAt: 1 },
                {
                  id: 's-a0',
                  role: 'assistant',
                  content: 'Created SparkleTitle',
                  files: [{ path: 'src/compositions/SparkleTitle.tsx', action: 'created' }],
                  createdAt: 2,
                },
              ],
              uploadedFiles: [],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith('/__flowmotion/api/ai/chat')) {
          const parsed = JSON.parse(String(init?.body ?? '{}')) as {
            activeCompositionId?: string;
            stage?: string;
          };
          if (parsed.activeCompositionId === 'SampleVideo' && parsed.stage === 'storyboard') {
            return sampleStoryboardDeferred;
          }
          if (parsed.activeCompositionId === 'SparkleTitle' && parsed.stage === 'generate') {
            return sparkleVideoDeferred;
          }
        }
        return new Response(JSON.stringify({ videos: [] }), { status: 200 });
      }),
    );

    render(
      <StudioApp
        rootComponent={() => <DynamicRoot includeSecond={true} />}
        initialCompositionId="SampleVideo"
      />,
    );

    // 1. Wait for SampleVideo's open question card, answer it, and submit -> triggers background storyboard task
    const answerBox = await screen.findByPlaceholderText('Type your answer (optional)...', {}, { timeout: 5000 });
    fireEvent.change(answerBox, { target: { value: 'Bold & energetic' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Storyboard' }));

    // Loader animation appears against SampleVideo in the Clips sidebar
    expect(
      await screen.findByRole('status', { name: 'SampleVideo: Generating storyboard...' }),
    ).toBeTruthy();

    // 2. Switch to SparkleTitle while SampleVideo's storyboard is still generating
    fireEvent.click(screen.getByRole('button', { name: /^SparkleTitle/i }));
    expect(await screen.findByTestId('second-stage')).toBeTruthy();

    // SparkleTitle's composer is unlocked so user can work on another video concurrently
    const sparkleTextarea = (await screen.findByPlaceholderText(
      /Describe a video to create or edit/i,
    )) as HTMLTextAreaElement;
    expect(sparkleTextarea.disabled).toBe(false);

    fireEvent.change(sparkleTextarea, { target: { value: 'Make sparkles brighter' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Video' }));

    // Both clips now show loaders concurrently in Clips sidebar
    expect(
      await screen.findByRole('status', { name: 'SparkleTitle: Generating video...' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('status', { name: 'SampleVideo: Generating storyboard...' }),
    ).toBeTruthy();

    // 3. Complete SampleVideo storyboard in the background while user stays on SparkleTitle
    resolveSampleStoryboard(
      new Response(
        JSON.stringify({
          responseType: 'storyboard',
          message: 'Storyboard drafted.',
          compositionId: 'SampleVideo',
          storyboard: {
            id: 'sb-bg-1',
            title: 'Bold Launch Intro',
            summary: 'Energetic intro.',
            tone: 'Bold',
            totalDurationSeconds: 6,
            scenes: [
              {
                id: 'sc-1',
                sceneNumber: 1,
                title: 'Hook',
                durationSeconds: 3,
                visuals: 'Logo burst',
                onScreenText: 'Launch Now',
                narration: 'Introducing Flowmotion.',
              },
            ],
          },
        }),
        { status: 200 },
      ),
    );

    const notifRegion = await screen.findByRole('region', { name: 'Notifications' });
    expect(await within(notifRegion).findByText('Storyboard Ready')).toBeTruthy();
    expect(within(notifRegion).getByText('Storyboard generated for SampleVideo.')).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'SampleVideo: Generating storyboard...' })).toBeNull();
    // User stays on SparkleTitle until they choose to switch
    expect(screen.getByTestId('second-stage')).toBeTruthy();

    // 4. Complete SparkleTitle video generation -> Video Ready toast appears
    resolveSparkleVideo(
      new Response(
        JSON.stringify({
          responseType: 'video',
          message: 'Updated SparkleTitle!',
          compositionId: 'SparkleTitle',
          files: [{ path: 'src/compositions/SparkleTitle.tsx', action: 'updated', content: '// ok' }],
        }),
        { status: 200 },
      ),
    );

    expect(await within(notifRegion).findByText('Video Ready')).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'SparkleTitle: Generating video...' })).toBeNull();

    // 5. Clicking "Open" on the Storyboard Ready toast switches back to SampleVideo showing its completed storyboard
    fireEvent.click(within(notifRegion).getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('Bold Launch Intro')).toBeTruthy();
  });
});
