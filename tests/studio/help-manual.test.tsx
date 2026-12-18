// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Composition } from '../../src/core/index.js';
import { StudioApp } from '../../src/studio/index.js';

function DummyScene() {
  return <div data-testid="dummy-stage">Hello</div>;
}

function DummyRoot() {
  return (
    <Composition
      id="DummyScene"
      component={DummyScene}
      width={640}
      height={360}
      fps={30}
      durationInFrames={30}
    />
  );
}

describe('Studio Header Help Icon & HelpManualModal', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('opens the persistent Help Manual dialog from the header ? icon and closes only via button or Escape', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ videos: [] }), { status: 200 })),
    );

    render(<StudioApp rootComponent={DummyRoot} />);

    const helpBtn = await screen.findByRole('button', { name: 'Help Manual' }, { timeout: 5000 });
    fireEvent.click(helpBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Flowmotion Help Manual' });
    const iframe = dialog.querySelector('iframe');
    expect(iframe).toBeTruthy();
    expect(iframe!.getAttribute('src')).toBe('/__flowmotion/docs/Flowmotion_Help_Manual.html');

    // Persistent backdrop: clicking outside does NOT close
    const backdrop = dialog.parentElement!;
    expect(backdrop.classList.contains('fm-modal-backdrop')).toBe(true);
    fireEvent.click(backdrop);
    expect(screen.queryByRole('dialog', { name: 'Flowmotion Help Manual' })).toBeTruthy();

    // Explicit close button closes cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Close help manual' }));
    expect(screen.queryByRole('dialog', { name: 'Flowmotion Help Manual' })).toBeNull();

    // Re-open and verify Escape key closes cleanly
    fireEvent.click(helpBtn);
    await screen.findByRole('dialog', { name: 'Flowmotion Help Manual' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Flowmotion Help Manual' })).toBeNull();
  });
});
