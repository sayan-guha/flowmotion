import { AbsoluteFill, Audio, Sequence, staticFile, interpolate, spring, useCurrentFrame, useVideoConfig } from 'flowmotion';

export interface ConversationDemo2Props extends Record<string, unknown> {
  companyName?: string;
}

type Speaker = 'Arjun' | 'Neha' | 'Narrator';
type Mood = 'smile' | 'concern' | 'serious' | 'apology' | 'neutral';
type Gesture = 'open' | 'stop' | 'chest' | 'explain' | 'rest';
interface Cue {
  start: number;
  end: number;
  speaker: Speaker;
  audio: string;
  text: string;
  section: number;
  mood: Mood;
  listener: Mood;
  gesture: Gesture;
}

// All times are absolute frames at 30 fps. Audio is isolated inside each slot.
const cues: Cue[] = [
  { start: 12, end: 192, speaker: 'Narrator', audio: 'Narrator-f8', text: '', section: -1, mood: 'neutral', listener: 'neutral', gesture: 'rest' },
  { start: 210, end: 432, speaker: 'Arjun', audio: 'Arjun-f105', text: 'Neha, you look gorgeous today. How about dinner, just the two of us?', section: 0, mood: 'smile', listener: 'concern', gesture: 'open' },
  { start: 450, end: 642, speaker: 'Neha', audio: 'Neha-f228', text: 'No, thank you. I would prefer to keep our conversations professional.', section: 0, mood: 'serious', listener: 'neutral', gesture: 'stop' },
  { start: 660, end: 882, speaker: 'Arjun', audio: 'Arjun-f345', text: 'Come on, just one date! I can put in a good word for your promotion.', section: 0, mood: 'smile', listener: 'concern', gesture: 'explain' },
  { start: 900, end: 1152, speaker: 'Neha', audio: 'Neha-f465', text: 'That makes me uncomfortable. Please stop. My promotion should be based on my work.', section: 1, mood: 'serious', listener: 'concern', gesture: 'stop' },
  { start: 1170, end: 1392, speaker: 'Arjun', audio: 'Arjun-f603', text: 'I am sorry, Neha. That was inappropriate. I will respect your boundaries.', section: 1, mood: 'apology', listener: 'neutral', gesture: 'chest' },
  { start: 1410, end: 1572, speaker: 'Narrator', audio: 'Narrator-f730', text: '', section: -2, mood: 'neutral', listener: 'neutral', gesture: 'rest' },
  { start: 1590, end: 1812, speaker: 'Arjun', audio: 'Arjun-f825', text: 'Neha, your analysis in the client presentation was excellent. Well done!', section: 2, mood: 'smile', listener: 'smile', gesture: 'open' },
  { start: 1830, end: 2022, speaker: 'Neha', audio: 'Neha-f951', text: 'Thank you, Arjun. I appreciate the feedback on my work.', section: 2, mood: 'smile', listener: 'smile', gesture: 'chest' },
  { start: 2040, end: 2292, speaker: 'Arjun', audio: 'Arjun-f1053', text: 'The team is meeting for lunch. You are welcome to join, but there is no pressure.', section: 2, mood: 'smile', listener: 'smile', gesture: 'explain' },
  { start: 2310, end: 2472, speaker: 'Neha', audio: 'Neha-f1179', text: 'Thanks for asking. I have other plans today.', section: 2, mood: 'smile', listener: 'neutral', gesture: 'open' },
  { start: 2490, end: 2602, speaker: 'Arjun', audio: 'Arjun-f1275', text: 'Of course. Enjoy your lunch!', section: 2, mood: 'smile', listener: 'smile', gesture: 'open' },
  { start: 2620, end: 2862, speaker: 'Narrator', audio: 'Narrator-f1338', text: '', section: -3, mood: 'neutral', listener: 'neutral', gesture: 'rest' },
];

const sections = [
  { title: 'UNACCEPTABLE BEHAVIOUR', color: '#AF373D', bg: '#FFE8E6', icon: '×', note: 'Never link personal favours or romantic interest to career opportunities.' },
  { title: 'SETTING A BOUNDARY', color: '#965710', bg: '#FFF0D2', icon: '!', note: 'Stop the behaviour immediately. Respect the other person’s decision.' },
  { title: 'ACCEPTABLE BEHAVIOUR', color: '#08785E', bg: '#D9F6EB', icon: '✓', note: 'Recognise professional contributions and accept a refusal without pressure.' },
];

const clamp = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };
const range = (f: number, a: number, b: number, x: number, y: number) => interpolate(f, [a,b], [x,y], clamp);

function VoiceTracks() {
  return <>{cues.map((cue, index) => {
    const next = cues[index + 1];
    const safeEnd = Math.min(cue.end, next ? next.start - 18 : cue.end);
    const length = safeEnd - cue.start;
    return <Sequence key={cue.audio} from={cue.start} durationInFrames={length} layout="none">
      <Audio src={staticFile(`narration/${cue.audio}.mp3`)} startFrom={0} endAt={length} volume={(f: number) => range(f, length - 4, length, 1, 0)} />
    </Sequence>;
  })}</>;
}

