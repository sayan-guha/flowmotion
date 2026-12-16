import { StickStoryTemplate } from 'flowmotion/themes/stick';

export function StickFigure() {
  return (
    <StickStoryTemplate
      title="Stick Figure"
      subtitle="Edit scenes in code or prompt AI Chat"
      scenes={[
        {
          caption: 'Meet Your Stick Presenter',
          subcaption: 'Driven deterministically by useCurrentFrame()',
          pose: 'wave',
          expression: 'happy',
          prop: 'lightbulb',
          durationInFrames: 60,
        },
        {
          caption: 'Tell Any Story Frame by Frame',
          subcaption: 'Switch poses, props, and captions anytime',
          pose: 'celebrate',
          expression: 'excited',
          prop: 'checkmark',
          durationInFrames: 60,
        },
      ]}
    />
  );
}
