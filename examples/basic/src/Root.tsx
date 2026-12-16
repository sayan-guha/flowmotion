import { Composition, Folder } from 'flowmotion';
import { HelloFlowmotion, calculateHelloMetadata } from './compositions/HelloFlowmotion.js';
import { SpinningBadge } from './compositions/SpinningBadge.js';
import { ProductLaunchIntro } from './compositions/ProductLaunchIntro.js';
import { StickFigure } from './compositions/StickFigure.js';
import { WallJump } from './compositions/WallJump.js';
import { StickExplainerDemo } from './compositions/StickExplainerDemo.js';
import { ChatDialogueDemo } from './compositions/ChatDialogueDemo.js';
import { TextImageReelDemo } from './compositions/TextImageReelDemo.js';
import { DataChartsDemo } from './compositions/DataChartsDemo.js';
import { RetailVisits } from './compositions/RetailVisits.js';
import { ConversationDemo2 } from './compositions/ConversationDemo2.js';
import { TheBestPossible } from './compositions/TheBestPossible.js';
import { TestDemo1 } from './compositions/TestDemo1.js';
import { NewVideo } from './compositions/NewVideo.js';

export function Root() {
  return (
    <>
      <Composition id="NewVideo" component={NewVideo} width={1280} height={720} fps={30} durationInFrames={2622} defaultProps={{ accentColor: '#087F80' }} />
      <Composition id="TestDemo1" component={TestDemo1} width={1280} height={720} fps={30} durationInFrames={1037} />
      <Composition
        id="TheBestPossible"
        component={TheBestPossible}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={1053}
        defaultProps={{
          musicVolume: 0.23,
          glassesOffsetX: 0,
          glassesOffsetY: 0,
          glassesScale: 1,
          mouthOffsetX: 0,
          mouthOffsetY: 0,
          mouthScale: 1,
        }}
      />
      <Composition id="ConversationDemo2" component={ConversationDemo2} width={1280} height={720} fps={30} durationInFrames={2880} defaultProps={{ companyName: 'Workplace Learning' }} />
      <Composition id="RetailVisits" component={RetailVisits} width={1280} height={720} fps={30} durationInFrames={1500} defaultProps={{ salesName: 'Rahul' }} />
      <Folder name="Examples">
        <Composition id="HelloFlowmotion" component={HelloFlowmotion} width={1280} height={720} fps={30} durationInFrames={120} defaultProps={{ title: 'Flowmotion', subtitle: 'Code-first React video engine', accentColor: '#6366f1', secondaryColor: '#06b6d4', durationSeconds: 4 }} calculateMetadata={calculateHelloMetadata} />
        <Composition id="SpinningBadge" component={SpinningBadge} width={320} height={320} fps={15} durationInFrames={30} defaultProps={{ label: 'FM', primaryColor: '#6366f1', secondaryColor: '#06b6d4' }} />
        <Composition id="ProductLaunchIntro" component={ProductLaunchIntro} width={1280} height={720} fps={30} durationInFrames={120} defaultProps={{ productName: 'NOVA', tagline: 'Less friction. Infinite possibility.' }} />
        <Composition id="StickFigure" component={StickFigure} width={1280} height={720} fps={30} durationInFrames={120} />
        <Composition id="WallJump" component={WallJump} width={1280} height={720} fps={30} durationInFrames={150} defaultProps={{ skyColor: '#C9EAF1', wallColor: '#DF7254', figureColor: '#203344' }} />
      </Folder>
      <Folder name="Themes">
        <Composition id="StickExplainerDemo" component={StickExplainerDemo} width={1280} height={720} fps={30} durationInFrames={180} />
        <Composition id="ChatDialogueDemo" component={ChatDialogueDemo} width={1280} height={720} fps={30} durationInFrames={150} />
        <Composition id="TextImageReelDemo" component={TextImageReelDemo} width={1280} height={720} fps={30} durationInFrames={130} />
        <Composition id="DataChartsDemo" component={DataChartsDemo} width={1280} height={720} fps={30} durationInFrames={90} />
      </Folder>
    </>
  );
}