function Office({ frame }: { frame: number }) {
  return <g data-fm-element="Modern corporate office" data-fm-type="background">
    <defs>
      <linearGradient id="officeSky" x2="0" y2="1"><stop stopColor="#A9CDE1"/><stop offset="1" stopColor="#EFF8F8"/></linearGradient>
      <linearGradient id="officeFloor" x2="0" y2="1"><stop stopColor="#B6C8CD"/><stop offset="1" stopColor="#E3EAE8"/></linearGradient>
      <linearGradient id="officeDesk" x2="0" y2="1"><stop stopColor="#F1DFC7"/><stop offset="1" stopColor="#CDA681"/></linearGradient>
      <pattern id="buildingLights" width="17" height="22" patternUnits="userSpaceOnUse"><rect x="3" y="4" width="9" height="12" rx="1" fill="#EDF8FA" opacity="0.7"/></pattern>
      <clipPath id="officeWindows"><rect x="38" y="55" width="1204" height="425"/></clipPath>
    </defs>
    <rect width="1280" height="720" fill="#E2E9EA"/>
    <g clipPath="url(#officeWindows)">
      <rect x="38" y="50" width="1204" height="440" fill="url(#officeSky)"/>
      <g transform={`translate(${Math.sin(frame / 350) * 3} 0)`}>
        {[175,240,145,210,166,250,185,142,230,155,265,205,160].map((h,i)=><g key={i} transform={`translate(${i*106-20} ${490-h})`}>
          <rect width="100" height={h} fill={i%2 ? '#ACC5D0' : '#BBD0D8'}/><rect x="7" y="7" width="86" height={h-9} fill="url(#buildingLights)"/><rect x="84" width="16" height={h} fill="#789EAF" opacity="0.25"/>
          {i%3===1 && <rect x="23" y="-15" width="50" height="15" fill="#A7C0CA"/>}
        </g>)}
      </g>
      <path d="M42 55H295L84 480H-150ZM615 55H740L525 480H400ZM1070 55H1160L945 480H855Z" fill="white" opacity="0.2"/>
    </g>
    {[32,254,497,748,990,1230].map(x=><g key={x}><rect x={x} y="50" width="16" height="441" fill="#90A9B2"/><rect x={x+2} y="50" width="9" height="441" fill="#F6F8F6"/></g>)}
    <rect x="23" y="470" width="1234" height="21" rx="4" fill="#FAFAF7"/>
    <rect y="491" width="1280" height="100" fill="#D6E1E1"/>
    <rect y="585" width="1280" height="135" fill="url(#officeFloor)"/>
    <path d="M0 593H1280M0 649H1280M250 585L130 720M640 585V720M1030 585L1150 720" fill="none" stroke="#91ADB4" opacity="0.35" strokeWidth="2"/>
    <g data-fm-element="Office cabinet" data-fm-type="object">
      <rect x="445" y="438" width="390" height="141" rx="6" fill="#AA8263"/><rect x="437" y="430" width="406" height="15" rx="5" fill="#E4C7A6"/>
      {[0,1,2].map(i=><g key={i}><rect x={453+i*126} y="451" width="120" height="118" rx="3" fill="#D3AF8C"/><rect x={498+i*126} y="464" width="30" height="5" rx="2" fill="#79614E"/></g>)}
      {['#36586F','#82A6A0','#F8F5EC','#AE774E'].map((c,i)=><g key={i}><rect x={530+i*23} y={366+i%2*8} width="21" height={64-i%2*8} rx="2" fill={c}/><rect x={536+i*23} y="385" width="9" height="22" fill="white" opacity="0.7"/></g>)}
      <g transform="translate(725 383)"><path d="M4 6H56L47 47H13Z" fill="#FAF8F1"/><path d="M30 6Q-10 -34 4 -40Q28 -32 30 6M30 6Q60 -44 69 -29Q58 -4 30 6M30 6Q13 -46 33 -54Q50 -26 30 6" fill="#4F9078"/></g>
    </g>
    {[false,true].map((right,i)=><g key={i} transform={`translate(${right?1191:89} 408) scale(${right?-0.85:1} ${right?0.85:1})`}>
      <ellipse cy="188" rx="69" ry="11" fill="#405E5C" opacity="0.13"/>
      <path d="M0 118Q8 23 -33 -40M0 118Q32 43 61 0M0 118Q-35 77 -48 42M0 118Q-13 3 17 -70" stroke="#467960" strokeWidth="5" fill="none"/>
      {[[-35,-43,-35],[17,-68,15],[58,0,42],[-48,40,-45],[0,15,-10],[30,45,35],[-26,77,-42]].map(([x,y,r],j)=><ellipse key={j} cx={x} cy={y} rx="16" ry="37" transform={`rotate(${r} ${x} ${y})`} fill={j%2?'#679D81':'#367B64'}/>)}
      <path d="M-44 108H44L34 180Q0 193 -34 180Z" fill="#FAF7F0"/><rect x="-48" y="104" width="96" height="15" rx="5" fill="#E2DFD7"/>
    </g>)}
    <rect width="1280" height="720" fill="#FCFFFF" opacity="0.1"/>
  </g>;
}

