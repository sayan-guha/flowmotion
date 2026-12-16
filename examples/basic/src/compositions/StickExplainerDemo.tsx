import { StickStoryTemplate } from 'flowmotion/themes/stick';

export function StickExplainerDemo() {
  return (
    <StickStoryTemplate
      title="Flowmotion Themes"
      subtitle="Declarative Stick Animation"
      scenes={[
        {
          caption: 'Meet Code-First Animation',
          subcaption: 'Every frame computed deterministically in React',
          pose: 'wave',
          expression: 'happy',
          prop: 'lightbulb',
          characterName: 'Host',
          durationInFrames: 60,
        },
        {
          caption: 'Explain Complex Ideas Fast',
          subcaption: 'Switch poses, props, and expressions in seconds',
          pose: 'point',
          expression: 'talking',
          prop: 'whiteboard',
          characterName: 'Host',
          durationInFrames: 60,
        },
        {
          caption: 'Export Ready-to-Share Video',
          subcaption: 'Render MP4 and GIF straight from Studio',
          pose: 'celebrate',
          expression: 'excited',
          prop: 'checkmark',
          characterName: 'Host',
          durationInFrames: 60,
        },
      ]}
    />
  );
}
