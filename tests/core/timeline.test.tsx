// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  Audio,
  Clip,
  FlowmotionProvider,
  Freeze,
  Sequence,
  StitchedTimeline,
  appendCompositionClip,
  computeClipOutputDuration,
  computeTimelineSchedule,
  cutRangeFromTimeline,
  insertFreezeFrameAtPlayhead,
  setClipSpeed,
  setClipTransition,
  splitClipAtMasterFrame,
  trimClip,
  useCurrentFrame,
  useVideoConfig,
} from '../../src/core/index.js';
import type { AudioTrackFrameSample, TimelineClip } from '../../src/core/index.js';
import { consolidateAudioSamples } from '../../src/renderer/audio-mixer.js';

function makeClip(partial: Partial<TimelineClip> = {}): TimelineClip {
  return {
    id: partial.id ?? 'c1',
    kind: partial.kind ?? 'composition',
    compositionId: partial.compositionId ?? 'CompA',
    sourceWidth: 1280,
    sourceHeight: 720,
    sourceFps: 30,
    sourceDurationInFrames: 120,
    trimStart: 0,
    trimEnd: 120,
    speed: 1,
    fitMode: 'contain',
    muted: false,
    volume: 1,
    transitionIn: { type: 'cut', durationInFrames: 0 },
    ...partial,
  };
}