function Arm({ female, gesture, amount }: { female: boolean; gesture: Gesture; amount: number }) {
  const target = gesture==='stop'?[157,210]:gesture==='chest'?[33,237]:gesture==='explain'?[165,242]:[178,277];
  const x=85+(target[0]-85)*amount;
  const y=350+(target[1]-350)*amount;
  const angle=155+(gesture==='stop'?-167:gesture==='chest'?-210:gesture==='explain'?-128:-88)*amount;
  return <g>
    <path d={`M75 209Q111 250 119 316L${x} ${y}`} fill="none" stroke={female?'#126D70':'#294361'} strokeWidth="51" strokeLinecap="round" strokeLinejoin="round"/>
    <path d={`M91 227Q111 265 125 311L${x} ${y}`} fill="none" stroke="white" opacity="0.11" strokeWidth="5" strokeLinecap="round"/>
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect x="-19" y="-13" width="38" height="22" rx="5" fill={female?'#D1ECE7':'#F6F8FB'}/>
      {female && <rect x="-18" y="-17" width="36" height="5" rx="2" fill="#E8BC69"/>}
      <path d="M-13 -10Q-23 -23 -19 -36L-15 -58Q-14 -64 -10 -63Q-6 -63 -7 -55L-7 -40L-5 -68Q-4 -74 0 -73Q4 -73 3 -66L3 -42L7 -65Q9 -70 13 -68Q16 -66 14 -58L11 -38L17 -54Q20 -60 24 -57Q27 -55 24 -47L18 -25Q16 -16 11 -10Z" fill={female?'#DB9975':'#CF8B65'} stroke="#B47250" strokeWidth="1.4"/>
      <path d="M-14 -12Q-19 -26 -30 -34Q-34 -39 -30 -42Q-24 -45 -17 -38L-8 -30Q1 -31 7 -25" fill={female?'#DB9975':'#CF8B65'} stroke="#B47250" strokeWidth="1.4"/>
      <path d="M-9 -28Q0 -24 8 -29M-6 -20Q1 -17 8 -21" fill="none" stroke="#A96144" opacity="0.5"/>
    </g>
  </g>;
}

