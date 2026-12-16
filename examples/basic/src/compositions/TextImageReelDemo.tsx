import { staticFile } from 'flowmotion';
import { TextImageSlideshowTemplate } from 'flowmotion/themes/text-image';

export function TextImageReelDemo() {
  return (
    <TextImageSlideshowTemplate
      transition="slide-up"
      slides={[
        {
          badge: 'Text & Image Theme',
          headline: 'Kinetic Typography + Ken Burns',
          subheadline: 'Composable slides powered by useCurrentFrame()',
          imageSrc: staticFile('logo.svg'),
          layout: 'split',
          textEffect: 'word-pop',
          durationInFrames: 65,
        },
        {
          badge: 'Multi-Aspect',
          headline: 'Responsive Video Layouts',
          subheadline: 'Scales cleanly from widescreen to vertical reels',
          layout: 'card',
          textEffect: 'highlight',
          durationInFrames: 65,
        },
      ]}
    />
  );
}
