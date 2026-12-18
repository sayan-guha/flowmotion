// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Composition, useCurrentFrame } from '../../src/core/index.js';
import { StudioApp } from '../../src/studio/index.js';

function ClipOne() {
  const f = useCurrentFrame();
  return <div data-testid="clip-one">ClipOne:{f}</div>;
}

function ClipTwo() {
  const f = useCurrentFrame();
  return <div data-testid="clip-two">ClipTwo:{f}</div>;
}

function TwoClipRoot() {
  return (
    <>
      <Composition
        id="IntroScene"
        component={ClipOne}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={90}
      />
      <Composition
        id="OutroScene"
        component={ClipTwo}
        width={1080}
        height={1080}
        fps={30}
        durationInFrames={60}
      />
    </>
  );
}

describe('StudioApp Frame-Level Editing & Composition Stitching UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('supports frame transport (-10f/+10f & jump input), Timeline editing (Split, Cut Range, Freeze), stitching + Save', async () => {
    const savePayloads: Array<{ targetCompositionId?: string; config?: { clips?: unknown[] } }> = [];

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
        if (url.endsWith('/__flowmotion/api/ai/save-timeline')) {
          const parsed = JSON.parse(String(init?.body ?? '{}')) as {
            targetCompositionId?: string;
            config?: {
              masterWidth: number;
              masterHeight: number;
              masterFps: number;
              clips: unknown[];
            };
          };
          savePayloads.push(parsed);
          return new Response(
            JSON.stringify({
              compositionId: parsed.targetCompositionId || 'StitchedVideo',
              updatedFiles: [`src/compositions/${parsed.targetCompositionId}.tsx`, 'src/Root.tsx'],
              durationInFrames: 110,
              width: 1280,
              height: 720,
              fps: 30,
              snapshotId: 'snap-tl-1',
              config: parsed.config,
            }),
            { status: 200 },
          );
        }
        return new Response('{}', { status: 404 });
      }),
    );

    render(<StudioApp rootComponent={TwoClipRoot} initialCompositionId="IntroScene" />);

    // 1. Frame-accurate Player transport: +10f and Jump-to-frame
    const stepForward10 = await screen.findByRole('button', { name: '+10f' }, { timeout: 5000 });
    fireEvent.click(stepForward10);
    expect(screen.getByText(/10 \/ 89/)).toBeTruthy();

    const jumpInput = screen.getByLabelText('Jump to frame');
    fireEvent.change(jumpInput, { target: { value: '30' } });
    fireEvent.keyDown(jumpInput, { key: 'Enter' });
    expect(screen.getByText(/30 \/ 89/)).toBeTruthy();

    // 2. Switch bottom dock to Timeline tab
    fireEvent.click(screen.getByRole('tab', { name: /Timeline/i }));
    const timelineSection = await screen.findByLabelText('Unified Timeline Editor');
    const tl = within(timelineSection);

    // 3. Split clip at frame 30 -> creates 2 clips (0..30 and 30..90)
    fireEvent.click(tl.getByRole('button', { name: 'Split' }));
    expect(screen.getByRole('tab', { name: /Timeline \(2\)/i })).toBeTruthy();

    // 4. Mark In at 40, Mark Out at 60, then Cut Range (ripple-delete 20 frames -> 70f total)
    const jump = screen.getByLabelText('Jump to frame');
    fireEvent.change(jump, { target: { value: '40' } });
    fireEvent.keyDown(jump, { key: 'Enter' });
    fireEvent.click(tl.getByRole('button', { name: /^In$/i }));

    fireEvent.change(jump, { target: { value: '60' } });
    fireEvent.keyDown(jump, { key: 'Enter' });
    fireEvent.click(tl.getByRole('button', { name: /^Out$/i }));

    fireEvent.click(tl.getByRole('button', { name: 'Cut Range' }));
    await waitFor(() => {
      expect(screen.getByText(/0 \/ 69/) || screen.getByText(/\/ 69 \(/)).toBeTruthy();
    });

    // 5. Insert Freeze Frame (default 30f hold) at frame 10 -> 100f total
    fireEvent.change(jump, { target: { value: '10' } });
    fireEvent.keyDown(jump, { key: 'Enter' });
    fireEvent.click(tl.getByRole('button', { name: 'Freeze' }));
    await waitFor(() => {
      expect(screen.getByText(/\/ 99 \(/)).toBeTruthy();
    });

    // 6. Stitch OutroScene (+ Add Clip) -> total frames increases and transitions/speed are editable
    fireEvent.click(tl.getByRole('button', { name: '+ Add Clip' }));
    fireEvent.click(await tl.findByRole('menuitem', { name: /OutroScene/i }));

    // 7. Save Stitched Composition via modal
    fireEvent.click(tl.getByRole('button', { name: 'Save as New' }));
    const saveDialog = await screen.findByRole('dialog', { name: 'Save Timeline Composition' });
    fireEvent.change(within(saveDialog).getByLabelText('Composition Name'), {
      target: { value: 'MasterReel' },
    });
    fireEvent.click(within(saveDialog).getByRole('button', { name: 'Save Timeline' }));

    await waitFor(() => {
      expect(savePayloads).toHaveLength(1);
    });
    expect(savePayloads[0]!.targetCompositionId).toBe('MasterReel');
    expect((savePayloads[0]!.config?.clips?.length ?? 0) >= 4).toBe(true);
    expect(await screen.findByText(/Saved "MasterReel"/i)).toBeTruthy();
  });
});