function Professional({ female, cue, frame, fps }: { female: boolean; cue?: Cue; frame: number; fps: number }) {
  const name=female?'Neha':'Arjun';
  const current=cue?.speaker===name;
  const local=cue?frame-cue.start:0;
  const left=cue?cue.end-frame:0;
  const speaking=!!current && local>=0 && left>0;
  const mood=cue && cue.section>=0?(current?cue.mood:cue.listener):'smile';
  const blink=interpolate((frame+(female?57:0))%(female?128:151),[0,2,4,6],[1,0.08,0.08,1],clamp);
  const talk=speaking?(0.2+0.8*Math.abs(Math.sin(local*0.43)*Math.cos(local*0.18)))*Math.max(0,Math.min(1,local/3,left/5)):0;
  const breath=Math.sin(frame/fps*2.1+(female?1.3:0))*1.7;
  const tilt=(mood==='apology'?5:mood==='concern'?-4:-1)+(speaking?Math.sin(local/10)*1.4:Math.sin(frame/30)*0.7);
  const amount=speaking?Math.max(0,Math.min(1,spring({frame:local,fps,config:{damping:18,stiffness:105}}),left/14)):0;
  const skin=female?'#DA9974':'#CF8C66';
  const shadow=female?'#B97050':'#A96546';
  const hair=female?'#2B2030':'#242634';
  const ink='#39272B';
  const brow=mood==='serious'?5:mood==='concern'||mood==='apology'?-5:0;
  const unhappy=mood==='serious'||mood==='concern'||mood==='apology';
  return <g data-fm-element={female?'Neha Sharma – Business Analyst':'Arjun Mehta – Team Lead'} data-fm-type="character" transform={`translate(${female?960:320} ${257+breath}) scale(${female?-1:1} 1)`}>
    <defs>
      <linearGradient id={`${name}Jacket`} x2="1" y2="0.25"><stop stopColor={female?'#0C505B':'#192D47'}/><stop offset="0.55" stopColor={female?'#1B817C':'#385678'}/><stop offset="1" stopColor={female?'#105E66':'#233C5B'}/></linearGradient>
      <linearGradient id={`${name}Skin`} x2="1" y2="0.25"><stop stopColor={shadow}/><stop offset="0.36" stopColor={skin}/><stop offset="1" stopColor={female?'#E9AB85':'#DEA17B'}/></linearGradient>
      <linearGradient id={`${name}Hair`} x2="0.7" y2="1"><stop stopColor={female?'#443040':'#393B4B'}/><stop offset="1" stopColor={hair}/></linearGradient>
    </defs>
    <ellipse cx="-5" cy="359" rx="138" ry="16" fill="#153344" opacity="0.13"/>
    <path d="M-121 375L-136 245Q-141 198 -100 186H58Q102 187 112 230L111 374Z" fill="#546C7B"/>
    <path d="M-115 366L-125 244Q-128 205 -96 199H63Q91 200 99 237L100 366Z" fill="#768E9C"/>
    {female && <path d="M-72 82Q-97 163 -86 230Q-63 269 -28 239L60 236Q91 185 65 58Z" fill={hair}/>}
    <path d="M-41 166Q-104 174 -117 213Q-135 271 -132 362H-75L-62 252L-42 215Z" fill={`url(#${name}Jacket)`}/>
    <path d="M-108 225Q-120 264 -116 323" stroke="white" opacity="0.1" strokeWidth="5" fill="none"/>
    <path d="M-32 158L-75 175Q-99 183 -96 225L-83 363H95L99 227Q101 185 69 174L32 158Z" fill={`url(#${name}Jacket)`}/>
    <path d="M-30 141L-31 177Q-2 207 33 176L31 135Z" fill={skin}/>
    <path d="M-30 143Q-2 171 31 152L31 169Q6 180 -31 159Z" fill={shadow} opacity="0.54"/>
    {female?<g>
      <path d="M-35 173Q-2 212 35 172L12 320H-4Z" fill="#FAF4EC"/>
      <path d="M-34 161L-61 181L-40 200L-55 217L6 315L-4 245Z" fill="#238D88"/>
      <path d="M33 160L59 179L44 198L59 215L6 315L12 242Z" fill="#0C626B"/>
      <path d="M-31 176Q-4 216 30 176" fill="none" stroke="#DBAE61" strokeWidth="2"/><circle cy="196" r="4" fill="#EFCA77"/>
      <path d="M7 313V363" stroke="#084F58" strokeWidth="2"/><circle cx="9" cy="320" r="5" fill="#C7B48D"/><circle cx="9" cy="348" r="5" fill="#C7B48D"/>
    </g>:<g>
      <path d="M-35 166L1 185L34 165L13 319H-8Z" fill="#F6FAFD"/>
      <path d="M-31 159L0 181L-16 206L-46 177ZM32 159L0 181L18 206L45 177Z" fill="#EAF0F5" stroke="#C7D7E2" strokeWidth="1.5"/>
      <path d="M-11 185L0 180L12 186L7 201H-6Z" fill="#963E45"/><path d="M-6 201H7L16 283L4 303L-11 283Z" fill="#AB5053"/>
      <path d="M-5 217L8 211M-7 242L10 234M-9 267L13 258" stroke="#CB8580" strokeWidth="4"/>
      <path d="M-35 159L-64 180L-43 198L-57 213L7 318L-7 246Z" fill="#405E82"/>
      <path d="M35 160L63 180L46 199L59 215L7 318L13 243Z" fill="#2A4566"/>
      <path d="M7 318V365" stroke="#182C44" strokeWidth="2"/><circle cx="9" cy="323" r="5" fill="#1D2A3D" stroke="#72839A"/>
      <path d="M-76 238H-42" stroke="#162B46" strokeWidth="5"/><path d="M-71 234L-60 226L-48 234Z" fill="#D1E0EC"/>
    </g>}
    <g transform={`rotate(${tilt} 0 159) translate(${speaking?Math.sin(local/16)*1.4:0} ${mood==='apology'?4:0})`}>
      <path d={female?'M-69 121Q-89 49 -52 16Q-22 -13 28 1Q76 12 78 66Q89 123 62 174L-61 183Z':'M-66 98Q-85 32 -46 11Q-30 -7 11 -1Q59 -4 72 34L66 102Z'} fill={`url(#${name}Hair)`}/>
      <ellipse cx="-54" cy="94" rx="15" ry="22" fill={skin}/><ellipse cx="58" cy="94" rx="11" ry="20" fill={skin}/>
      <path d="M-62 85Q-48 80 -52 101L-58 105" fill="none" stroke={shadow} strokeWidth="3" strokeLinecap="round"/>
      <path d={female?'M-53 58Q-50 18 1 20Q54 20 62 60L59 103Q55 137 25 154Q4 166 -15 153Q-46 135 -50 105Z':'M-52 53Q-47 16 2 19Q56 16 63 58L61 105Q57 138 30 153Q6 167 -18 154L-40 137Q-53 119 -53 87Z'} fill={`url(#${name}Skin)`}/>
      {female?<g>
        <path d="M-63 105Q-57 62 -32 48Q-3 41 15 15Q49 31 63 66L70 100Q83 37 49 14Q5 -21 -43 9Q-82 31 -63 105Z" fill={`url(#${name}Hair)`}/>
        <path d="M-61 68Q-32 46 -7 36Q8 26 14 15M26 14Q54 31 65 57" fill="none" stroke="#6C505D" strokeWidth="3" opacity="0.6"/>
        <path d="M-58 71Q-79 133 -54 184Q-44 216 -66 239Q-27 229 -36 184Q-57 144 -49 112Z" fill="#302233"/>
        <path d="M-58 111Q-65 162 -51 186Q-42 211 -57 224" stroke="#624957" strokeWidth="3" fill="none" opacity="0.65"/>
        <circle cx="-56" cy="112" r="5" fill="#F5CE78"/><path d="M-56 116V125" stroke="#E9B758" strokeWidth="2"/><ellipse cx="-56" cy="130" rx="5" ry="8" fill="#F2C46D"/><circle cx="59" cy="111" r="4" fill="#F5CE78"/><circle cx="10" cy="58" r="2.3" fill="#9D3C42"/>
      </g>:<g>
        <path d="M-53 91L-63 61Q-73 37 -57 24Q-62 8 -38 6Q-22 -13 5 -4Q45 -13 60 12Q78 20 69 50L60 70L55 43Q29 45 5 29Q-17 48 -41 43L-46 86Z" fill={`url(#${name}Hair)`}/>
        <path d="M-47 27Q-22 5 7 11Q36 4 53 23M-40 35Q-15 31 1 18M14 20Q34 34 54 33" stroke="#545669" strokeWidth="3.5" fill="none" strokeLinecap="round" opacity="0.65"/>
        <path d="M-48 108Q-39 131 -22 137Q8 157 37 135L57 112L55 128Q46 146 25 156Q1 166 -20 153Q-40 142 -48 124Z" fill="#553D37" opacity="0.24"/>
        {Array.from({length:11},(_,i)=><path key={i} d={`M${-30+i*6} ${142+8*Math.sin(i/10*Math.PI)}l1 2`} stroke="#58413B" strokeWidth="1.4" opacity="0.48"/>)}
      </g>}
      <ellipse cx="-24" cy="107" rx="15" ry="7" fill="#B85E55" opacity={female?0.18:0.08}/><ellipse cx="42" cy="108" rx="12" ry="6" fill="#B85E55" opacity="0.12"/>
      {[-21,34].map((x,i)=><g key={x}>
        <path d={`M${x-15} ${70+(i?brow:-brow)}Q${x} 62 ${x+14} ${69+(i?-brow:brow)}`} fill="none" stroke={ink} strokeWidth={female?3.8:5.5} strokeLinecap="round"/>
        <g transform={`translate(${x} 86) scale(1 ${blink})`}>
          <path d="M-15 0Q-4 -12 9 -6Q14 -3 15 0Q4 10 -8 6Z" fill="#FAF8F2"/>
          <ellipse cx="4" rx="6.7" ry="7.5" fill="#563A2D"/><circle cx="5" r="4.1" fill="#211D22"/><circle cx="7" cy="-3" r="2" fill="white"/>
          <path d="M-15 0Q-4 -12 9 -6Q14 -3 15 0" fill="none" stroke={ink} strokeWidth={female?2.8:2} strokeLinecap="round"/>
          {female && <path d="M-14 -1L-19 -5M-10 -5L-13 -9" stroke={ink} strokeWidth="1.6" strokeLinecap="round"/>}
        </g>
      </g>)}
      <path d="M11 87Q11 101 17 108Q10 114 4 110" fill="none" stroke={shadow} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M4 115Q12 117 18 113" fill="none" stroke="#F5C39E" strokeWidth="1.5"/>
      <g transform={`translate(8 ${female?129:133})`}>
        {talk>0.04?<g>
          <path d={`M-16 -2Q0 ${-5-talk*3} 16 -2Q7 ${4+talk*15} -5 ${4+talk*13}Q-13 ${4+talk*9} -16 -2Z`} fill="#652F36" stroke={female?'#9A424B':'#7B3D35'} strokeWidth="1.5"/>
          <path d={`M-13 -2Q0 -5 13 -2Q3 ${2+talk*3} -10 1Z`} fill="#FCF3E8"/>
          {talk>0.5 && <path d={`M-8 ${5+talk*5}Q0 ${2+talk*5} 8 ${5+talk*5}Q0 ${7+talk*8} -8 ${5+talk*5}Z`} fill="#BC646A"/>}
        </g>:<path d={mood==='smile'?'M-17 -3Q0 12 17 -3Q0 3 -17 -3Z':unhappy?'M-14 3Q0 -4 14 3':'M-14 0Q0 4 14 0'} fill={mood==='smile'?'#FFEEE4':'none'} stroke={female?'#A0444C':'#783E39'} strokeWidth={female?3.6:2.5} strokeLinecap="round"/>}
      </g>
    </g>
    <Arm female={female} gesture={current&&cue?cue.gesture:'rest'} amount={amount}/>
  </g>;
}