describe('Core Timeline Engine, Frame Remapping & Audio Sync', () => {
  afterEach(() => {
    cleanup();
  });

  it('computes schedule with trim, speed, cross-FPS normalization, freeze, and transitions', () => {
    const clipA = makeClip({
      id: 'a',
      compositionId: 'ClipA',
      sourceFps: 30,
      sourceDurationInFrames: 100,
      trimStart: 10,
      trimEnd: 70, // 60 source frames
      speed: 2, // -> 30 master frames at 30fps
    });
    const clipB = makeClip({
      id: 'b',
      compositionId: 'Badge',
      sourceWidth: 320,
      sourceHeight: 320,
      sourceFps: 15,
      sourceDurationInFrames: 30,
      trimStart: 0,
      trimEnd: 30, // 30 frames at 15fps -> 60 master frames at 30fps
      speed: 1,
      transitionIn: { type: 'dissolve', durationInFrames: 10 },
    });

    expect(computeClipOutputDuration(clipA, 30)).toBe(30);
    expect(computeClipOutputDuration(clipB, 30)).toBe(60);

    const schedule = computeTimelineSchedule([clipA, clipB], 30);
    expect(schedule.items).toHaveLength(2);
    expect(schedule.items[0]!.masterStartFrame).toBe(0);
    expect(schedule.items[0]!.masterEndFrame).toBe(30);
    expect(schedule.items[0]!.overlapOutFrames).toBe(10);
    expect(schedule.items[1]!.masterStartFrame).toBe(20);
    expect(schedule.items[1]!.masterEndFrame).toBe(80);
    expect(schedule.totalDurationInFrames).toBe(80);
  });

  it('supports trim, split, multi-clip ripple cut range, and freeze insertion', () => {
    const base = [makeClip({ id: 'c1', sourceDurationInFrames: 120, trimStart: 0, trimEnd: 120 })];

    const trimmed = trimClip(base, 'c1', { trimStart: 10, trimEnd: 100 });
    expect(trimmed[0]!.trimStart).toBe(10);
    expect(trimmed[0]!.trimEnd).toBe(100);

    // Split at master frame 30 -> source frame 40
    const split = splitClipAtMasterFrame(trimmed, 30, 30);
    expect(split.clips).toHaveLength(2);
    expect(split.clips[0]!.trimStart).toBe(10);
    expect(split.clips[0]!.trimEnd).toBe(40);
    expect(split.clips[1]!.trimStart).toBe(40);
    expect(split.clips[1]!.trimEnd).toBe(100);

    // Ripple cut master frames [20, 45) spanning the split boundary
    const afterCut = cutRangeFromTimeline(split.clips, 20, 45, 30);
    expect(afterCut).toHaveLength(2);
    expect(afterCut[0]!.trimStart).toBe(10);
    expect(afterCut[0]!.trimEnd).toBe(30); // left clipped at 20 master = source 30
    expect(afterCut[1]!.trimStart).toBe(55); // right clipped at 45 master = source 55
    expect(afterCut[1]!.trimEnd).toBe(100);

    // Insert 20-frame freeze inside first clip at master frame 10 -> source frame 20
    const frozen = insertFreezeFrameAtPlayhead(afterCut, 10, 20, 30);
    expect(frozen.clips).toHaveLength(4);
    expect(frozen.clips[0]!.trimStart).toBe(10);
    expect(frozen.clips[0]!.trimEnd).toBe(20);
    expect(frozen.clips[1]!.kind).toBe('freeze');
    expect(frozen.clips[1]!.trimStart).toBe(20);
    expect(frozen.clips[1]!.freezeDurationInFrames).toBe(20);
    expect(frozen.clips[2]!.trimStart).toBe(20);
    expect(frozen.clips[2]!.trimEnd).toBe(30);

    const spedUp = setClipSpeed(frozen.clips, frozen.clips[0]!.id, 1.5);
    expect(spedUp[0]!.speed).toBe(1.5);
    const withFade = setClipTransition(spedUp, spedUp[3]!.id, { type: 'fade', durationInFrames: 8 });
    expect(withFade[3]!.transitionIn).toEqual({ type: 'fade', durationInFrames: 8 });

    const appended = appendCompositionClip(withFade, {
      compositionId: 'ClipB',
      width: 1080,
      height: 1920,
      fps: 60,
      durationInFrames: 60,
    });
    expect(appended.clips).toHaveLength(5);
    expect(appended.clips[4]!.compositionId).toBe('ClipB');
  });

  it('remaps useCurrentFrame(), nested <Sequence>, and useVideoConfig() inside <Clip> and <Freeze>', () => {
    function InnerScene() {
      const frame = useCurrentFrame();
      const cfg = useVideoConfig();
      return (
        <div>
          <span data-testid="outer-frame">{frame}</span>
          <span data-testid="cfg-info">
            {cfg.width}x{cfg.height}@{cfg.fps}
          </span>
          <Sequence from={10} durationInFrames={40}>
            <NestedBadge />
          </Sequence>
        </div>
      );
    }

    function NestedBadge() {
      const f = useCurrentFrame();
      return <span data-testid="seq-frame">{f}</span>;
    }

    render(
      <FlowmotionProvider
        videoConfig={{ id: 'Master', width: 1280, height: 720, fps: 30, durationInFrames: 120, defaultProps: {} }}
        timelineState={{ frame: 5, playing: false, playbackRate: 1, isRendering: false, muted: false, volume: 1 }}
      >
        <Clip
          component={InnerScene}
          compositionId="Badge"
          sourceWidth={320}
          sourceHeight={320}
          sourceFps={15}
          sourceDurationInFrames={60}
          trimStart={12}
          trimEnd={40}
          speed={2}
        />
      </FlowmotionProvider>,
    );

    // localMasterFrame=5, speed=2, ratio=15/30=0.5 -> remapped = 12 + floor(5 * 2 * 0.5) = 17
    expect(screen.getByTestId('outer-frame').textContent).toBe('17');
    expect(screen.getByTestId('cfg-info').textContent).toBe('320x320@15');
    // Inside <Sequence from={10}>: 17 - 10 = 7
    expect(screen.getByTestId('seq-frame').textContent).toBe('7');

    cleanup();

    // Freeze locks frame and mutes child Audio samples
    const samples: AudioTrackFrameSample[] = [];
    render(
      <FlowmotionProvider
        videoConfig={{ id: 'Master', width: 1280, height: 720, fps: 30, durationInFrames: 60, defaultProps: {} }}
        timelineState={{ frame: 25, playing: false, playbackRate: 1, isRendering: true, muted: false, volume: 1 }}
        onCollectAudioSample={(s) => samples.push(s)}
      >
        <Freeze frame={42}>
          <InnerScene />
          <Audio src="/voice.mp3" />
        </Freeze>
      </FlowmotionProvider>,
    );

    expect(screen.getByTestId('outer-frame').textContent).toBe('42');
    expect(screen.getByTestId('seq-frame').textContent).toBe('32');
    expect(samples).toHaveLength(1);
    expect(samples[0]!.muted).toBe(true);
    expect(samples[0]!.volume).toBe(0);
  });

  it('collects trimmed & speed-adjusted Audio offsets cleanly in StitchedTimeline and consolidateAudioSamples', () => {
    function AudioClip() {
      return <Audio src="/music.wav" startFrom={10} />;
    }

    const config = {
      version: 1 as const,
      masterWidth: 1280,
      masterHeight: 720,
      masterFps: 30,
      clips: [
        makeClip({
          id: 'c1',
          compositionId: 'AudioClip',
          sourceFps: 15,
          sourceDurationInFrames: 60,
          trimStart: 15, // 1.0s into source at 15fps
          trimEnd: 25, // 10 source frames = 20 master frames at 30fps, speed 1
          speed: 1,
        }),
      ],
    };

    const collected: AudioTrackFrameSample[] = [];
    for (let f = 0; f < 4; f++) {
      render(
        <FlowmotionProvider
          videoConfig={{ id: 'Master', width: 1280, height: 720, fps: 30, durationInFrames: 20, defaultProps: {} }}
          timelineState={{ frame: f, playing: false, playbackRate: 1, isRendering: true, muted: false, volume: 1 }}
          onCollectAudioSample={(s) => collected.push(s)}
        >
          <StitchedTimeline config={config} components={{ AudioClip }} />
        </FlowmotionProvider>,
      );
      cleanup();
    }

    // All frames belong to same React mount track? Wait: separate renders get separate useId()s unless mounted together;
    // normalize trackId here to simulate multi-frame capture across headless renderer tabs.
    const unified = collected.map((s) => ({ ...s, trackId: 'audio-track-1' }));
    const descriptors = consolidateAudioSamples(unified, 30);
    expect(descriptors).toHaveLength(1);
    expect(descriptors[0]!.timelineStartFrame).toBe(0);
    expect(descriptors[0]!.timelineEndFrame).toBe(4);
    // (startFrom=10 + localFrame=15) scaled from 15fps to 30fps -> 50 master frames (= 1.667s)
    expect(descriptors[0]!.startFrom).toBe(50);
  });
});
