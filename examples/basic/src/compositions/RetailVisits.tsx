import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Easing, Audio, Sequence, staticFile } from 'flowmotion';

export interface RetailVisitsProps extends Record<string, unknown> {
  salesName?: string;
}

type Store = {
  name: string;
  category: string;
  owner: string;
  accent: string;
  dark: string;
  light: string;
  wall: string;
  challenge: string;
  solution: string;
  lines: string[];
};

const stores: Store[] = [
  {
    name: 'Fresh Basket', category: 'GROCERY & DAILY ESSENTIALS', owner: 'Priya',
    accent: '#28856a', dark: '#174f40', light: '#d4eee0', wall: '#f5f0df',
    challenge: 'Frequent stockouts', solution: 'Automatic reorder alerts',
    lines: [
      'Hi Priya! What’s your biggest challenge this week?',
      'Our best-selling products run out before the next delivery.',
      'Let’s set reorder alerts so you never miss a sale.',
    ],
  },
  {
    name: 'The Style Loft', category: 'FASHION & ACCESSORIES', owner: 'Arjun',
    accent: '#ae587b', dark: '#713750', light: '#f5dce6', wall: '#faeee7',
    challenge: 'Slow-moving inventory', solution: 'Targeted promotions and bundles',
    lines: [
      'Hi Arjun! How’s the new collection selling?',
      'Older styles are taking up space and tying up cash.',
      'Let’s bundle those items and run a targeted promotion.',
    ],
  },
  {
    name: 'Circuit Hub', category: 'ELECTRONICS & APPLIANCES', owner: 'Neha',
    accent: '#456cc0', dark: '#273f79', light: '#dce8ff', wall: '#edf2f8',
    challenge: 'Online price competition', solution: 'Installation and warranty bundles',
    lines: [
      'Hi Neha! What’s making it harder to close sales?',
      'Customers compare prices online, then leave without buying.',
      'Let’s offer installation and warranty bundles to add value.',
    ],
  },
];

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const smooth = Easing.inOut(Easing.cubic);
const font = 'Inter, Segoe UI, Arial, sans-serif';
const ink = '#203044';
const spacing = 1460;
const visits = [0, 570, 1140];
const colors = ['#e49748', '#d96960', '#65a77f', '#e2b84e', '#7098c8', '#b47499'];

function range(value: number, start: number, end: number) {
  return interpolate(value, [start, end], [0, 1], clamp);
}

function ease(value: number, start: number, end: number) {
  return interpolate(value, [start, end], [0, 1], { ...clamp, easing: smooth });
}

function StoreIcon({ index, color }: { index: number; color: string }) {
  return (
    <g fill='none' stroke={color} strokeWidth={3.5} strokeLinecap='round' strokeLinejoin='round'>
      {index === 0 ? <path d='M-21 -6 H21 L15 16 H-15 Z M-11 -6 L-3 -20 M11 -6 L3 -20 M-7 1 V10 M0 1 V10 M7 1 V10'/> : index === 1 ? <path d='M-5 -13 Q-5 -23 4 -20 Q12 -17 4 -9 L0 -5 L-23 10 Q-26 15 -19 15 H19 Q26 15 23 10 L0 -5'/> : <><rect x={-22} y={-17} width={44} height={29} rx={4}/><path d='M-10 19 H10 M0 12 V19 M-12 2 L-3 -7 M-3 3 L5 -5'/></>}
    </g>
  );
}