function Table() {
  return <g data-fm-element="Conference table and accessories" data-fm-type="object">
    <path d="M70 603H1210L1330 720H-50Z" fill="url(#officeDesk)" stroke="#C09B78" strokeWidth="2"/>
    <path d="M85 612H1195M32 664H1248" stroke="#B88B61" opacity="0.23" strokeWidth="2"/>
    <ellipse cx="634" cy="648" rx="144" ry="15" fill="#8F735E" opacity="0.2"/>
    <path d="M509 638H758L786 650Q790 655 780 656H495Q484 654 491 649Z" fill="#83949D"/>
    <path d="M516 639L493 528Q491 519 501 519H746Q756 519 758 528L773 639Z" fill="#536C7B"/>
    <path d="M522 634L502 533Q500 527 508 527H744Q750 527 751 535L765 634Z" fill="#78909B"/>
    <circle cx="633" cy="580" r="18" fill="#B8CAD0"/><path d="M623 580L631 588L645 571" fill="none" stroke="#6C8591" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
    <g transform="translate(404 595)"><ellipse cy="51" rx="42" ry="8" fill="#9F8164" opacity="0.2"/><path d="M-26 0H25L21 43Q0 52 -21 43Z" fill="#F6F5F0"/><ellipse rx="26" ry="7" fill="#DCDDD5"/><ellipse rx="20" ry="4" fill="#79523A"/><path d="M24 8Q48 8 40 26Q37 34 22 33" fill="none" stroke="#F6F5F0" strokeWidth="7"/></g>
    <g transform="translate(843 614) rotate(-7)"><rect width="136" height="53" rx="5" fill="#245D61"/><rect x="5" y="-4" width="130" height="51" rx="4" fill="#FBF8EF"/><path d="M17 9H119M17 19H119M17 29H119" stroke="#C3D4D4" strokeWidth="1.5"/><rect x="26" y="15" width="88" height="6" rx="3" transform="rotate(12 26 15)" fill="#27465D"/></g>
  </g>;
}

