// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { FlowmotionProvider } from '../../src/core/index.js';
import {
  DARK_THEME,
  LIGHT_THEME,
  THEME_CATALOG,
  ThemeProvider,
  Transition,
  defineTheme,
  useResponsiveLayout,
  useTheme,
} from '../../src/themes/index.js';
import { StickFigure, StickStoryTemplate } from '../../src/themes/stick/index.js';
import {
  ConversationCharacter,
  ConversationSceneTemplate,
} from '../../src/themes/conversation/index.js';
import {
  KenBurnsImage,
  KineticText,
  TextImageSlideshowTemplate,
} from '../../src/themes/text-image/index.js';
import {
  AnimatedBarChart,
  AnimatedDonutChart,
  AnimatedLineChart,
  DataDashboardTemplate,
  StatCounter,
} from '../../src/themes/charts/index.js';

function renderAtFrame(
  ui: ReactNode,
  frame = 24,
  dims: { width: number; height: number } = { width: 1280, height: 720 },
) {
  return render(
    <FlowmotionProvider
      videoConfig={{
        id: 'ThemeTest',
        width: dims.width,
        height: dims.height,
        fps: 30,
        durationInFrames: 120,
        defaultProps: {},
      }}
      timelineState={{
        frame,
        playing: false,
        playbackRate: 1,
        isRendering: false,
        muted: false,
        volume: 1,
      }}
    >
      {ui}
    </FlowmotionProvider>,
  );
}

describe('Phase 2 Flowmotion Theme System', () => {
  afterEach(() => {
    cleanup();
  });

  it('provides defineTheme, ThemeProvider/useTheme, responsive layout orientation, and Transition', () => {
    const custom = defineTheme({ name: 'brand', colors: { primary: '#ff0066' } }, LIGHT_THEME);
    expect(custom.colors.primary).toBe('#ff0066');
    expect(custom.colors.background).toBe(LIGHT_THEME.colors.background);
    expect(THEME_CATALOG.map((t) => t.id)).toEqual([
      'blank',
      'stick',
      'conversation',
      'text-image',
      'charts',
    ]);

    function Probe() {
      const theme = useTheme();
      const layout = useResponsiveLayout();
      return (
        <Transition type="slide-up" durationInFrames={12}>
          <div data-testid="probe">
            {theme.name}:{theme.colors.primary}:{layout.orientation}
          </div>
        </Transition>
      );
    }

    renderAtFrame(
      <ThemeProvider theme={custom}>
        <Probe />
      </ThemeProvider>,
      15,
      { width: 1080, height: 1920 },
    );

    expect(screen.getByTestId('probe').textContent).toBe('brand:#ff0066:portrait');

    cleanup();
    renderAtFrame(
      <ThemeProvider theme={DARK_THEME}>
        <Probe />
      </ThemeProvider>,
      15,
      { width: 1080, height: 1080 },
    );
    expect(screen.getByTestId('probe').textContent).toBe('dark:#6366f1:square');
  });

  it('renders Stick Animation theme deterministically with WYSIWYG character annotations', () => {
    const { container } = renderAtFrame(
      <>
        <StickFigure pose="wave" expression="happy" name="Hero" />
        <StickStoryTemplate
          title="Explainer"
          scenes={[{ caption: 'Scene One', pose: 'celebrate', prop: 'lightbulb' }]}
        />
      </>,
      25,
    );

    expect(container.querySelector('[data-fm-type="character"][data-fm-element="Hero"]')).toBeTruthy();
    expect(screen.getByText('Scene One')).toBeTruthy();
    expect(container.querySelector('[data-fm-type="object"]')).toBeTruthy();
  });

  it('renders Conversation theme with 2+ illustrated human figures and turn-by-turn speech bubbles', () => {
    const characters = [
      { id: 'sayan', name: 'Sayan' },
      { id: 'maya', name: 'Maya', hairStyle: 'wavy' as const },
      { id: 'alex', name: 'Alex', hairStyle: 'curly' as const },
    ];
    const dialogue = [
      { speakerId: 'sayan', text: 'Welcome to the studio!' },
      { speakerId: 'maya', text: 'Glad to be here talking live!' },
    ];

    // Default lineDurationFrames=54, first line starts at frame 8 -> frame 18 has Sayan speaking
    const frame18 = renderAtFrame(
      <>
        <ConversationCharacter id="standalone" name="ExtraHost" speaking />
        <ConversationSceneTemplate
          title="Office Sync"
          setting="office"
          characters={characters}
          dialogue={dialogue}
        />
      </>,
      18,
    );
    expect(frame18.container.querySelectorAll('[data-fm-type="character"]').length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText('Welcome to the studio!')).toBeTruthy();
    expect(screen.queryByText('Glad to be here talking live!')).toBeNull();
    expect(frame18.container.querySelector('[data-fm-type="speech-bubble"]')).toBeTruthy();

    cleanup();
    // At frame 72, second line (Maya) is active and Sayan's line is cleared
    renderAtFrame(
      <ConversationSceneTemplate
        title="Office Sync"
        setting="cafe"
        characters={characters}
        dialogue={dialogue}
      />,
      72,
    );
    expect(screen.queryByText('Welcome to the studio!')).toBeNull();
    expect(screen.getByText('Glad to be here talking live!')).toBeTruthy();
  });

  it('renders Text & Image kinetic components and slideshow template', () => {
    const { container } = renderAtFrame(
      <>
        <KineticText text="Hello World" effect="typewriter" startFrame={0} />
        <KenBurnsImage src="/logo.svg" alt="Brand Mark" />
        <TextImageSlideshowTemplate
          slides={[{ headline: 'Slide One', subheadline: 'Clean visuals', layout: 'card' }]}
        />
      </>,
      30,
    );

    expect(container.querySelector('[data-fm-type="image"]')).toBeTruthy();
    expect(container.querySelector('[data-fm-element="Slide One"]')?.textContent).toBe('SlideOne');
    expect(screen.getByText('Slide')).toBeTruthy();
    expect(screen.getByText('One')).toBeTruthy();
    expect(screen.getByText('Clean visuals')).toBeTruthy();
    expect(screen.getByText(/Hello World/)).toBeTruthy();
  });

  it('renders Data & Charts KPI counters, bar, line, and donut charts deterministically', () => {
    const { container } = renderAtFrame(
      <>
        <StatCounter label="Revenue" value={1000} prefix="$" startFrame={0} durationInFrames={20} />
        <AnimatedBarChart data={[{ label: 'A', value: 50 }, { label: 'B', value: 90 }]} />
        <AnimatedLineChart data={[{ label: 'Jan', value: 10 }, { label: 'Feb', value: 30 }]} />
        <AnimatedDonutChart data={[{ label: 'Web', value: 60 }, { label: 'Mobile', value: 40 }]} />
        <DataDashboardTemplate title="Metrics" stats={[{ label: 'Users', value: 500 }]} />
      </>,
      30,
    );

    expect(screen.getByText('$1,000')).toBeTruthy();
    expect(screen.getByText('Metrics')).toBeTruthy();
    expect(container.querySelectorAll('[data-fm-type="object"]').length).toBeGreaterThanOrEqual(3);
  });
});