function Merchandise({ index, x, y, row = 0 }: { index: number; x: number; y: number; row?: number }) {
  if (index === 0) {
    return (
      <g transform={`translate(${x} ${y})`}>
        {Array.from({ length: 7 }, (_, i) => {
          const c = colors[(i + row * 2) % colors.length];
          return <g key={i} transform={`translate(${i * 43} 0)`}>
            {row === 2 ? <>
              <path d='M1 -24 H40 L36 0 H5 Z' fill='#b88954'/>
              {[0, 1, 2].map((j) => <g key={j} transform={`translate(${9 + j * 11} ${-27 - (j % 2) * 9})`}><circle r={9} fill={i % 2 ? '#e5714f' : '#81aa4e'}/><path d='M0 -7 Q1 -14 8 -12 Q6 -7 0 -7' fill='#427b45'/></g>)}
              <path d='M5 -16 H36 M6 -8 H35' stroke='#e4b97c' strokeWidth={3}/>
            </> : row === 1 ? <>
              <rect x={11} y={-63} width={15} height={13} rx={3} fill={c}/>
              <path d='M11 -52 H26 L34 -40 V-4 Q34 0 30 0 H7 Q3 0 3 -4 V-40 Z' fill={c}/>
              <rect x={3} y={-35} width={31} height={23} fill='#fff8e4'/><circle cx={18} cy={-24} r={7} fill={c}/>
            </> : <>
              <rect x={2} y={-54} width={34} height={54} rx={5} fill={c}/>
              <rect x={5} y={-49} width={28} height={6} rx={2} fill='white' opacity={0.4}/>
              <rect x={5} y={-35} width={28} height={23} rx={3} fill='#fff9e9'/>
              <circle cx={19} cy={-24} r={7} fill={colors[(i + 2) % colors.length]}/>
            </>}
          </g>;
        })}
      </g>
    );
  }
  if (index === 1) {
    return (
      <g transform={`translate(${x} ${y})`}>
        <rect x={0} y={-88} width={303} height={5} rx={2} fill='#b49a90'/>
        {Array.from({ length: 5 }, (_, i) => (
          <g key={i} transform={`translate(${32 + i * 58} -67)`}>
            <path d='M-5 -14 Q-5 -24 2 -20 Q9 -16 0 -10 L-20 3 H20 L0 -10' fill='none' stroke='#977e77' strokeWidth={2.4}/>
            <path d={row % 2 === 1 ? 'M-10 -2 Q0 8 10 -2 L20 5 L13 26 L25 63 H-25 L-13 26 L-20 5 Z' : 'M-10 -2 Q0 9 10 -2 L27 7 L21 22 L15 19 L15 60 H-15 V19 L-21 22 L-27 7 Z'} fill={colors[(i + row + 1) % colors.length]}/>
            <path d='M-9 -1 Q0 12 9 -1' stroke='white' strokeWidth={3} fill='none' opacity={0.7}/>
            <path d='M-11 53 H11' stroke='white' strokeWidth={2} opacity={0.3}/>
          </g>
        ))}
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: 3 }, (_, i) => (
        <g key={i} transform={`translate(${i * 100} 0)`}>
          {row === 1 ? <>
            <rect x={21} y={-75} width={43} height={74} rx={8} fill='#35485f'/>
            <rect x={25} y={-69} width={35} height={59} rx={4} fill={colors[i + 2]}/>
            <circle cx={42} cy={-5} r={2} fill='#bdc7d2'/>
            <path d='M27 -40 L54 -67 M27 -29 L58 -60' stroke='white' opacity={0.3} strokeWidth={4}/>
          </> : <>
            <rect x={1} y={-65} width={85} height={53} rx={5} fill='#33465e'/>
            <rect x={6} y={-60} width={75} height={43} rx={2} fill={['#8ec4de', '#a3a4dd', '#86c5c0'][i]}/>
            <path d='M6 -25 L28 -47 L44 -30 L59 -51 L81 -27 V-17 H6 Z' fill='#fff' opacity={0.35}/>
            <circle cx={65} cy={-48} r={5} fill='#fff' opacity={0.7}/>
            <rect x={39} y={-12} width={8} height={9} fill='#64758c'/><rect x={25} y={-4} width={36} height={4} rx={2} fill='#64758c'/>
          </>}
        </g>
      ))}
    </g>
  );
}