function Header({ companyName, frame, duration }: { companyName: string; frame: number; duration: number }) {
  return <div data-fm-element="Training header" data-fm-type="object" style={{ position:'absolute',top:0,left:0,right:0,height:68,background:'#102D40',display:'flex',alignItems:'center',padding:'0 40px',boxSizing:'border-box',color:'white',zIndex:5 }}>
    <svg width="35" height="39" viewBox="0 0 35 39"><path d="M17.5 2L32 8V19Q31 30 17.5 37Q4 30 3 19V8Z" fill="#2EC5A4"/><path d="M10 19L15 24L25 13" fill="none" stroke="white" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
    <span style={{fontWeight:750,fontSize:20,marginLeft:13}}>{companyName}</span>
    <div style={{height:23,width:1,background:'#547083',margin:'0 23px'}}/>
    <span style={{fontSize:16,color:'#C3D5DD',fontWeight:500}}>Prevention of Sexual Harassment (POSH)</span>
    <div style={{marginLeft:'auto',fontSize:13,letterSpacing:1.9,color:'#A8C9D6',fontWeight:700}}>WORKPLACE ROLEPLAY</div>
    <div style={{position:'absolute',bottom:0,left:0,height:3,background:'#39CCAA',width:`${100*frame/(duration-1)}%`}}/>
  </div>;
}

