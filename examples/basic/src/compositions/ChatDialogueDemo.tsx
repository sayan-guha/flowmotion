import { ConversationSceneTemplate } from 'flowmotion/themes/conversation';

export function ChatDialogueDemo() {
  return (
    <ConversationSceneTemplate
      title="Product Launch Sync"
      subtitle="flowmotion/themes/conversation"
      setting="office"
      lineDurationFrames={48}
      characters={[
        {
          id: 'sayan',
          name: 'Sayan',
          hairStyle: 'short',
          shirtColor: '#31566b',
          accentColor: '#38bdf8',
        },
        {
          id: 'maya',
          name: 'Maya',
          hairStyle: 'wavy',
          shirtColor: '#97455b',
          accentColor: '#f472b6',
        },
        {
          id: 'alex',
          name: 'Alex',
          hairStyle: 'curly',
          shirtColor: '#2d6a5c',
          accentColor: '#34d399',
        },
      ]}
      dialogue={[
        {
          speakerId: 'sayan',
          text: 'How is our launch video coming along?',
          expression: 'curious',
        },
        {
          speakerId: 'maya',
          text: 'All scenes and speech bubbles animate deterministically.',
          expression: 'happy',
        },
        {
          speakerId: 'alex',
          text: 'And we can export straight to MP4 from Studio!',
          expression: 'happy',
        },
      ]}
    />
  );
}