function Plant({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cy={3} rx={39} ry={8} fill='#233f46' opacity={0.12}/>
    {[-55, -30, -8, 18, 48].map((angle, i) => <g key={angle} transform={`translate(0 -37) rotate(${angle})`}>
      <path d='M0 0 Q-3 -31 0 -65' fill='none' stroke='#3d7958' strokeWidth={4}/>
      <ellipse cy={-62} rx={13} ry={32} fill={['#458963', '#65a677', '#387b55', '#6fa973', '#4a9260'][i]}/>
      <path d='M0 -35 V-85' stroke='#ffffff40' strokeWidth={2}/>
    </g>)}
    <path d='M-30 -46 H30 L22 0 H-22 Z' fill='#c77e58'/><rect x={-34} y={-50} width={68} height={12} rx={4} fill='#df9e73'/>
  </g>;
}

function Interior({ index }: { index: number }) {
  const store = stores[index];
  return (
    <g data-fm-element={`${store.name} interior`} data-fm-type='background'>
      <rect x={-150} y={-100} width={1580} height={900} fill={store.wall}/>
      <path d='M0 0 H1280 L1180 79 H100 Z' fill='#fff' opacity={0.5}/>
      <rect y={74} width={1280} height={10} fill={store.dark} opacity={0.08}/>
      <rect y={536} width={1280} height={220} fill={index === 1 ? '#e7d4c5' : '#e3e8e5'}/>
      <path d='M0 536 H1280' stroke='#fff' strokeWidth={9}/>
      {Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${i * 155 - 260} 750 L${i * 112 - 32} 536`} stroke='#829495' strokeWidth={1.5} opacity={0.2}/>)}
      <path d='M0 575 H1280 M0 633 H1280 M0 708 H1280' stroke='#8a9a9b' strokeWidth={1.5} opacity={0.2}/>
      {[24, 471, 918].map((x, i) => <g key={x} transform={`translate(${x} 0)`}>
        <rect y={161} width={338} height={375} rx={10} fill='#fff' opacity={0.85}/>
        <rect x={9} y={170} width={320} height={351} rx={6} fill={store.light} opacity={0.72}/>
        {[272, 381, 490].map((y, row) => <g key={y}>
          <Merchandise index={index} x={20} y={y} row={row}/>
          <rect y={y} width={338} height={12} rx={3} fill='#fff'/>
          <rect y={y + 11} width={338} height={5} fill={store.dark} opacity={0.08}/>
          {[40, 153, 264].map((p) => <rect key={p} x={p} y={y + 2} width={30} height={8} rx={2} fill={i === 1 ? store.light : '#eddb9a'}/>)}
        </g>)}
        <rect y={516} width={338} height={20} rx={4} fill='#abb6b1'/>
      </g>)}
      <rect y={87} width={1280} height={450} fill={store.wall} opacity={0.25}/>
      {[115, 1165].map((x) => <g key={x} transform={`translate(${x} 0)`}>
        <path d='M0 0 V112' stroke={store.dark} strokeWidth={3}/>
        <path d='M-34 134 Q-30 101 0 101 Q30 101 34 134 Z' fill={store.accent}/>
        <ellipse cy={134} rx={29} ry={6} fill='#fff2c4'/>
        <path d='M-26 139 L-80 261 H80 L26 139 Z' fill='#fff4c9' opacity={0.12}/>
      </g>)}
      <g transform='translate(640 47)'>
        <rect x={-267} y={-37} width={534} height={74} rx={14} fill={store.dark}/>
        <g transform='translate(-204 0)'><StoreIcon index={index} color='white'/></g>
        <text x={17} y={11} textAnchor='middle' fontFamily={font} fontWeight={800} fontSize={36} fill='white'>{store.name}</text>
      </g>
      <g transform='translate(827 485)'>
        <rect width={475} height={132} rx={9} fill={store.accent}/>
        <rect y={16} width={475} height={13} fill={store.dark} opacity={0.16}/>
        <rect x={-8} y={-8} width={490} height={25} rx={8} fill='#fdfaf4'/>
        <rect x={308} y={-82} width={111} height={73} rx={8} fill='#33465b'/>
        <rect x={315} y={-75} width={97} height={52} rx={4} fill='#9dbed1'/>
        <path d='M328 -63 H383 M328 -51 H368 M328 -39 H400' stroke='#fff' strokeWidth={4} opacity={0.7}/>
        <rect x={353} y={-13} width={20} height={8} fill='#40566c'/>
        <g transform='translate(335 77)' opacity={0.55}><StoreIcon index={index} color='#fff'/></g>
      </g>
      <Plant x={90} y={587} scale={1.25}/>
    </g>
  );
}

function Facade({ index, opening }: { index: number; opening: number }) {
  const store = stores[index];
  return <g data-fm-element={`${store.name} storefront`} data-fm-type='object'>
    <rect x={50} y={76} width={1180} height={491} rx={8} fill='#243d4b' opacity={0.12}/>
    <rect x={40} y={65} width={1180} height={492} fill={['#f0dcb9', '#eecac5', '#cad7e5'][index]}/>
    <rect x={25} y={52} width={1210} height={23} rx={5} fill='#fff7e8'/>
    <rect x={40} y={74} width={1180} height={12} fill='#39445a' opacity={0.12}/>
    <rect x={69} y={100} width={1122} height={104} rx={8} fill={store.dark}/>
    <g transform='translate(630 144)'>
      <g transform='translate(-223 0) scale(1.25)'><StoreIcon index={index} color='#fff'/></g>
      <text y={11} textAnchor='middle' fontFamily={font} fontSize={50} fontWeight={800} fill='white'>{store.name}</text>
      <text y={40} textAnchor='middle' fontFamily={font} fontSize={15} letterSpacing={4} fontWeight={700} fill='#ffffffc9'>{store.category}</text>
    </g>
    <rect x={70} y={212} width={1120} height={338} fill={store.dark}/>
    <rect x={88} y={235} width={105} height={299} fill='#b5d8d9'/>
    <rect x={456} y={232} width={715} height={302} fill='#c9e3e1'/>
    <rect x={467} y={247} width={693} height={276} fill={store.wall}/>
    {[480, 824].map((x) => <g key={x} transform={`translate(${x} 0)`}>
      <Merchandise index={index} x={10} y={387} row={0}/>
      <rect x={0} y={387} width={320} height={9} rx={3} fill='white'/>
      <Merchandise index={index} x={10} y={496} row={1}/>
      <rect x={0} y={496} width={320} height={9} rx={3} fill='white'/>
    </g>)}
    <path d='M470 240 H1160 V523 H470 Z' fill='#b3d5df' opacity={0.23}/>
    <path d='M610 246 L475 437 V366 L560 246 Z M706 246 L511 521 H555 L750 246 Z M1097 246 L903 521 H980 L1160 269 V246 Z' fill='white' opacity={0.24}/>
    <path d='M809 232 V534' stroke={store.dark} strokeWidth={15}/>
    <rect x={203} y={229} width={243} height={324} fill={store.dark}/>
    <rect x={215} y={239} width={220} height={311} fill={store.wall}/>
    <g opacity={1 - opening}>
      <rect x={217} y={240} width={216} height={308} fill='#a5c9d2'/>
      <path d='M217 240 H433 L217 515 Z' fill='#ffffff36'/>
      <rect x={242} y={324} width={166} height={47} rx={7} fill='#fff6e7'/>
      <text x={325} y={355} textAnchor='middle' fontFamily={font} fontSize={23} letterSpacing={4} fontWeight={800} fill={store.dark}>OPEN</text>
      <path d='M407 388 V443' stroke='#fff' strokeWidth={9} strokeLinecap='round'/>
    </g>
    <rect x={211} y={234} width={8} height={318} fill='#fff' opacity={0.7}/>
    <rect x={69} y={206} width={1122} height={10} fill='#ffffffab'/>
    {Array.from({ length: 20 }, (_, i) => <g key={i} transform={`translate(${69 + i * 56.1} 207)`}>
      <path d='M0 0 H56.5 L61 59 Q28 81 -5 59 Z' fill={i % 2 ? '#fffaeb' : store.accent}/>
      <path d='M-5 58 Q28 80 61 58 L61 66 Q28 88 -5 66 Z' fill='#17374a' opacity={0.13}/>
    </g>)}
    <rect x={35} y={540} width={1190} height={18} rx={3} fill='#bba995'/>
    <rect x={203} y={538} width={244} height={20} fill='#f9f4e8'/>
    <Plant x={140} y={555} scale={0.95}/><Plant x={1120} y={556} scale={1.05}/>
  </g>;
}

function Street({ camera, frame, doorIndex, opening }: { camera: number; frame: number; doorIndex: number; opening: number }) {
  return <g data-fm-element='Connected shopping street' data-fm-type='background'>
    <rect x={-1500} y={-800} width={5000} height={2800} fill='#bbdff0'/>
    <g transform={`translate(${-camera * 0.18} 0)`}>
      {Array.from({ length: 10 }, (_, i) => <g key={i} transform={`translate(${i * 300 - 390 + frame * 0.065} ${31 + i % 3 * 42})`} fill='#ffffffa8'>
        <ellipse rx={74} ry={17}/><ellipse cx={-23} cy={-12} rx={31} ry={25}/><ellipse cx={17} cy={-16} rx={34} ry={29}/>
      </g>)}
    </g>
    <g transform={`translate(${-camera * 0.53} 0)`}>
      {Array.from({ length: 20 }, (_, i) => <g key={i} transform={`translate(${i * 215 - 500} ${95 + i % 4 * 35})`}>
        <rect width={208} height={480} fill={['#99b8c7', '#abc4ce', '#b5ced3'][i % 3]}/>
        {Array.from({ length: 12 }, (_, j) => <rect key={j} x={19 + j % 3 * 61} y={25 + Math.floor(j / 3) * 71} width={37} height={44} rx={3} fill='#e2f0ed' opacity={0.64}/>)}
      </g>)}
    </g>
    <rect x={-1000} y={532} width={6000} height={180} fill='#e4dccc'/>
    <rect x={-1000} y={655} width={6000} height={18} fill='#fff9ec'/>
    <rect x={-1000} y={673} width={6000} height={300} fill='#758692'/>
    <g transform={`translate(${-camera} 0)`}>
      {Array.from({ length: 40 }, (_, i) => <g key={i} transform={`translate(${i * 150 - 600} 0)`}>
        <path d='M0 550 L-40 655' stroke='#b7afa1' strokeWidth={2} opacity={0.6}/>
        {i % 2 === 0 && <rect x={0} y={704} width={111} height={6} rx={3} fill='#f5efd8' opacity={0.8}/>}
      </g>)}
      <path d='M-800 600 H5200' stroke='#c8bfb0' strokeWidth={2}/>
      {stores.map((store, i) => <g key={store.name} transform={`translate(${i * spacing} 0)`}>
        <Facade index={i} opening={i === doorIndex ? opening : 0}/>
      </g>)}
      {[-1, 0, 1, 2].map((i) => <g key={i} transform={`translate(${i * spacing + 1340} 0)`}>
        <ellipse cy={561} rx={95} ry={13} fill='#405658' opacity={0.15}/>
        <rect x={-15} y={350} width={30} height={210} rx={8} fill='#946a4d'/>
        <path d='M0 420 L-48 357 M0 392 L45 325' fill='none' stroke='#946a4d' strokeWidth={17} strokeLinecap='round'/>
        <g transform={`rotate(${Math.sin(frame * 0.04 + i) * 1.4} 0 360)`}>
          <circle cy={291} r={89} fill='#4f9067'/><circle cx={-52} cy={334} r={67} fill='#5fa374'/><circle cx={50} cy={323} r={74} fill='#6cac78'/><circle cx={-11} cy={245} r={68} fill='#79b483'/>
          <circle cx={-38} cy={266} r={27} fill='#9bca8d' opacity={0.6}/><circle cx={43} cy={300} r={26} fill='#9bca8d' opacity={0.4}/>
        </g>
        <g transform='translate(84 568)'>
          <rect x={-27} y={-68} width={54} height={67} rx={8} fill='#466979'/><rect x={-32} y={-74} width={64} height={13} rx={4} fill='#345365'/>
          <path d='M-14 -55 V-12 M0 -55 V-12 M14 -55 V-12' stroke='#7797a1' strokeWidth={3}/>
        </g>
      </g>)}
    </g>
  </g>;
}

type PersonProps = {
  x: number;
  y: number;
  scale: number;
  owner: boolean;
  index: number;
  active: boolean;
  local: number;
  walking?: number;
  phase?: number;
};

function Person({ x, y, scale, owner, index, active, local, walking = 0, phase = 0 }: PersonProps) {
  const frame = useCurrentFrame();
  const store = stores[index];
  const female = owner && index !== 1;
  const skin = owner ? ['#bd7956', '#b97850', '#d69a72'][index] : '#d7956d';
  const hair = owner ? '#352b32' : '#29313d';
  const shirt = owner ? store.accent : '#274b72';
  const direction = owner ? -1 : 1;
  const talk = active && local > 3 && local < 109;
  const mouth = talk ? 3 + Math.abs(Math.sin(frame * 0.43)) * 9 : 0;
  const sway = Math.sin(frame * 0.065 + (owner ? 1.8 : 0));
  const blink = (frame + (owner ? 36 : 0)) % 103 < 4;
  const gesture = active ? 0.5 + 0.5 * Math.sin(frame * 0.105) : 0;
  const stride = Math.sin(phase) * walking;
  const bob = Math.abs(Math.cos(phase)) * walking * 8;
  const handX = 112 + gesture * 24 - walking * 32 - stride * 38;
  const handY = -94 - gesture * 46 + walking * 38;
  const bagX = -84 + stride * 39;
  const bagY = -65 - Math.abs(stride) * 13;
  const pants = owner ? '#394150' : '#293b50';
  return (
    <g data-fm-element={owner ? `${store.owner}, store owner` : 'Rahul, visiting salesperson'} data-fm-type='character' transform={`translate(${x} ${y}) scale(${direction * scale} ${scale})`}>
      <ellipse cy={5} rx={94 - walking * 12} ry={13} fill='#253a42' opacity={0.16}/>
      {[-1, 1].map((side) => {
        const footX = side * (26 + stride * 49);
        const lift = Math.max(0, Math.cos(phase) * side) * 24 * walking;
        const kneeX = side * 26 + side * stride * 22 + lift * 0.7;
        return <g key={side}>
          <path d={`M${side * 26} ${-111 - bob} Q${kneeX} ${-65 - lift} ${footX} ${-16 - lift}`} fill='none' stroke={pants} strokeWidth={34} strokeLinecap='round'/>
          <g transform={`translate(${footX} ${-lift}) rotate(${stride * side * 9})`}>
            <path d='M-17 -19 H14 Q35 -14 37 -3 Q38 2 32 2 H-17 Q-22 -7 -17 -19 Z' fill='#253341'/>
            <path d='M-17 -1 H33' stroke='#132538' strokeWidth={4} strokeLinecap='round'/>
          </g>
        </g>;
      })}
      <g transform={`translate(0 ${sway * 1.7 - bob}) rotate(${walking * 3} 0 -120)`}>
        {female && <path d='M-57 -265 Q-86 -217 -62 -147 L70 -151 Q79 -209 52 -267 Z' fill={hair}/>}
        <path d={`M-47 -184 Q${-76 + stride * 15} -162 ${bagX} ${bagY - 27}`} fill='none' stroke={shirt} strokeWidth={31} strokeLinecap='round'/>
        <path d={`M${bagX} ${bagY - 34} L${bagX} ${bagY}`} stroke={skin} strokeWidth={22} strokeLinecap='round'/>
        <path d='M-24 -203 Q-62 -203 -70 -172 L-62 -101 Q0 -85 62 -101 L68 -173 Q58 -201 24 -203 Z' fill={shirt}/>
        <path d='M-64 -113 Q0 -104 63 -113 L62 -98 Q0 -88 -62 -98 Z' fill='#000' opacity={0.08}/>
        <path d={`M50 -178 Q78 -170 ${83 - stride * 13} -125`} fill='none' stroke={shirt} strokeWidth={31} strokeLinecap='round'/>
        <path d={`M${83 - stride * 13} -125 L${handX} ${handY}`} fill='none' stroke={skin} strokeWidth={22} strokeLinecap='round'/>
        <ellipse cx={handX + 4} cy={handY - 2} rx={16} ry={12} fill={skin} transform={`rotate(-22 ${handX} ${handY})`}/>
        <path d={`M${handX} ${handY} l-2 -14`} stroke={skin} strokeWidth={9} strokeLinecap='round'/>
        <rect x={-20} y={-225} width={40} height={42} rx={14} fill={skin}/>
        {!owner ? <>
          <path d='M-24 -201 L0 -182 L-15 -158 L-38 -194 Z M24 -201 L0 -182 L15 -158 L38 -194 Z' fill='#edf4f6'/>
          <path d='M0 -182 L9 -170 L5 -162 L13 -117 L0 -106 L-13 -117 L-5 -162 L-9 -170 Z' fill='#54b6aa'/>
          <g transform='translate(-47 -158)'>
            <rect width={31} height={22} rx={4} fill='white'/><rect width={31} height={5} rx={2} fill='#62bdb0'/><circle cx={8} cy={13} r={4} fill='#a6c0cb'/><path d='M15 11 H26 M15 15 H24' stroke='#77929c' strokeWidth={2}/>
          </g>
          <g transform={`translate(${bagX - 26} ${bagY + 4}) rotate(${-5 + stride * 12} 26 -5)`}>
            <rect x={11} y={-13} width={30} height={19} rx={5} fill='none' stroke='#424e5e' strokeWidth={6}/>
            <rect width={82} height={60} rx={8} fill='#344759'/><path d='M0 20 H82' stroke='#53687a' strokeWidth={3}/><rect x={34} y={15} width={14} height={13} rx={3} fill='#e9be70'/>
          </g>
        </> : <>
          <path d='M-29 -193 L-20 -145 H20 L29 -193' fill='none' stroke='#fff' strokeWidth={4} opacity={0.65}/>
          <rect x={-40} y={-160} width={80} height={61} rx={8} fill='#fff' opacity={0.2}/>
          <g transform='translate(0 -132) scale(.68)'><StoreIcon index={index} color='#fff'/></g>
        </>}
        <g transform={`translate(${walking * 6} ${active ? sway * 2.2 : 0}) rotate(${active ? sway * 2 : -2} 0 -240)`}>
          {female && <ellipse cx={-8} cy={-258} rx={65} ry={71} fill={hair}/>}
          <ellipse cx={-47} cy={-247} rx={12} ry={16} fill={skin}/><ellipse cx={53} cy={-247} rx={11} ry={16} fill={skin}/>
          <rect x={-48} y={-303} width={104} height={106} rx={44} fill={skin}/>
          {female ? <>
            <path d='M-50 -237 Q-72 -290 -34 -315 Q7 -345 44 -308 Q66 -292 55 -258 Q31 -267 11 -294 Q-12 -270 -42 -267 Z' fill={hair}/>
            <path d='M-43 -278 Q-64 -244 -43 -207 L-60 -198 Q-84 -249 -53 -292 Z' fill={hair}/><circle cx={-48} cy={-232} r={5} fill='#f3cf7d'/>
          </> : <>
            <path d='M-47 -243 Q-69 -285 -43 -308 Q-21 -327 10 -318 Q42 -326 61 -296 L51 -275 Q29 -272 12 -292 Q-12 -274 -40 -281 Z' fill={hair}/>
            <path d='M-41 -306 Q-58 -312 -48 -326 Q-25 -315 2 -321' fill={hair}/>
          </>}
          <path d={`M-23 -264 Q-13 ${active ? -271 : -268} -3 -264 M22 -264 Q32 ${active ? -271 : -268} 42 -264`} stroke={hair} strokeWidth={4} strokeLinecap='round' fill='none'/>
          {[-11, 32].map((eye) => blink ? <path key={eye} d={`M${eye - 6} -251 h12`} stroke={hair} strokeWidth={3} strokeLinecap='round'/> : <g key={eye}>
            <ellipse cx={eye} cy={-251} rx={7} ry={8} fill='#fffaf2'/><ellipse cx={eye + 2} cy={-250} rx={4} ry={5} fill='#253240'/><circle cx={eye + 3} cy={-252} r={1.5} fill='white'/>
          </g>)}
          <path d='M13 -249 L18 -239 L11 -237' fill='none' stroke='#8e503e' strokeWidth={2.5} strokeLinecap='round' opacity={0.55}/>
          {talk ? <ellipse cx={13} cy={-222} rx={11} ry={mouth / 2 + 1} fill='#733e3d'/> : <path d='M2 -224 Q13 -215 25 -224' fill='none' stroke='#743f3e' strokeWidth={3.2} strokeLinecap='round'/>}
          {owner && index === 1 && <g stroke='#473a38' strokeWidth={3} fill='none'>
            <rect x={-27} y={-262} width={32} height={23} rx={8}/><rect x={17} y={-262} width={32} height={23} rx={8}/><path d='M5 -253 H17'/>
          </g>}
        </g>
      </g>
    </g>
  );
}

function Dialogue({ index, line, local, salesName, opacity }: { index: number; line: number; local: number; salesName: string; opacity: number }) {
  const { fps } = useVideoConfig();
  const store = stores[index];
  const owner = line === 1;
  const appear = spring({ frame: local, fps, config: { damping: 19, stiffness: 155, mass: 0.8 } });
  const fade = interpolate(local, [110, 119], [1, 0], clamp);
  const color = owner ? store.accent : '#274b72';
  const visible = Math.min(1, Math.max(0, appear)) * fade * opacity;
  return <>
    <div data-fm-element='Conversation bubble' data-fm-type='speech-bubble' style={{ position: 'absolute', left: owner ? 405 : 202, top: 112, width: 668, minHeight: 138, padding: '18px 28px 22px', boxSizing: 'border-box', background: '#fff', borderRadius: 25, boxShadow: '0 10px 30px #24344424', opacity: visible, transform: `translateY(${(1 - appear) * 16}px) scale(${0.96 + 0.04 * appear})`, transformOrigin: owner ? '82% 100%' : '18% 100%' }}>
      <div style={{ position: 'absolute', bottom: -13, left: owner ? 515 : 108, width: 30, height: 30, transform: 'rotate(45deg)', background: 'white', borderRadius: 5 }}/>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, color, fontSize: 16, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase' }}>
        <span style={{ height: 9, width: 9, borderRadius: 9, background: color }}/>
        {owner ? store.owner : salesName} · {owner ? 'Store owner' : 'Sales representative'}
      </div>
      <div data-fm-element='Spoken dialogue' data-fm-type='text' style={{ position: 'relative', color: ink, fontSize: 27, fontWeight: 650, lineHeight: 1.28, letterSpacing: -0.45, marginTop: 7 }}>{store.lines[line]}</div>
    </div>
    {line !== 0 && <div data-fm-element='Retail challenge and solution' data-fm-type='object' style={{ position: 'absolute', bottom: 20, left: '50%', transform: `translate(-50%, ${(1 - appear) * 12}px)`, display: 'flex', alignItems: 'center', gap: 16, background: '#fffffffa', boxShadow: '0 8px 22px #2030441c', borderRadius: 18, padding: '12px 23px 12px 13px', opacity: visible, whiteSpace: 'nowrap' }}>
      <div style={{ background: owner ? '#fff0d9' : store.light, color: owner ? '#945916' : store.dark, fontSize: 14, fontWeight: 850, padding: '10px 14px', borderRadius: 10, letterSpacing: 1.2 }}>{owner ? 'CHALLENGE' : 'SOLUTION'}</div>
      <div data-fm-element='Current retail takeaway' data-fm-type='text' style={{ color: ink, fontSize: 23, fontWeight: 750, letterSpacing: -0.4 }}>{owner ? store.challenge : store.solution}</div>
    </div>}
  </>;
}

function Journey({ salesName }: { salesName: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame * 30 / fps;
  const segment = time >= visits[2] ? 2 : time >= visits[1] ? 1 : 0;
  const visitFrame = time - visits[segment];
  const traveling = segment < 2 && visitFrame >= 360;
  const travel = traveling ? visitFrame - 360 : 0;
  const arriving = traveling && travel >= 105;
  const index = arriving ? segment + 1 : segment;
  const line = Math.min(2, Math.floor(visitFrame / 120));
  const local = visitFrame % 120;
  const outside = traveling ? Math.min(ease(travel, 0, 45), 1 - ease(travel, 165, 210)) : 0;
  const inside = 1 - outside;
  const movement = traveling ? range(travel, 45, 165) : 0;
  const path = movement - Math.sin(movement * Math.PI * 2) * 0.085;
  const worldDistance = segment * spacing + path * spacing;
  const trackingOffset = Math.sin(movement * Math.PI) * 242;
  const camera = worldDistance - trackingOffset;
  const walkerX = 325 + trackingOffset;
  const walking = traveling ? Math.min(ease(travel, 5, 25), 1 - ease(travel, 187, 207)) : 0;
  const phase = traveling ? travel * 0.25 + path * Math.PI * 8 : 0;
  const streetOpacity = traveling ? ease(outside, 0.04, 0.64) : 0;
  const roomOpacity = 1 - ease(outside, 0.18, 0.8);
  const streetScale = 1 + inside * 2.8;
  const roomScale = 1 - outside * 0.17;
  const opening = traveling ? Math.max(1 - ease(travel, 30, 49), ease(travel, 161, 180)) : 0;
  const characterScale = 1.04 - outside * 0.25;
  const characterY = 622 - outside * 8 - Math.sin(outside * Math.PI) * 32;
  const ownerOpacity = traveling ? 1 - ease(outside, 0.04, 0.48) : 1;
  const cameraDrift = traveling ? 0 : Math.sin(visitFrame / 360 * Math.PI) * 0.018;
  const store = stores[index];
  const next = stores[Math.min(2, segment + 1)];
  const routeLabel = traveling ? Math.min(ease(travel, 43, 58), 1 - ease(travel, 146, 163)) : 0;
  return <>
    <svg width={1280} height={720} viewBox='0 0 1280 720' style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <rect width={1280} height={720} fill={store.wall}/>
      {traveling && <g opacity={streetOpacity} transform={`translate(325 425) scale(${streetScale}) translate(-325 -425)`}>
        <Street camera={camera} frame={time} doorIndex={index} opening={opening}/>
      </g>}
      {roomOpacity > 0 && <g opacity={roomOpacity} transform={`translate(325 425) scale(${roomScale + cameraDrift}) translate(-325 -425)`}>
        <Interior index={index}/>
      </g>}
      {ownerOpacity > 0 && <g opacity={ownerOpacity}>
        <Person x={935 - outside * 44} y={622 - outside * 26} scale={1.04 - outside * 0.16} owner={true} index={index} active={!traveling && line === 1} local={local}/>
      </g>}
      <Person x={walkerX} y={characterY} scale={characterScale} owner={false} index={index} active={!traveling && line !== 1} local={local} walking={walking} phase={phase}/>
    </svg>
    {!traveling && <Dialogue index={index} line={line} local={local} salesName={salesName} opacity={1}/>}
    {routeLabel > 0 && <div data-fm-element='Next outlet destination' data-fm-type='object' style={{ position: 'absolute', left: '50%', bottom: 23, transform: `translate(-50%, ${(1 - routeLabel) * 16}px)`, opacity: routeLabel, display: 'flex', alignItems: 'center', gap: 16, padding: '11px 22px 11px 12px', background: '#fffffff5', boxShadow: '0 7px 23px #25374832', borderRadius: 35 }}>
      <div style={{ width: 42, height: 42, borderRadius: 25, display: 'grid', placeItems: 'center', background: next.dark }}>
        <svg width={31} height={31} viewBox='-28 -28 56 56'><StoreIcon index={segment + 1} color='white'/></svg>
      </div>
      <div style={{ color: '#748292', fontSize: 14, fontWeight: 800, letterSpacing: 1.6 }}>NEXT STOP</div>
      <div data-fm-element='Next store name' data-fm-type='text' style={{ color: next.dark, fontSize: 23, fontWeight: 800 }}>{next.name}</div>
      <svg width={27} height={22} viewBox='0 0 27 22'><path d='M2 11 H24 M16 3 L24 11 L16 19' stroke={next.accent} strokeWidth={3} strokeLinecap='round' strokeLinejoin='round' fill='none'/></svg>
    </div>}
  </>;
}

export function RetailVisits({ salesName = 'Rahul' }: RetailVisitsProps) {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: '#f5f0df', overflow: 'hidden', fontFamily: font }}>
      {/* flowmotion-narration: Rahul @ f1383 [id:nar-50231295] */}
      <Sequence from={1383} layout="none" name="Narration: Rahul">
        <Audio src={staticFile("narration/Rahul-f1383.mp3")} />
      </Sequence>
      {/* flowmotion-narration: Neha @ f1263 [id:nar-6f6f03c3] */}
      <Sequence from={1263} layout="none" name="Narration: Neha">
        <Audio src={staticFile("narration/Neha-f1263.mp3")} />
      </Sequence>
      {/* flowmotion-narration: Rahul @ f1146 [id:nar-a1195ec2] */}
      <Sequence from={1146} layout="none" name="Narration: Rahul">
        <Audio src={staticFile("narration/Rahul-f1146.mp3")} />
      </Sequence>
      {/* flowmotion-narration: Rahul @ f813 [id:nar-5f96f6fb] */}
      <Sequence from={813} layout="none" name="Narration: Rahul">
        <Audio src={staticFile("narration/Rahul-f813.mp3")} />
      </Sequence>
      {/* flowmotion-narration: Arjun @ f693 [id:nar-548bb1a2] */}
      <Sequence from={693} layout="none" name="Narration: Arjun">
        <Audio src={staticFile("narration/Arjun-f693.mp3")} />
      </Sequence>
      {/* flowmotion-narration: Rahul @ f576 [id:nar-f60956a0] */}
      <Sequence from={576} layout="none" name="Narration: Rahul">
        <Audio src={staticFile("narration/Rahul-f576.mp3")} />
      </Sequence>
      {/* flowmotion-narration: Rahul @ f243 [id:nar-b7760176] */}
      <Sequence from={243} layout="none" name="Narration: Rahul">
        <Audio src={staticFile("narration/Rahul-f243-2.mp3")} />
      </Sequence>
      {/* flowmotion-narration: Priya @ f123 [id:nar-e3044d14] */}
      <Sequence from={123} layout="none" name="Narration: Priya">
        <Audio src={staticFile("narration/Priya-f123-2.mp3")} />
      </Sequence>
      {/* flowmotion-narration: Rahul @ f6 [id:nar-cca7d40a] */}
      <Sequence from={6} layout="none" name="Narration: Rahul">
        <Audio src={staticFile("narration/Rahul-f6-2.mp3")} />
      </Sequence>
      <div style={{ position: 'absolute', width: 1280, height: 720, overflow: 'hidden', transformOrigin: 'top left', transform: `scale(${width / 1280}, ${height / 720})` }}>
        <Journey salesName={salesName}/>
      </div>
    </AbsoluteFill>
  );
}