function Dialogue({ cue, frame, fps }: { cue: Cue; frame: number; fps: number }) {
  const section=sections[cue.section];
  const local=frame-cue.start;
  const female=cue.speaker==='Neha';
  const color=female?'#08776E':'#355B85';
  const enter=spring({frame:Math.max(0,local+4),fps,config:{damping:20,stiffness:175}});
  const opacity=Math.min(range(local,-4,3,0,1),range(frame,cue.end+3,cue.end+12,1,0));
  const active=frame>=cue.start&&frame<cue.end;
  return <>
    <div data-fm-element="Behaviour category" data-fm-type="text" style={{position:'absolute',top:80,left:0,right:0,display:'flex',justifyContent:'center'}}>
      <div style={{display:'flex',alignItems:'center',gap:9,fontSize:15,letterSpacing:1.35,fontWeight:800,padding:'7px 19px',borderRadius:30,background:section.bg,color:section.color,border:`1px solid ${section.color}28`}}><span style={{background:section.color,color:'white',borderRadius:'50%',width:21,height:21,display:'grid',placeItems:'center',fontSize:18,lineHeight:1}}>{section.icon}</span>{section.title}</div>
    </div>
    <div data-fm-element={`${cue.speaker} dialogue`} data-fm-type="speech-bubble" style={{position:'absolute',left:206,top:126,width:868,minHeight:108,boxSizing:'border-box',background:'white',borderRadius:20,boxShadow:'0 10px 28px #193E5322',padding:'13px 27px 16px',opacity,transform:`translateY(${(1-enter)*12}px) scale(${0.97+0.03*enter})`,transformOrigin:female?'85% bottom':'15% bottom'}}>
      <div style={{position:'absolute',left:female?738:111,bottom:-15,width:34,height:24,background:'white',clipPath:female?'polygon(0 0,100% 0,85% 100%)':'polygon(0 0,100% 0,15% 100%)'}}/>
      <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,fontSize:15,letterSpacing:1.2,fontWeight:800,textTransform:'uppercase',color,marginBottom:5}}>
        <span style={{display:'flex',gap:3,alignItems:'center',height:16}}>{[0,1,2,3].map(i=><span key={i} style={{width:3,height:active?5+Math.abs(Math.sin(local*0.34+i))*10:4,background:color,borderRadius:3}}/>)}</span>{cue.speaker}
      </div>
      <div data-fm-element="Spoken dialogue" data-fm-type="text" style={{textAlign:'center',fontWeight:600,fontSize:23,lineHeight:1.32,color:'#172F40',letterSpacing:'-0.3px'}}>{cue.text}</div>
    </div>
    {[false,true].map((woman,i)=>{
      const selected=active&&woman===female;
      const accent=woman?'#108A7B':'#3C6792';
      return <div key={i} data-fm-element={woman?'Neha nameplate':'Arjun nameplate'} data-fm-type="text" style={{position:'absolute',top:554,left:woman?976:73,width:224,borderRadius:12,background:'#FFFFFFF5',boxShadow:'0 5px 16px #17344822',borderLeft:`5px solid ${selected?accent:'#A6B9C1'}`,padding:'10px 14px',boxSizing:'border-box'}}>
        <div style={{color:'#19384B',fontSize:19,fontWeight:750,display:'flex',alignItems:'center',gap:8}}>{woman?'Neha Sharma':'Arjun Mehta'}{selected&&<span style={{width:8,height:8,borderRadius:'50%',background:accent}}/>}</div>
        <div style={{marginTop:2,fontSize:14,color:'#617988',fontWeight:500}}>{woman?'Business Analyst':'Team Lead'}</div>
      </div>;
    })}
    <div data-fm-element="Behaviour learning point" data-fm-type="text" style={{position:'absolute',left:0,right:0,height:57,bottom:0,background:'#102D40F7',display:'flex',alignItems:'center',justifyContent:'center',gap:16,color:'#F5FAFC',fontSize:18,fontWeight:550}}>
      <span style={{color:cue.section===0?'#FFACA5':cue.section===1?'#FFD394':'#6CE0C1',letterSpacing:1.15,fontSize:14,fontWeight:800}}>LEARNING POINT</span>
      <span style={{width:1,height:20,background:'#64808E'}}/>{section.note}
    </div>
  </>;
}

function Intro({ frame, fps }: { frame: number; fps: number }) {
  const enter=spring({frame,fps,config:{damping:19,stiffness:105}});
  return <AbsoluteFill style={{background:'#0C293AC9',display:'grid',placeItems:'center',opacity:range(frame,190,206,1,0)}}>
    <div data-fm-element="POSH training introduction" data-fm-type="object" style={{width:810,background:'#FDFEFD',borderRadius:28,padding:'43px 54px',textAlign:'center',boxShadow:'0 25px 90px #071F3270',transform:`translateY(${25*(1-enter)}px) scale(${0.94+0.06*enter})`,boxSizing:'border-box'}}>
      <div style={{display:'inline-flex',padding:'8px 17px',borderRadius:30,background:'#E0F4EE',color:'#087965',fontSize:15,fontWeight:800,letterSpacing:2}}>POSH AWARENESS</div>
      <div data-fm-type="text" data-fm-element="Opening title" style={{fontSize:53,lineHeight:1.12,fontWeight:800,color:'#12364A',letterSpacing:'-1.9px',margin:'20px 0 15px'}}>Respect at work<br/><span style={{color:'#087D70'}}>starts with boundaries.</span></div>
      <div style={{fontSize:22,lineHeight:1.5,fontWeight:500,color:'#526E7B',opacity:range(frame,13,30,0,1)}}>Recognising acceptable and unacceptable<br/>behaviour in the workplace</div>
      <div style={{display:'flex',justifyContent:'center',alignItems:'center',gap:26,marginTop:27,opacity:range(frame,24,43,0,1)}}><span style={{color:'#335977',fontWeight:700,fontSize:17}}>Arjun · Team Lead</span><span style={{height:20,width:1,background:'#C7D8DF'}}/><span style={{color:'#147A70',fontWeight:700,fontSize:17}}>Neha · Business Analyst</span></div>
    </div>
  </AbsoluteFill>;
}

function Replay({ frame, fps }: { frame: number; fps: number }) {
  const local=frame-1404;
  const enter=spring({frame:local,fps,config:{damping:19,stiffness:130}});
  return <AbsoluteFill style={{background:'#0B3545E3',display:'grid',placeItems:'center',opacity:Math.min(range(local,0,10,0,1),range(frame,1572,1586,1,0))}}>
    <div data-fm-element="Alternative scenario introduction" data-fm-type="text" style={{textAlign:'center',color:'white',transform:`translateY(${(1-enter)*25}px)`}}>
      <div style={{margin:'0 auto 24px',height:82,width:82,borderRadius:'50%',background:'#24A98E',display:'grid',placeItems:'center'}}><svg width="50" height="50" viewBox="0 0 50 50"><path d="M12 17A17 17 0 1 1 10 31M12 7V18H23" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg></div>
      <div style={{fontSize:16,letterSpacing:3,fontWeight:750,color:'#72E0C4'}}>LET’S REPLAY THE SITUATION</div>
      <div style={{marginTop:15,fontSize:53,fontWeight:800,letterSpacing:'-1.5px'}}>What does respect look like?</div>
      <div style={{marginTop:17,fontSize:23,color:'#D0E4EB'}}>Professional feedback. Genuine choice. No pressure.</div>
    </div>
  </AbsoluteFill>;
}

function Closing({ frame, fps }: { frame: number; fps: number }) {
  const local=frame-2614;
  const points=[
    ['01','Keep it professional','Recognise work and contributions, not personal appearance.'],
    ['02','Respect boundaries','A refusal is final. Never link personal favours to career benefits.'],
    ['03','Speak up and seek support','Contact your Internal Committee (IC) under your workplace POSH policy.'],
  ];
  return <AbsoluteFill style={{background:'#0B2B3EF2',opacity:range(local,0,12,0,1),display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',paddingTop:45,boxSizing:'border-box'}}>
    <div data-fm-element="Closing message" data-fm-type="text" style={{color:'#67D9BB',fontSize:16,fontWeight:750,letterSpacing:3}}>KEY TAKEAWAYS</div>
    <div style={{color:'white',fontSize:46,fontWeight:800,marginTop:9,letterSpacing:'-1px'}}>Everyone deserves a safe workplace.</div>
    <div style={{width:940,display:'flex',flexDirection:'column',gap:12,marginTop:31}}>
      {points.map(([n,title,desc],i)=>{
        const p=spring({frame:Math.max(0,local-i*12-6),fps,config:{damping:19,stiffness:130}});
        return <div key={n} data-fm-element={title} data-fm-type="object" style={{display:'flex',gap:22,alignItems:'center',padding:'17px 25px',borderRadius:15,border:'1px solid #FFFFFF22',background:i===2?'#145B59':'#FFFFFF10',opacity:Math.max(0,Math.min(1,p)),transform:`translateX(${(1-p)*35}px)`}}>
          <div style={{background:'#42D4B32A',color:'#7CE4CB',fontWeight:800,width:48,height:48,borderRadius:'50%',display:'grid',placeItems:'center',fontSize:19,flexShrink:0}}>{n}</div>
          <div><div style={{color:'white',fontSize:22,fontWeight:750}}>{title}</div><div style={{marginTop:4,color:'#CBE1E8',fontSize:18,lineHeight:1.35}}>{desc}</div></div>
        </div>;
      })}
    </div>
    <div data-fm-element="Support reminder" data-fm-type="text" style={{marginTop:24,color:'#A6C8D3',fontSize:17,opacity:range(local,44,62,0,1)}}>You can seek support without first confronting the person.</div>
  </AbsoluteFill>;
}

export function ConversationDemo2({ companyName='Workplace Learning' }: ConversationDemo2Props) {
  const frame=useCurrentFrame();
  const {fps,durationInFrames}=useVideoConfig();
  const dialogue=cues.find(c=>c.section>=0 && frame>=c.start-4 && frame<c.end+14);
  const pose=cues.slice().reverse().find(c=>c.start<=frame && c.section>=0);
  const inRoleplay=(frame>=206&&frame<1404)||(frame>=1586&&frame<2614);
  const characterCue=inRoleplay?pose:undefined;
  const zoom=dialogue?1+Math.sin(Math.PI*Math.max(0,Math.min(1,(frame-dialogue.start)/(dialogue.end-dialogue.start))))*0.008:1;
  return <AbsoluteFill style={{fontFamily:'Inter, Segoe UI, system-ui, sans-serif',background:'#DDE8EB',overflow:'hidden'}}>
    <VoiceTracks/>
    <svg viewBox="0 0 1280 720" width="1280" height="720" style={{position:'absolute',inset:0,transform:`scale(${zoom})`,transformOrigin:'50% 58%'}}>
      <Office frame={frame}/>
      <Professional female={false} cue={characterCue} frame={frame} fps={fps}/>
      <Professional female={true} cue={characterCue} frame={frame} fps={fps}/>
      <Table/>
    </svg>
    {dialogue&&<Dialogue cue={dialogue} frame={frame} fps={fps}/>}
    {frame<206&&<Intro frame={frame} fps={fps}/>}
    {frame>=1404&&frame<1586&&<Replay frame={frame} fps={fps}/>}
    {frame>=2614&&<Closing frame={frame} fps={fps}/>}
    <Header companyName={companyName} frame={frame} duration={durationInFrames}/>
  </AbsoluteFill>;
}
