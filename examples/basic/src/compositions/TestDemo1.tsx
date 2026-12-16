import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'flowmotion';

export interface TestDemo1Props extends Record<string, unknown> {
  musicVolume?: number;
}

const font = 'Inter, Segoe UI, Arial, sans-serif';
const ink = '#173553';
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const range = (v: number, a: number, b: number) => { const p = clamp((v - a) / (b - a)); return p * p * (3 - 2 * p); };
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const pop = (frame: number, fps: number, delay = 0) => spring({ frame: Math.max(0, frame - delay), fps, config: { damping: 16, stiffness: 175, mass: 0.8 } });

function Definitions() {
  return <defs>
    <linearGradient id='wall' x2='.8' y2='1'><stop stopColor='#FFF9E9'/><stop offset='1' stopColor='#D8E8E8'/></linearGradient>
    <linearGradient id='glass' x2='.3' y2='1'><stop stopColor='#B8DDE9'/><stop offset='.55' stopColor='#F1F9F9'/><stop offset='1' stopColor='#B5CFD1'/></linearGradient>
    <linearGradient id='floor' x2='0' y2='1'><stop stopColor='#C6D0CB'/><stop offset='1' stopColor='#F2E5D6'/></linearGradient>
    <linearGradient id='wood' x2='.3' y2='1'><stop stopColor='#E9C39B'/><stop offset='1' stopColor='#B27E55'/></linearGradient>
    <linearGradient id='porcelain'><stop stopColor='#9EB6C3'/><stop offset='.21' stopColor='#F7FCFD'/><stop offset='.63' stopColor='#FFFFFF'/><stop offset='1' stopColor='#9FB8C6'/></linearGradient>
    <linearGradient id='water'><stop stopColor='#126BA7'/><stop offset='.2' stopColor='#65CDF4'/><stop offset='.46' stopColor='#3BAEE7'/><stop offset='.8' stopColor='#2186C3'/><stop offset='1' stopColor='#10588E'/></linearGradient>
    <linearGradient id='navy'><stop stopColor='#122337'/><stop offset='.2' stopColor='#2B4664'/><stop offset='.47' stopColor='#405F7E'/><stop offset='.8' stopColor='#253D59'/><stop offset='1' stopColor='#102236'/></linearGradient>
    <linearGradient id='yellow' x2='1' y2='.18'><stop stopColor='#925115'/><stop offset='.24' stopColor='#C58420'/><stop offset='.58' stopColor='#E9AC3B'/><stop offset='.82' stopColor='#D59629'/><stop offset='1' stopColor='#A26218'/></linearGradient>
    <linearGradient id='shirt' x2='.5' y2='1'><stop stopColor='#FFFFFF'/><stop offset='1' stopColor='#BAC8CE'/></linearGradient>
    <linearGradient id='pants'><stop stopColor='#1E2D3D'/><stop offset='.5' stopColor='#405063'/><stop offset='1' stopColor='#1C2B3C'/></linearGradient>
    <linearGradient id='blue' x2='.65' y2='1'><stop stopColor='#79D7FF'/><stop offset='.42' stopColor='#378CF5'/><stop offset='1' stopColor='#2456C7'/></linearGradient>
    <linearGradient id='green' x2='.8' y2='1'><stop stopColor='#60DCC0'/><stop offset='1' stopColor='#078876'/></linearGradient>
    <linearGradient id='leaf' x2='.9' y2='1'><stop stopColor='#83C390'/><stop offset='1' stopColor='#246F60'/></linearGradient>
    <radialGradient id='alexSkin' cx='66%' cy='34%' r='72%'><stop stopColor='#FFE4D0'/><stop offset='.37' stopColor='#F3C5AB'/><stop offset='.72' stopColor='#DFA48A'/><stop offset='1' stopColor='#A96857'/></radialGradient>
    <radialGradient id='mayaSkin' cx='64%' cy='31%' r='76%'><stop stopColor='#FFF0DD'/><stop offset='.4' stopColor='#F8D3BA'/><stop offset='.75' stopColor='#E5AC97'/><stop offset='1' stopColor='#B67564'/></radialGradient>
    <linearGradient id='neck' x2='.5' y2='1'><stop stopColor='#945849'/><stop offset='.57' stopColor='#D59880'/><stop offset='1' stopColor='#F2C6AB'/></linearGradient>
    <radialGradient id='hairA' cx='62%' cy='18%' r='85%'><stop stopColor='#9A6A45'/><stop offset='.37' stopColor='#68452F'/><stop offset='.72' stopColor='#442D23'/><stop offset='1' stopColor='#261C1A'/></radialGradient>
    <radialGradient id='hairM' cx='55%' cy='20%' r='80%'><stop stopColor='#C69A67'/><stop offset='.32' stopColor='#986342'/><stop offset='.65' stopColor='#70432D'/><stop offset='1' stopColor='#412B25'/></radialGradient>
    <linearGradient id='hairLock' x2='.7' y2='1'><stop stopColor='#BA8658'/><stop offset='.45' stopColor='#845137'/><stop offset='1' stopColor='#4B2C24'/></linearGradient>
    <radialGradient id='irisA'><stop stopColor='#B1CED0'/><stop offset='.63' stopColor='#648C96'/><stop offset='1' stopColor='#294750'/></radialGradient>
    <radialGradient id='irisM'><stop stopColor='#B1B38A'/><stop offset='.58' stopColor='#738C73'/><stop offset='1' stopColor='#334B42'/></radialGradient>
    <radialGradient id='blush'><stop stopColor='#C85F5C' stopOpacity='.34'/><stop offset='1' stopColor='#C85F5C' stopOpacity='0'/></radialGradient>
    <radialGradient id='faceLight'><stop stopColor='#FFF5DF' stopOpacity='.65'/><stop offset='1' stopColor='#FFF5DF' stopOpacity='0'/></radialGradient>
    <radialGradient id='faceShade'><stop stopColor='#8C493F' stopOpacity='.32'/><stop offset='1' stopColor='#8C493F' stopOpacity='0'/></radialGradient>
    <linearGradient id='lens' x2='.45' y2='1'><stop stopColor='#E0F6FF' stopOpacity='.27'/><stop offset='.42' stopColor='#C5E7EF' stopOpacity='.04'/><stop offset='1' stopColor='#8DB1B9' stopOpacity='.12'/></linearGradient>
    <linearGradient id='frames'><stop stopColor='#2C211E'/><stop offset='.27' stopColor='#75432B'/><stop offset='.46' stopColor='#35251F'/><stop offset='.8' stopColor='#67432D'/><stop offset='1' stopColor='#241B1A'/></linearGradient>
    <linearGradient id='lip' x2='0' y2='1'><stop stopColor='#A85350'/><stop offset='1' stopColor='#D88C80'/></linearGradient>
    <radialGradient id='light'><stop stopColor='#FFF3C9' stopOpacity='.72'/><stop offset='1' stopColor='#FFF3C9' stopOpacity='0'/></radialGradient>
    <filter id='shadow' x='-50%' y='-60%' width='210%' height='240%'><feDropShadow dx='0' dy='9' stdDeviation='11' floodColor='#17364B' floodOpacity='.18'/></filter>
    <filter id='smallShadow' x='-60%' y='-60%' width='230%' height='240%'><feDropShadow dx='0' dy='4' stdDeviation='4' floodColor='#183B52' floodOpacity='.22'/></filter>
    <filter id='soft'><feGaussianBlur stdDeviation='2.5'/></filter>
    <filter id='skinSoft' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='1.3'/></filter>
    <pattern id='knit' width='5' height='7' patternUnits='userSpaceOnUse'><path d='M1 -1 Q4 3 1 6 M3 1 Q6 5 3 8' fill='none' stroke='#FFF0C9' strokeWidth='.6' opacity='.23'/></pattern>
    <pattern id='fabric' width='4' height='4' patternUnits='userSpaceOnUse'><path d='M0 0 L4 4 M-2 2 L2 6 M2 -2 L6 2' stroke='#B1C8DC' strokeWidth='.5' opacity='.12'/></pattern>
  </defs>;
}

function Plant({ x, y, scale }: { x: number; y: number; scale: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cy='5' rx='76' ry='13' fill='#315B51' opacity='.14'/>
    {[-64, -38, -15, 12, 35, 62].map((a, i) => <g key={a} transform={`translate(0 -62) rotate(${a}) scale(${.85 + i % 3 * .13})`}><path d='M0 0 Q-10 -70 0 -149' fill='none' stroke='#3B866A' strokeWidth='5'/><path d='M0 -50 C-54 -91 -36 -150 5 -175 C39 -138 43 -88 0 -50Z' fill='url(#leaf)'/><path d='M0 -53 Q-4 -109 5 -169' fill='none' stroke='#C5E8A8' strokeWidth='2' opacity='.5'/></g>)}
    <path d='M-53 -77 L-43 -12 Q0 13 43 -12 L53 -77Z' fill='url(#porcelain)'/><ellipse cy='-76' rx='53' ry='13' fill='#D8E1D6'/><ellipse cy='-76' rx='43' ry='8' fill='#71624F'/>
  </g>;
}

function Office({ frame }: { frame: number }) {
  return <g data-fm-element='Daylit modern office' data-fm-type='background'>
    <rect x='-400' y='-220' width='2100' height='1150' fill='url(#wall)'/>
    <rect x='-180' y='-100' width='1650' height='650' fill='url(#glass)'/>
    <g filter='url(#soft)' opacity='.5'>{Array.from({ length: 13 }, (_, i) => <g key={i} transform={`translate(${i * 118 - 85} ${120 + i * 79 % 167})`}><rect width='95' height='325' rx='4' fill={i % 2 ? '#AFCDDA' : '#C2D8DE'}/>{Array.from({ length: 6 }, (_, j) => <path key={j} d={`M12 ${18 + j * 28} h69`} stroke='#E7F4F5' strokeWidth='9' strokeDasharray='13 8'/>)}</g>)}</g>
    <path d='M-50 -70 H280 L35 513 H-200Z M695 -80 H945 L690 530 H440Z M1100 -80 H1190 L920 530 H830Z' fill='white' opacity='.29'/>
    <rect x='-150' y='371' width='1600' height='161' fill='#E2ECE8' opacity='.73'/>
    <g opacity='.72' filter='url(#soft)'>{[115, 480, 1050].map((x, i) => <g key={x} transform={`translate(${x} ${389 + i % 2 * 15})`}><rect x='-107' y='20' width='266' height='16' rx='5' fill='url(#wood)'/><path d='M-88 36 V145 M135 36 V145' stroke='#708F93' strokeWidth='10'/><rect x='-55' y='-72' width='130' height='78' rx='7' fill='#455D6B'/><rect x='-48' y='-65' width='116' height='63' rx='4' fill='#94C4D2'/><path d='M10 5 V20 M-13 19 H33' stroke='#577689' strokeWidth='7'/><rect x='-65' y='47' width='101' height='69' rx='19' fill='#688F91'/><path d='M-15 117 V147' stroke='#5F818B' strokeWidth='9'/></g>)}</g>
    {[-30, 206, 466, 795, 1076, 1320].map(x => <g key={x}><rect x={x} y='-90' width='14' height='633' fill='#8AADB2'/><rect x={x + 2} y='-90' width='5' height='633' fill='#E9F4F1'/></g>)}
    <path d='M-100 136 H1400 M-100 525 H1400' stroke='#9DB9BD' strokeWidth='10'/><path d='M-100 140 H1400' stroke='white' strokeWidth='4'/>
    <rect x='-200' y='530' width='1750' height='450' fill='url(#floor)'/>
    {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i * 180 - 80} 532 L${i * 290 - 520} 900`} stroke='#AEBEB6' strokeWidth='2' opacity='.24'/>)}
    <path d='M-100 603 H1430 M-100 712 H1430' stroke='#BFCCC3' strokeWidth='2' opacity='.43'/><path d='M-50 540 H270 L675 730 H335Z M755 540 H1040 L1420 730 H1110Z' fill='#FFF7DA' opacity='.55'/>
    <rect x='-120' y='-100' width='210' height='632' fill='#E1CEB5'/><rect x='1195' y='-100' width='210' height='632' fill='#E5D6BC'/>
    {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${1204 + i * 16} -80 V530`} stroke='#C9AA89' strokeWidth='5' opacity='.65'/>)}
    <g transform='translate(1102 117)'><path d='M0 -130 V0' stroke='#647F87' strokeWidth='4'/><path d='M-47 33 Q-43 -10 0 -9 Q43 -10 47 33Z' fill='#E7A950'/><ellipse cy='33' rx='47' ry='8' fill='#FFF5CD'/></g>
    <Plant x={88} y={646} scale={1.15}/><Plant x={1203} y={627} scale={.95}/><ellipse cx='140' cy='40' rx='530' ry='480' fill='url(#light)'/>
    {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={90 + i * 151 % 1070 + Math.sin(frame / 75 + i) * 8} cy={140 + i * 77 % 350 + Math.cos(frame / 65 + i) * 8} r={1.3 + i % 3} fill='white' opacity='.45'/>)}
  </g>;
}

function Cooler({ frame }: { frame: number }) {
  return <g transform='translate(640 0)' data-fm-element='Blue water cooler' data-fm-type='object'>
    <ellipse cy='652' rx='119' ry='20' fill='#233F51' opacity='.13' filter='url(#soft)'/>
    <rect x='-79' y='337' width='158' height='309' rx='25' fill='url(#porcelain)' filter='url(#shadow)'/><rect x='-65' y='372' width='130' height='134' rx='17' fill='#A6BBC7'/><rect x='-59' y='379' width='118' height='120' rx='14' fill='#D4E4EB'/><rect x='-70' y='489' width='140' height='17' rx='8' fill='#7694A7'/><path d='M-55 495 H55' stroke='#CAD8DE' strokeWidth='5' strokeDasharray='4 5'/><rect x='-59' y='526' width='118' height='93' rx='11' fill='#F2F8F8' opacity='.68'/>
    {[0, 1, 2].map(i => <rect key={i} x='-27' y={576 + i * 8} width='54' height='3' rx='2' fill='#AAC2CA'/>)}
    <rect x='-71' y='318' width='142' height='36' rx='13' fill='url(#porcelain)'/><path d='M-29 323 V305 Q-66 294 -66 261 V195 Q-66 169 -35 165 H35 Q66 169 66 195 V261 Q66 294 29 305 V323Z' fill='url(#water)' stroke='#359BD1' strokeWidth='3'/><ellipse cy='181' rx='59' ry='13' fill='#9BE2F9' opacity='.72'/><path d={`M-62 215 Q-34 ${207 + Math.sin(frame / 9) * 3} 0 215 T62 215 V265 Q55 291 24 297 H-24 Q-55 291 -62 265Z`} fill='#137CCA' opacity='.38'/>
    {[203, 248, 270].map(y => <rect key={y} x='-68' y={y} width='136' height='9' rx='4.5' fill='#9BDFF7' opacity='.55'/>)}
    <path d='M-42 190 Q-52 220 -45 256' stroke='#E0F8FF' strokeWidth='10' strokeLinecap='round' opacity='.62' fill='none'/>
    {Array.from({ length: 9 }, (_, i) => { const p = (frame * (.012 + i % 3 * .002) + i * .153) % 1; return <circle key={i} cx={-30 + i * 17 % 65 + Math.sin(frame / 12 + i) * 5} cy={290 - p * 87} r={2 + i % 4 * 1.2} fill='#B8F0FF' stroke='#E0FCFF' opacity={Math.sin(p * Math.PI) * .8}/>; })}
    {[-36, 36].map((x, i) => <g key={x} transform={`translate(${x} 393)`}><rect x='-16' y='-9' width='32' height='17' rx='5' fill={i ? '#E58D78' : '#297FC8'}/><path d='M0 6 V20 H-9' fill='none' stroke='#69879B' strokeWidth='9' strokeLinecap='round'/></g>)}
    {frame < 43 && <path d={`M-45 414 Q${-45 + Math.sin(frame) * 1.5} 433 -45 451`} fill='none' stroke='#6BCAF6' strokeWidth='5' strokeLinecap='round' opacity={1 - range(frame, 35, 43)}/>}
    <circle cy='353' r='5' fill='#15B8AC'/>
  </g>;
}

function Cup({ x, y, angle }: { x: number; y: number; angle: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`} data-fm-element='Alex paper cup' data-fm-type='object'><path d='M-24 -25 L-18 26 Q0 31 18 26 L24 -25Z' fill='url(#porcelain)' stroke='#D0E0E4' strokeWidth='1.5'/><path d='M-22 -7 Q0 -1 22 -7 L20 13 Q0 20 -20 13Z' fill='#3A9A9F'/><ellipse cy='-25' rx='26' ry='6' fill='#FCFFFF' stroke='#D9E5EA' strokeWidth='2'/><ellipse cy='-25' rx='21' ry='4' fill='#A4CBD9'/><path d='M0 -3 Q-10 7 0 10 Q10 7 0 -3' fill='white'/></g>;
}

function Spectacles() {
  return <g data-fm-element='Maya — tortoiseshell spectacles' data-fm-type='object' strokeLinejoin='round' strokeLinecap='round'>
    <path d='M-52 -9 L-76 -18 L-82 -9 M51 -9 L63 -17' fill='none' stroke='#392B25' strokeWidth='3.4'/>
    <path d='M-51 -9 C-46 -16 -17 -17 -7 -10 C-5 -4 -6 10 -13 15 C-23 21 -42 19 -47 11 C-51 5 -53 -3 -51 -9Z M6 -10 C13 -16 39 -16 48 -10 C51 -3 48 10 43 14 C34 21 15 19 10 12 C6 7 5 -3 6 -10Z' fill='none' stroke='#733F32' strokeWidth='4' opacity='.22' transform='translate(0 2.5)' filter='url(#skinSoft)'/>
    <path d='M-51 -9 C-46 -16 -17 -17 -7 -10 C-5 -4 -6 10 -13 15 C-23 21 -42 19 -47 11 C-51 5 -53 -3 -51 -9Z M6 -10 C13 -16 39 -16 48 -10 C51 -3 48 10 43 14 C34 21 15 19 10 12 C6 7 5 -3 6 -10Z' fill='url(#lens)' stroke='url(#frames)' strokeWidth='2.8'/>
    <path d='M-7 -5 Q0 -10 6 -5' fill='none' stroke='#4A3226' strokeWidth='3'/>
    <path d='M-48 -8 Q-36 -15 -12 -10 M10 -10 Q28 -15 44 -9' stroke='#AB8060' strokeWidth='.8' fill='none' opacity='.82'/>
    <path d='M-45 -7 L-36 -10 L-44 5Z M12 -8 L22 -10 L13 5Z' fill='white' opacity='.29'/>
    <path d='M-38 14 Q-28 17 -18 14 M18 14 Q29 17 39 13' fill='none' stroke='white' strokeWidth='.65' opacity='.64'/>
    <rect x='-54' y='-10' width='6' height='5' rx='1.4' fill='#493128'/><rect x='46' y='-10' width='6' height='5' rx='1.4' fill='#493128'/><circle cx='-51' cy='-7.5' r='1' fill='#C9AF85'/><circle cx='49' cy='-7.5' r='1' fill='#C9AF85'/>
  </g>;
}

function Eye({ maya, side, blink, brow, gaze }: { maya: boolean; side: number; blink: number; brow: number; gaze: number }) {
  const x = side === -1 ? -27 : 26;
  const width = side === -1 ? 1 : .91;
  return <g transform={`translate(${x} 0) scale(${width} 1)`}>
    <ellipse cy='-1' rx='23' ry='17' fill='url(#faceShade)' opacity='.66'/>
    <path d='M-17 -4 Q-4 -15 13 -7' fill='none' stroke='#9C6256' strokeWidth='1.1' opacity='.45'/>
    <g transform={`scale(1 ${blink})`}>
      <path d='M-15 0 Q-5 -9 6 -6 Q12 -5 15 0 Q4 7 -7 5 Q-12 4 -15 0Z' fill='#F7F2E9'/>
      <ellipse cx={gaze} cy='-.6' rx='6.2' ry='6.1' fill={maya ? 'url(#irisM)' : 'url(#irisA)'}/>
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${gaze} -3.4 V-5.2`} transform={`rotate(${i * 30} ${gaze} 0)`} stroke='#D6E3C8' strokeWidth='.45' opacity='.43'/>)}
      <circle cx={gaze} cy='-.6' r='3.1' fill='#172126'/><circle cx={gaze + 1.8} cy='-3.2' r='1.8' fill='white'/><circle cx={gaze - 2} cy='1.5' r='.6' fill='#EEF6FF'/>
      <path d='M-15 0 Q-5 -9 6 -6 Q12 -5 15 0' fill='none' stroke={maya ? '#422B29' : '#654033'} strokeWidth={maya ? 2.2 : 1.7} strokeLinecap='round'/>
      <path d='M-14 1 Q0 10 14 1' fill='none' stroke='#9D6057' strokeWidth='.8' opacity='.65'/>
      {maya && <path d='M-14 0 l-3 -3 M-11 -3 l-2 -3 M11 -3 l3 -3' fill='none' stroke='#4C332E' strokeWidth='1' strokeLinecap='round'/>}
    </g>
    <path d='M-13 7 Q1 12 12 6' fill='none' stroke='#B67E6B' strokeWidth='.85' opacity='.34'/>
    <g transform={`translate(0 ${-brow})`}>
      <path d={side < 0 ? 'M-20 -16 Q-9 -24 3 -21 L17 -17 Q18 -14 14 -14 Q-5 -20 -20 -15Z' : 'M-16 -17 Q-3 -22 7 -21 Q15 -20 19 -15 Q7 -19 -15 -14Z'} fill={maya ? '#79503A' : '#563B2B'} opacity='.96'/>
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${-15 + i * 3.6} ${-16 - Math.sin(i / 8 * Math.PI) * 3} l3 -2.4`} stroke={maya ? '#A36E4B' : '#866047'} strokeWidth='.6' opacity='.7'/>)}
    </g>
  </g>;
}

function Hair({ maya }: { maya: boolean }) {
  return maya ? <g>
    <path d='M-72 19 C-87 -4 -88 -65 -64 -91 C-46 -111 -15 -117 12 -109 C45 -110 74 -89 77 -57 Q87 -22 67 5 Q67 -41 39 -60 Q17 -73 2 -83 Q-14 -58 -43 -44 Q-63 -31 -65 15Z' fill='url(#hairM)'/>
    <path d='M0 -91 C-13 -61 -53 -56 -62 -23 C-68 2 -55 31 -62 54 Q-70 76 -64 105 C-91 76 -85 44 -82 17 C-86 -26 -83 -65 -56 -85 Q-28 -106 0 -91Z' fill='url(#hairLock)'/>
    <path d='M5 -91 Q54 -101 71 -61 Q83 -27 67 9 Q73 -24 58 -42 Q43 -60 24 -66Z' fill='url(#hairLock)'/>
    <path d='M2 -90 Q-1 -81 -8 -73' fill='none' stroke='#E7BA91' strokeWidth='2' opacity='.7'/>
    {Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${-2 - i * 1.8} ${-93 - Math.sin(i * .25) * 6} C${-18 - i * 2.2} ${-66 - i * 1.2} ${-68 - i * .9} ${-56 + i * 1.3} ${-65 - Math.sin(i) * 6} ${-15 + i * 5.2}`} fill='none' stroke={i % 3 === 0 ? '#E4B77D' : i % 3 === 1 ? '#4D3024' : '#A8734B'} strokeWidth={i % 4 === 0 ? 1.4 : .7} opacity={.25 + i % 4 * .08} strokeLinecap='round'/>)}
    {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${4 + i * 2.5} ${-91 - Math.sin(i * .3) * 7} Q${64 + i * .7} ${-83 + i * 2} ${66 + Math.sin(i) * 6} ${-18 + i * 2}`} stroke={i % 2 ? '#573322' : '#EDBB7F'} strokeWidth='.9' opacity='.35' fill='none'/>)}
    <path d='M-65 19 Q-57 51 -70 89 M-74 -12 Q-78 47 -70 58 M65 -36 Q78 13 67 28' stroke='#DAA675' strokeWidth='1.2' opacity='.44' fill='none'/>
  </g> : <g>
    <path d='M-70 21 Q-78 -5 -76 -37 Q-84 -66 -65 -87 Q-61 -102 -39 -105 Q-19 -121 5 -111 Q42 -117 61 -99 Q82 -91 81 -70 Q88 -61 76 -48 Q67 -37 50 -43 Q23 -56 -7 -58 Q-32 -57 -47 -44 L-56 -17 L-58 13 L-64 22Z' fill='url(#hairA)'/>
    <path d='M-70 -52 Q-48 -83 -19 -78 Q19 -78 50 -90 Q28 -64 -1 -64 Q-44 -65 -59 -28Z' fill='#8C5D3B' opacity='.48'/>
    <path d='M-47 -87 Q-4 -125 42 -96 Q14 -102 -6 -89 Q-27 -80 -47 -87Z' fill='#AB7B51' opacity='.32'/>
    {Array.from({ length: 24 }, (_, i) => <path key={i} d={`M${-69 + i * 2.8} ${-35 - i * 1.9} Q${-54 + i * 3} ${-82 - Math.sin(i * .21) * 24} ${-3 + i * 3.2} ${-85 - Math.sin(i * .19) * 14}`} fill='none' stroke={i % 3 === 0 ? '#C69766' : i % 3 === 1 ? '#39271D' : '#BD8855'} strokeWidth={i % 5 === 0 ? 1.3 : .65} opacity={.19 + i % 4 * .06} strokeLinecap='round'/>)}
    {Array.from({ length: 11 }, (_, i) => <path key={i} d={`M${-73 + i * 1.4} ${-42 + i * 2} Q${-74 + i * 1.2} -24 ${-65 + i * .65} ${8 + i * .8}`} fill='none' stroke='#B28A67' strokeWidth='.7' opacity='.35'/>)}
    <path d='M-48 -48 Q-20 -71 16 -56 Q56 -40 72 -49' stroke='#3B271D' opacity='.45' strokeWidth='2' fill='none'/>
  </g>;
}

function Face({ maya, frame, talk, nod, tilt, question, turn, sip }: { maya: boolean; frame: number; talk: number; nod: number; tilt: number; question: boolean; turn: number; sip: number }) {
  const skin = maya ? 'url(#mayaSkin)' : 'url(#alexSkin)';
  const blinkPhase = (frame + (maya ? 43 : 0)) % 123;
  const blink = Math.max(.06, Math.min(1, Math.abs(blinkPhase - 57) / 3.2));
  const gaze = 2.1 + .6 * Math.sin(frame / 37) - 1.4 * sip;
  const offset = 5 + 8 * turn;
  const jaw = talk * 2.2;
  return <g transform={`translate(0 ${nod}) rotate(${tilt} 0 62)`}>
    <ellipse cx='-5' cy='-14' rx='74' ry='91' fill={maya ? 'url(#hairM)' : 'url(#hairA)'}/>
    <path d='M-57 -10 C-75 -25 -85 -5 -75 16 Q-71 35 -59 33 Q-50 29 -52 17Z' fill={skin}/><path d='M-64 2 Q-76 -13 -74 6 Q-72 18 -65 21 Q-71 5 -63 9Z' fill='#B67768' opacity='.52'/><path d='M-70 -4 Q-81 6 -69 23' stroke='#F2C2A8' strokeWidth='2.6' fill='none'/>
    <ellipse cx='64' cy='9' rx='10' ry='20' fill={skin}/>
    <path d={maya ? `M-61 -40 C-55 -76 -26 -93 13 -86 Q61 -81 66 -40 L65 7 Q65 30 53 48 Q40 ${70 + jaw} 23 ${76 + jaw} Q7 ${83 + jaw} -10 ${76 + jaw} Q-33 68 -49 45 Q-62 24 -63 1Z` : `M-62 -41 C-55 -78 -19 -88 16 -82 Q61 -78 67 -41 L68 5 Q69 27 58 49 L42 ${68 + jaw} Q26 ${79 + jaw} 7 ${80 + jaw} Q-20 ${79 + jaw} -40 61 L-53 45 Q-64 26 -64 1Z`} fill={skin}/>
    <ellipse cx='28' cy='-36' rx='45' ry='38' fill='url(#faceLight)' opacity='.55'/><ellipse cx='-43' cy='23' rx='25' ry='42' fill='url(#faceShade)' opacity='.46'/>
    <path d='M-52 14 Q-44 50 -12 69 Q-49 58 -56 25Z' fill='#955948' opacity='.11' filter='url(#skinSoft)'/>
    {!maya && <g opacity='.28'><path d={`M-53 27 Q-37 45 -19 46 Q-6 34 12 37 Q34 36 45 43 Q58 37 65 20 Q65 46 43 ${65 + jaw} Q21 ${82 + jaw} -6 ${77 + jaw} Q-42 66 -53 27Z`} fill='#735849' opacity='.5'/>{Array.from({ length: 75 }, (_, i) => { const a = (i * 137.5) * Math.PI / 180; const x = 6 + Math.cos(a) * (26 + i % 18); const y = 42 + Math.sin(a) * 16 + i % 13; return y < 49 && Math.abs(x - 9) < 22 ? null : <path key={i} d={`M${x} ${y} l.5 1.1`} stroke='#67493B' strokeWidth='.75' strokeLinecap='round'/>; })}</g>}
    <g transform={`translate(${offset} 0)`}>
      <ellipse cx='-32' cy='23' rx='27' ry='19' fill='url(#blush)' opacity={maya ? .9 : .55}/><ellipse cx='31' cy='22' rx='21' ry='17' fill='url(#blush)' opacity={maya ? .9 : .55}/>
      <ellipse cx='-28' cy='17' rx='17' ry='7' fill='url(#faceLight)' opacity='.36'/><ellipse cx='29' cy='15' rx='15' ry='8' fill='url(#faceLight)' opacity='.45'/>
      <Eye maya={maya} side={-1} blink={blink} gaze={gaze} brow={(question ? 3.4 : 0) + talk * 1.6}/><Eye maya={maya} side={1} blink={blink} gaze={gaze} brow={(question ? 1 : 0) + talk * 1.3}/>
      <path d='M0 -10 Q-4 4 -5 17 Q-10 24 -5 28 Q1 31 10 28 L13 23 Q5 22 5 6Z' fill='#C18370' opacity='.21' filter='url(#skinSoft)'/>
      <path d='M3 -9 Q4 7 10 17 Q16 22 10 26 Q6 29 2 27' fill='none' stroke='#B67965' strokeWidth='1.3' strokeLinecap='round' opacity='.76'/>
      <path d='M-7 24 Q-4 29 1 27 M7 27 Q11 24 14 25' fill='none' stroke='#A56053' strokeWidth='1.35' strokeLinecap='round'/><ellipse cx='6' cy='19' rx='6' ry='4' fill='url(#faceLight)'/><path d='M-1 -4 Q-1 10 3 16' fill='none' stroke='#FFF2D6' strokeWidth='2.5' opacity='.38' filter='url(#skinSoft)'/>
      <path d='M0 30 L-2 37 M6 30 L7 37' stroke='#B97D6B' strokeWidth='.9' opacity='.35' fill='none'/>
      <path d={`M-19 42 Q-9 40 -3 38 Q1 37 4 39 Q10 36 14 39 L23 40 Q15 ${46 + talk * 5} 3 ${47 + talk * 6} Q-10 ${47 + talk * 5} -19 42Z`} fill={maya ? 'url(#lip)' : '#B96E61'}/>
      <path d={`M-18 42 Q-2 45 22 40 Q13 ${43 + talk * 11} 3 ${43 + talk * 12} Q-10 ${44 + talk * 9} -18 42Z`} fill='#63352F'/>
      {talk > .18 && <path d={`M-13 42 Q2 45 18 41 Q7 ${43 + talk * 4} -9 ${43 + talk * 3}Z`} fill='#FAF5E8'/>}
      <path d={`M-16 43 Q3 ${51 + talk * 10} 21 41 Q12 ${52 + talk * 8} 1 ${52 + talk * 8} Q-10 ${50 + talk * 6} -16 43Z`} fill={maya ? '#D88D82' : '#CE8D7B'}/><path d={`M-6 ${47 + talk * 7} Q2 ${50 + talk * 8} 10 ${47 + talk * 7}`} stroke='#F9C3AA' strokeWidth='1.1' strokeLinecap='round' opacity='.75' fill='none'/>
      <path d='M-23 39 Q-24 43 -21 46 M25 38 Q27 40 25 44' fill='none' stroke='#AA6557' strokeWidth='1' opacity='.42'/><ellipse cx='4' cy={58 + jaw} rx='19' ry='5' fill='url(#faceShade)' opacity='.5'/><ellipse cx='7' cy={66 + jaw} rx='19' ry='9' fill='url(#faceLight)' opacity='.36'/>
      {maya && <Spectacles/>}
    </g>
    <Hair maya={maya}/>
    {maya && <g><circle cx='-65' cy='27' r='4.5' fill='#A57840'/><circle cx='-65' cy='27' r='3.4' fill='#FFF4D7'/><circle cx='-64' cy='26' r='1.5' fill='white'/></g>}
  </g>;
}

function Hand({ maya, x, y, gesture, angle }: { maya: boolean; x: number; y: number; gesture: number; angle: number }) {
  const skin = maya ? 'url(#mayaSkin)' : 'url(#alexSkin)';
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <path d='M-14 14 Q-22 -2 -15 -18 Q-7 -25 8 -21 Q19 -17 17 0 Q15 14 10 22 L-9 23Z' fill={skin}/>
    {[-1.5, -.5, .5, 1.5].map((v, i) => <g key={i} transform={`translate(${v * 7.6} -13) rotate(${v * gesture * 6})`}><rect x='-4.3' y={-13 - gesture * (i === 1 ? 22 : i === 3 ? 13 : 18)} width='8.6' height={23 + gesture * (i === 1 ? 22 : i === 3 ? 13 : 18)} rx='4.3' fill={skin}/><path d='M-2 -8 H2' stroke='#A86856' opacity='.3' strokeWidth='.7'/></g>)}
    <path d='M-12 7 Q-27 -3 -24 -15 Q-23 -19 -19 -17 L-10 -9 L-2 -5Z' fill={skin}/><path d='M-13 4 Q-4 -4 8 -5' fill='none' stroke='#B57963' opacity='.27' strokeWidth='1'/>
  </g>;
}

function Person({ maya, frame, scene, t }: { maya: boolean; frame: number; scene: number; t: number }) {
  const starts = [0, 150, 304, 450, 647, 804];
  const ends = [137, 294, 437, 605, 790, 976];
  const local = frame - starts[scene];
  const speaking = scene % 2 === (maya ? 1 : 0) && local >= 0 && frame < ends[scene];
  const envelope = speaking ? range(local, 0, 5) * (1 - range(frame, ends[scene] - 7, ends[scene])) : 0;
  const walk = maya && scene === 0 ? 1 - range(t, 0, 58) : 0;
  const exit = scene === 5 ? range(t, 65, 181) : 0;
  const step = Math.sin(frame * .23) * (walk + exit);
  const x = (maya ? 930 : 350) + (maya ? 252 * walk + 150 * exit : -150 * exit);
  const y = (maya ? 287 : 273) + Math.sin(frame / 24 + (maya ? 1.2 : 0)) * 1.6 - Math.abs(step) * 6 - exit * 18;
  const size = (maya ? .98 : 1.02) - exit * .17;
  const skin = maya ? 'url(#mayaSkin)' : 'url(#alexSkin)';
  const sleeve = maya ? 'url(#yellow)' : 'url(#navy)';
  const turn = !maya && scene === 0 ? range(t, 17, 59) : 1;
  const question = !maya && (scene === 0 || scene === 2 || scene === 4);
  const nod = maya && (scene === 3 || scene === 4 || scene === 5) ? Math.sin(t * .16) * Math.max(0, 1 - t / 110) * 3.8 : 0;
  const tilt = (question ? -3.8 * Math.sin(Math.PI * clamp(t / 145)) : 0) + nod + envelope * Math.sin(local * .08) * 1.35;
  const gesture = envelope * range(local, 5, 30) * (1 - range(local, 95, 135));
  const sip = !maya && scene === 4 ? range(t, 1, 17) * (1 - range(t, 28, 47)) : 0;
  const fill = !maya && scene === 0 ? 1 - range(t, 38, 76) : 0;
  const cupX = mix(mix(121, 240, fill), 39, sip);
  const cupY = mix(mix(164, 193, fill), 69, sip);
  const talk = envelope * (.16 + .54 * Math.abs(Math.sin(local * .48)) + .26 * Math.abs(Math.sin(local * .21))) * (1 - sip);
  const palmX = maya ? 107 + gesture * 49 : -113 - gesture * 25;
  const palmY = 289 - gesture * (maya ? 127 : 93) + Math.sin(frame / 13) * 2;
  const torso = maya ? 'M-33 86 Q-73 93 -95 114 Q-110 138 -98 191 Q-85 242 -88 282 L-96 334 Q-68 353 0 354 Q62 354 91 334 L83 284 Q79 251 93 192 Q104 130 85 113 Q67 98 31 86Z' : 'M-37 84 Q-90 93 -111 113 Q-128 134 -117 192 L-107 313 L-110 344 Q-50 358 0 354 Q68 359 111 342 L105 307 L112 178 Q117 128 99 111 Q73 93 36 84Z';
  return <g transform={`translate(${x} ${y}) scale(${maya ? -size : size} ${size})`} data-fm-element={maya ? 'Maya — fair complexion, chestnut hair and spectacles' : 'Alex — fair complexion, brown hair and navy overshirt'} data-fm-type='character'>
    <ellipse cy='501' rx='126' ry='18' fill='#314A55' opacity='.14' filter='url(#soft)'/>
    {[-1, 1].map(side => <g key={side} transform={`translate(${side * 43} 326) rotate(${side * step * 13})`}><path d='M-43 -16 Q0 -28 43 -16 L39 124 L31 245 L-28 245 L-41 128Z' fill='url(#pants)'/><path d='M-27 12 L-24 123 L-20 221 M25 6 L29 108' fill='none' stroke='#738296' strokeWidth='2' opacity='.25'/><path d='M-25 126 Q-4 137 24 127' stroke='#152638' strokeWidth='3' opacity='.28' fill='none'/></g>)}
    {maya && <g><path d='M-73 -53 Q-97 -9 -87 49 Q-80 96 -108 143 Q-80 178 -34 152 L34 141 Q85 159 87 112 Q75 67 78 10 Q82 -48 61 -74Z' fill='url(#hairM)'/>{Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${-78 + i * 12} -13 Q${-86 + i * 12} 49 ${-78 + i * 12} 89 T${-89 + i * 12} 145`} stroke={i % 2 ? '#CD9968' : '#412B25'} strokeWidth='1.4' opacity='.22' fill='none'/>)}</g>}
    {maya && <g><path d='M-79 127 Q-123 164 -112 247 L-121 311' stroke={sleeve} strokeWidth='50' strokeLinecap='round' fill='none'/><path d='M-102 282 L-106 310' stroke='#B8791E' strokeWidth='36' strokeLinecap='round'/><Hand maya={maya} x={-120} y={331} angle={183} gesture={.1}/></g>}
    <path d={torso} fill={sleeve} filter='url(#smallShadow)'/><path d={torso} fill={maya ? 'url(#knit)' : 'url(#fabric)'}/>
    <path d='M-90 143 Q-98 228 -82 297 M73 151 Q91 211 77 290' stroke='#FFFFFF' strokeWidth='6' opacity='.055' fill='none' strokeLinecap='round'/>
    <path d='M-27 51 L-30 95 Q-8 123 3 125 Q22 117 33 95 L28 50Z' fill='url(#neck)'/><path d='M-26 66 Q2 92 29 65 L29 82 Q1 102 -27 80Z' fill='#844C40' opacity='.22'/>
    {maya ? <g>
      <path d='M-42 94 Q1 147 43 94' fill='none' stroke='#9D6018' strokeWidth='17' strokeLinecap='round'/><path d='M-41 91 Q0 140 42 91' fill='none' stroke='#D89A32' strokeWidth='14' strokeLinecap='round'/><path d='M-42 89 Q0 138 42 89' fill='none' stroke='#F4C667' strokeWidth='2.2'/>
      {Array.from({ length: 17 }, (_, i) => <path key={i} d={`M${-40 + i * 5} ${93 + Math.sin(i / 16 * Math.PI) * 23} l${(i - 8) * .3} 8`} stroke='#A86C1C' strokeWidth='1.1' opacity='.5'/>)}
      <path d='M-86 320 Q-3 343 85 320 L91 338 Q3 362 -95 338Z' fill='#B8781F' opacity='.72'/><path d='M-78 191 Q-55 192 -32 208 M47 220 Q73 208 83 184 M-79 297 Q-23 320 35 302' fill='none' stroke='#8D511C' strokeWidth='3' opacity='.12'/>
      <path d='M-31 110 Q-17 157 4 171 Q28 147 32 111' fill='none' stroke='#EED399' strokeWidth='1.15' opacity='.9'/><circle cx='4' cy='171' r='4' fill='#F1DFA8' stroke='#A57C3F' strokeWidth='1'/>
    </g> : <g>
      <path d='M-32 89 Q2 127 34 89 L54 350 L-42 350Z' fill='url(#shirt)'/><path d='M-27 96 Q1 130 29 96' fill='none' stroke='#A9BBC1' strokeWidth='5'/><path d='M-23 129 L-33 327 M22 135 L30 336' stroke='#B0BFC6' opacity='.4' fill='none' strokeWidth='2'/>
      <path d='M-35 84 L-72 112 L-47 164 L-8 122Z M36 84 L72 111 L48 162 L8 122Z' fill='#395674' stroke='#203B57' strokeWidth='1.5'/><path d='M-34 88 L-65 113 L-46 155 M36 88 L65 112 L47 155' fill='none' stroke='#8FA6B7' strokeWidth='1' opacity='.5'/>
      <path d='M-43 153 L-43 345 M49 151 L55 345' fill='none' stroke='#162D44' strokeWidth='2.5' opacity='.65'/><path d='M-38 153 L-37 345 M55 155 L61 344' fill='none' stroke='#93A9BD' strokeDasharray='2 3' strokeWidth='.85' opacity='.5'/>
      {[181, 225, 269, 313].map(v => <g key={v}><circle cx='61' cy={v} r='4.1' fill='#13293D'/><circle cx='60' cy={v - 1} r='3.2' fill='#7990A2'/><circle cx='59' cy={v - 2} r='.8' fill='#DDE7EB'/></g>)}
      <path d='M-95 173 H-51 V217 L-72 225 L-94 217Z' fill='#294965' stroke='#617B91' strokeWidth='1'/><path d='M-95 173 H-51 L-54 186 L-74 191 L-94 185Z' fill='#365672'/><circle cx='-73' cy='184' r='2.7' fill='#AAB8BE'/>
      <path d='M-99 255 Q-73 273 -57 268 M67 278 Q84 268 101 269 M-98 325 Q-68 333 -48 329' stroke='#101F32' strokeWidth='3' opacity='.22' fill='none'/>
    </g>}
    <Face maya={maya} frame={frame} talk={talk} nod={nod * .7} tilt={tilt} question={question} turn={turn} sip={sip}/>
    <g>
      <path d={`M${maya ? 79 : -94} 135 Q${maya ? 113 : -126} 165 ${maya ? 116 : -124} 221 Q${maya ? 122 : -131} ${247 - gesture * 21} ${palmX} ${palmY}`} fill='none' stroke={sleeve} strokeWidth={maya ? 49 : 55} strokeLinecap='round'/>
      <path d={`M${maya ? 74 : -91} 133 Q${maya ? 103 : -117} 169 ${maya ? 106 : -116} 216 Q${maya ? 113 : -120} ${238 - gesture * 18} ${palmX - 4} ${palmY - 4}`} fill='none' stroke='white' strokeWidth='6' opacity='.07' strokeLinecap='round'/>
      <path d={`M${palmX - 16} ${palmY - 6} l31 2`} stroke={maya ? '#AF6F1D' : '#1C354E'} strokeWidth='12' strokeLinecap='round'/>
      <Hand maya={maya} x={palmX} y={palmY + (1 - gesture) * 20} gesture={gesture} angle={mix(175, maya ? 58 : -45, gesture)}/>
    </g>
    {!maya && <g>
      <path d={`M88 135 Q${130 + fill * 31} ${185 + fill * 22} ${119 + fill * 27} ${238 - sip * 26} Q${131 + fill * 41} ${224 - sip * 29} ${cupX - 23} ${cupY + 11}`} fill='none' stroke={sleeve} strokeWidth='52' strokeLinecap='round'/>
      <path d={`M86 132 Q${121 + fill * 31} 192 ${112 + fill * 27} ${230 - sip * 26} Q${124 + fill * 41} ${216 - sip * 29} ${cupX - 24} ${cupY + 5}`} fill='none' stroke='#7692AA' strokeWidth='6' opacity='.23' strokeLinecap='round'/>
      <ellipse cx={cupX - 20} cy={cupY + 8} rx='20' ry='20' fill={skin}/><Cup x={cupX} y={cupY} angle={-sip * 25}/>
      <g transform={`translate(${cupX} ${cupY}) rotate(${-sip * 25})`}>{[0, 1, 2, 3].map(i => <g key={i}><rect x='-30' y={-10 + i * 8} width={i === 3 ? 17 : 23 + (i === 1 ? 3 : 0)} height='8.5' rx='4.2' fill={skin}/><path d={`M-23 ${-4 + i * 8} h4`} stroke='#B97863' strokeWidth='.7' opacity='.48'/></g>)}<path d='M-27 -8 Q-19 -25 -8 -18 Q-5 -13 -12 -10 L-20 -3Z' fill={skin}/></g>
    </g>}
  </g>;
}

type IconName = 'mail' | 'calendar' | 'invite' | 'chat' | 'robot' | 'list' | 'gear' | 'document' | 'check' | 'human';
function Icon({ name, x = 0, y = 0, scale = 1, rotation = 0 }: { name: IconName; x?: number; y?: number; scale?: number; rotation?: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}>
    {name === 'mail' && <g><rect x='-38' y='-25' width='76' height='54' rx='10' fill='url(#blue)'/><path d='M-34 -19 L0 5 L34 -19' stroke='#EAF8FF' strokeWidth='6' strokeLinejoin='round' strokeLinecap='round' fill='none'/><path d='M-33 23 L-10 3 M33 23 L10 3' stroke='#C3E6FF' strokeWidth='4' fill='none'/></g>}
    {name === 'calendar' && <g><rect x='-33' y='-30' width='66' height='65' rx='10' fill='#E5F6FF' stroke='#4383D0' strokeWidth='3'/><path d='M-33 -13 V-22 Q-33 -30 -24 -30 H24 Q33 -30 33 -22 V-13Z' fill='url(#blue)'/><path d='M-17 -35 V-23 M17 -35 V-23' stroke='#163D61' strokeWidth='6' strokeLinecap='round'/>{[-17, 0, 17].map(a => <g key={a}><rect x={a - 4} y='-3' width='8' height='8' rx='2' fill='#4B83C5'/><rect x={a - 4} y='13' width='8' height='8' rx='2' fill={a === 0 ? '#098F83' : '#4B83C5'}/></g>)}</g>}
    {name === 'invite' && <g><rect x='-35' y='-29' width='70' height='58' rx='12' fill='url(#green)'/><circle cx='-7' cy='-9' r='9' fill='white'/><path d='M-23 15 Q-21 1 -7 1 Q7 1 10 15Z' fill='white'/><path d='M20 -5 V9 M13 2 H27' stroke='white' strokeWidth='5' strokeLinecap='round'/></g>}
    {name === 'chat' && <g><path d='M-40 -19 Q-40 -33 -24 -33 H24 Q40 -33 40 -17 V10 Q40 25 24 25 H-7 L-28 39 L-25 25 Q-40 25 -40 10Z' fill='url(#blue)'/>{[-16, 0, 16].map(a => <circle key={a} cx={a} cy='-3' r='5' fill='white'/>)}</g>}
    {name === 'robot' && <g><path d='M0 -23 V-36' stroke='#2860AD' strokeWidth='5'/><circle cy='-38' r='6' fill='#32D3BE'/><rect x='-41' y='-8' width='82' height='26' rx='9' fill='#2866C3'/><rect x='-35' y='-26' width='70' height='58' rx='19' fill='url(#porcelain)' stroke='#6899D2' strokeWidth='2'/><rect x='-27' y='-16' width='54' height='35' rx='13' fill='#153856'/><ellipse cx='-12' cy='-1' rx='4.5' ry='7' fill='#6AF7E1'/><ellipse cx='12' cy='-1' rx='4.5' ry='7' fill='#6AF7E1'/><path d='M-7 10 Q0 15 7 10' fill='none' stroke='#9EFFF1' strokeWidth='2.5' strokeLinecap='round'/></g>}
    {name === 'list' && <g><rect x='-28' y='-34' width='56' height='68' rx='9' fill='white' stroke='#8DB8D7' strokeWidth='3'/><rect x='-13' y='-39' width='26' height='12' rx='5' fill='#4189D7'/>{[-15, 1, 17].map(a => <g key={a}><path d={`M-19 ${a} l4 4 l7 -8`} fill='none' stroke='#098F83' strokeWidth='4' strokeLinecap='round'/><path d={`M0 ${a} h17`} stroke='#63859C' strokeWidth='4' strokeLinecap='round'/></g>)}</g>}
    {name === 'gear' && <g>{Array.from({ length: 8 }, (_, i) => <rect key={i} x='-6' y='-35' width='12' height='22' rx='3' fill='#1AADA3' transform={`rotate(${i * 45})`}/>)}<circle r='27' fill='url(#green)'/><circle r='11' fill='white'/></g>}
    {name === 'document' && <g><path d='M-24 -34 H8 L26 -16 V34 H-24Z' fill='#FFF9E9' stroke='#DB982E' strokeWidth='3' strokeLinejoin='round'/><path d='M8 -34 V-16 H26' fill='#FFE2A0' stroke='#DB982E' strokeWidth='3'/><path d='M-13 -4 H13 M-13 7 H13 M-13 18 H5' stroke='#D69530' strokeWidth='4' strokeLinecap='round'/></g>}
    {name === 'check' && <g><circle r='28' fill='url(#green)' stroke='white' strokeWidth='3'/><path d='M-13 0 L-4 10 L14 -10' stroke='white' strokeWidth='6' fill='none' strokeLinecap='round' strokeLinejoin='round'/></g>}
    {name === 'human' && <g><circle cy='-14' r='16' fill='url(#blue)'/><path d='M-33 31 Q-32 3 0 3 Q32 3 33 31Z' fill='url(#blue)'/></g>}
  </g>;
}

function Speech({ scene, t, fps }: { scene: number; t: number; fps: number }) {
  const copy = ["Hey Maya. AI Agents. What's the hype?", 'AI agents can take action', 'Read emails → Schedule meetings?', 'Plan → Act → Follow up', 'Where do humans fit in?'];
  const x = [362, 867, 404, 892, 361][scene];
  const w = [620, 460, 585, 446, 458][scene];
  const k = pop(t, fps, 3);
  const out = 1 - range(t, 137, 149);
  const maya = scene % 2 === 1;
  return <g transform={`translate(${x} ${78 - 12 * (1 - out)}) scale(${Math.max(.001, k * (.96 + out * .04))})`} opacity={out * clamp(k * 2)} data-fm-element={`Speech bubble — ${maya ? 'Maya' : 'Alex'}`} data-fm-type='speech-bubble'>
    <g filter='url(#shadow)'><path d={`M${-w / 2 + 30} -48 H${w / 2 - 30} Q${w / 2} -48 ${w / 2} -18 V18 Q${w / 2} 48 ${w / 2 - 30} 48 H22 L${maya ? 18 : -13} 66 L-21 48 H${-w / 2 + 30} 48 Q${-w / 2} 48 ${-w / 2} 18 V-18 Q${-w / 2} -48 ${-w / 2 + 30} -48Z`} fill='white'/></g>
    <circle cx={-w / 2 + 29} cy='-23' r='5' fill={maya ? '#EBA62E' : '#398CF2'}/><text x={-w / 2 + 42} y='-17' fontFamily={font} fontSize='15' fontWeight='800' letterSpacing='2' fill={maya ? '#B27112' : '#2567B9'}>{maya ? 'MAYA' : 'ALEX'}</text>
    <text y='22' textAnchor='middle' fontFamily={font} fontSize={scene === 2 ? 29 : 30} fontWeight='750' fill={ink} data-fm-type='text' data-fm-element='Approved dialogue text'>{copy[scene]}</text>
  </g>;
}

function AssistantGraphic({ t, fps }: { t: number; fps: number }) {
  const start = pop(t, fps, 10);
  const morph = range(t, 76, 90);
  const k = pop(t, fps, 78);
  return <g transform={`translate(414 ${318 + Math.sin(t / 14) * 5}) scale(${Math.max(.001, start)})`} opacity={1 - range(t, 137, 149)} data-fm-type='object' data-fm-element='Chat becomes an AI assistant'>
    <circle r='111' fill='#E2F5FF' opacity='.72' filter='url(#shadow)'/><circle r='110' fill='none' stroke='white' strokeWidth='3'/><circle r='90' fill='white' opacity='.82'/>
    <g opacity={1 - morph} transform={`scale(${1 - morph * .65}) rotate(${-morph * 24})`} filter='url(#smallShadow)'><Icon name='chat' scale={1.65}/></g>
    <g opacity={clamp(k * 2)} transform={`scale(${Math.max(.001, k)})`} filter='url(#smallShadow)'><Icon name='robot' scale={1.75}/><g transform={`translate(-103 ${-63 + Math.sin(t / 9) * 5})`}><circle r='45' fill='white'/><Icon name='list' scale={.87} rotation={-9}/></g><g transform={`translate(103 ${57 + Math.cos(t / 10) * 5})`}><circle r='44' fill='white'/><Icon name='gear' scale={.88} rotation={t * 1.3}/></g></g>
  </g>;
}

function ExampleGraphic({ t, fps }: { t: number; fps: number }) {
  const icons: IconName[] = ['mail', 'calendar', 'invite'];
  const delays = [27, 66, 98];
  return <g transform='translate(856 304)' opacity={1 - range(t, 137, 149)} data-fm-type='object' data-fm-element='Email to calendar to invitation'>
    {[0, 1].map(i => <path key={i} d={`M${-146 + i * 146} 0 h${146 * range(t, delays[i] + 12, delays[i + 1] + 3)}`} stroke='#147F9C' strokeWidth='5' strokeDasharray='2 12' strokeLinecap='round'/>)}
    {icons.map((name, i) => { const k = pop(t, fps, delays[i]); return <g key={name} transform={`translate(${(i - 1) * 146} ${Math.sin(t / 13 + i) * 4 - (1 - k) * 23}) scale(${Math.max(.001, k)})`} opacity={clamp(k * 2)} filter='url(#shadow)'><rect x='-55' y='-55' width='110' height='110' rx='29' fill='white'/><Icon name={name} scale={1.05}/>{i === 2 && <Icon name='check' x={39} y={-40} scale={.56}/>}</g>; })}
  </g>;
}

function Workflow({ t, fps, leaving = false }: { t: number; fps: number; leaving?: boolean }) {
  const end = leaving ? 1 - range(t, 0, 18) : 1;
  const time = leaving ? 149 : t;
  const k = pop(time, fps, 7) * end;
  const stages: IconName[] = ['mail', 'calendar', 'mail'];
  return <g transform={`translate(640 329) scale(${Math.max(.001, k)})`} opacity={end * clamp(k * 2)} data-fm-type='object' data-fm-element='Automated workflow panel'>
    <rect x='-177' y='-86' width='354' height='172' rx='30' fill='#F5FEFF' fillOpacity='.95' stroke='white' strokeWidth='3' filter='url(#shadow)'/><path d='M-120 3 H120' fill='none' stroke='#9FD9D5' strokeWidth='5' strokeDasharray='3 8' strokeLinecap='round'/>
    {stages.map((name, i) => { const x = (i - 1) * 112; const delay = 14 + i * 35; const p = pop(time, fps, delay); const check = pop(time, fps, delay + 24); return <g key={i} transform={`translate(${x} 0)`}><rect x='-42' y='-43' width='84' height='86' rx='19' fill='#D8EEEF'/><g transform={`translate(${-35 * (1 - p)} ${-14 * (1 - p)}) scale(${Math.max(.001, p)})`} opacity={clamp(p * 2)} filter='url(#smallShadow)'><rect x='-40' y='-43' width='80' height='83' rx='18' fill='white'/><Icon name={name} scale={.77}/>{i === 2 && <path d='M-8 5 L0 13 L14 -4' fill='none' stroke='white' strokeWidth='4' strokeLinecap='round'/>}</g><Icon name='check' x={28} y={-35} scale={Math.max(.001, check * .58)}/></g>; })}
    {[0, 1].map(i => { const q = range(time, 36 + i * 35, 54 + i * 35); return <g key={i}><path d={`M${-63 + 112 * i} -5 l7 7 l-7 7`} stroke='#098F83' strokeWidth='4' strokeLinecap='round' strokeLinejoin='round' fill='none'/><g transform={`translate(${-112 + 112 * i + 112 * q} ${-36 * Math.sin(q * Math.PI)})`} opacity={Math.sin(q * Math.PI)}><rect x='-16' y='-12' width='32' height='24' rx='5' fill='#42C7B3'/><path d='M-9 -4 H9 M-9 3 H4' stroke='white' strokeWidth='3'/></g></g>; })}
    <rect x='-125' y='59' width='250' height='5' rx='2.5' fill='#CDE6E8'/><rect x='-125' y='59' width={250 * range(time, 16, 116)} height='5' rx='2.5' fill='#1CB6A4'/>
  </g>;
}

function Approval({ scene, t, fps }: { scene: number; t: number; fps: number }) {
  const complete = scene === 5;
  const appear = complete ? 1 : pop(t, fps, 42);
  const check = complete ? pop(t, fps, 9) : 0;
  const out = complete ? 1 - range(t, 40, 61) : 1;
  return <g transform={`translate(640 338) scale(${Math.max(.001, appear * (.8 + .2 * out))})`} opacity={out * clamp(appear * 2)} data-fm-type='object' data-fm-element='Human review and approval card'>
    <rect x='-161' y='-102' width='322' height='204' rx='28' fill='white' stroke={check > .5 ? '#5BCEB6' : '#F0B552'} strokeWidth='3' filter='url(#shadow)'/><rect x='-136' y='-78' width='272' height='88' rx='15' fill='#FFF5E0'/><Icon name='document' x={-89} y={-34} scale={.86}/><path d='M-45 -52 H102 M-45 -34 H79 M-45 -16 H49' stroke='#CDA56C' strokeWidth='7' strokeLinecap='round' opacity='.7'/>
    <rect x='-136' y='32' width='122' height='47' rx='13' fill='#FFF4DB' stroke='#E7AD4D' strokeWidth='2'/><rect x='0' y='32' width='136' height='47' rx='13' fill={check > .5 ? '#087D70' : '#159F90'}/><text x='-75' y='63' fontSize='20' fill='#925B10' fontWeight='750' textAnchor='middle' fontFamily={font}>Review</text><text x='68' y='63' fontSize='20' fill='white' fontWeight='750' textAnchor='middle' fontFamily={font}>Approve</text><g transform={`translate(125 -72) scale(${Math.max(.001, check * 1.35)})`} filter='url(#smallShadow)'><Icon name='check'/></g>
  </g>;
}

function Conclusion({ t, fps }: { t: number; fps: number }) {
  const p = pop(t, fps, 59);
  const fade = range(t, 59, 72);
  return <g opacity={fade} data-fm-element='Closing takeaway' data-fm-type='text'>
    <rect width='1280' height='720' fill='#EAF8F6' opacity='.78'/>
    <g transform={`translate(640 ${352 + (1 - p) * 34}) scale(${.94 + .06 * p})`}><g filter='url(#shadow)'><rect x='-104' y='-174' width='208' height='112' rx='56' fill='white'/><Icon name='human' x={-49} y={-117} scale={.92}/><path d='M-10 -117 H10 M0 -127 V-107' stroke='#139F91' strokeWidth='5' strokeLinecap='round'/><Icon name='robot' x={51} y={-117} scale={.95}/></g><text textAnchor='middle' y='35' fontFamily={font} fontSize='72' fontWeight='850' letterSpacing='-2.8' fill={ink}>Automate the routine.</text><text textAnchor='middle' y='119' fontFamily={font} fontSize='72' fontWeight='850' letterSpacing='-2.8' fill='#087E74'>Keep humans in control.</text><rect x={-65 * range(t, 70, 92)} y='157' width={130 * range(t, 70, 92)} height='7' rx='3.5' fill='#E8A334'/></g>
  </g>;
}

type SoundKind = 'music' | 'pop' | 'water';
const sounds: Partial<Record<SoundKind, string>> = {};
function audioSource(kind: SoundKind) {
  const cached = sounds[kind];
  if (cached) return cached;
  const rate = 16000;
  const count = Math.floor(rate * (kind === 'music' ? 8 : kind === 'water' ? 1.45 : .25));
  const bytes = new Uint8Array(44 + count * 2);
  const view = new DataView(bytes.buffer);
  const str = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i); };
  const u16 = (offset: number, value: number) => view.setUint16(offset, value, true);
  const u32 = (offset: number, value: number) => view.setUint32(offset, value, true);
  str(0, 'RIFF'); u32(4, 36 + count * 2); str(8, 'WAVE'); str(12, 'fmt '); u32(16, 16); u16(20, 1); u16(22, 1); u32(24, rate); u32(28, rate * 2); u16(32, 2); u16(34, 16); str(36, 'data'); u32(40, count * 2);
  const chords = [[146.83, 220, 277.18, 329.63], [123.47, 185, 220, 293.66], [98, 146.83, 185, 246.94], [110, 164.81, 220, 277.18]];
  const tau = Math.PI * 2;
  const note = (hz: number, t: number, decay: number) => t < 0 ? 0 : Math.sin(tau * hz * t) * Math.min(1, t * 55) * Math.exp(-decay * t);
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    let v = 0;
    if (kind === 'music') {
      const c = chords[Math.floor(t / 2) % 4];
      const local = t % 2;
      const gate = Math.min(1, (2 - local) * 10);
      for (let j = 0; j < 4; j++) v += note(c[j], local - j * .035, 1.5) * .12 * gate;
      const seq = [2, 3, 1, 3, 2, 1, 3, 2, 1, 3, 2, 3, 2, 3, 1, 2];
      v += note(c[seq[Math.floor(t * 2) % 16]] * 2, t % .5, 7.5) * .105 * Math.min(1, (.5 - t % .5) * 40);
      v += note(c[0] / 2, t % 1, 3.6) * .17 * Math.min(1, (1 - t % 1) * 30);
    } else if (kind === 'pop') {
      v = Math.sin(tau * (410 * t + 800 * t * t)) * Math.exp(-20 * t) * Math.min(1, t * 180) * .65;
    } else {
      for (let j = 0; j < 7; j++) { const d = t - j * .19; if (d > 0) v += Math.sin(tau * ((320 + j % 3 * 85) * d + 580 * d * d)) * Math.exp(-21 * d) * Math.min(1, d * 150) * .3; }
    }
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const source = 'data:audio/wav;base64,' + btoa(binary);
  sounds[kind] = source;
  return source;
}

export function TestDemo1({ musicVolume = .13 }: TestDemo1Props) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const scene = Math.min(5, Math.floor(frame / 150));
  const t = frame - scene * 150;
  const close = scene === 1 || scene === 2;
  const zoom = scene === 0 ? .93 + .095 * range(t, 0, 149) : close ? 1.28 + .032 * range(t, 0, 149) : scene === 3 ? 1.015 : scene === 4 ? 1.015 + .027 * range(t, 0, 149) : 1.042 - .14 * range(t, 0, 145);
  const offset = scene === 1 ? -141 : scene === 2 ? 141 : 0;
  const centerY = close ? 381 : 350;
  const blur = scene === 5 ? 9 * range(t, 51, 78) : 0;
  const bed = interpolate(frame, [0, 24, durationInFrames - 73, durationInFrames - 1], [0, musicVolume, musicVolume, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ background: '#E5F0ED', fontFamily: font, overflow: 'hidden' }} data-fm-element='Water Cooler Talk: The Rise of AI Agents' data-fm-type='background'>
    {/* flowmotion-narration: Maya @ f804 [id:nar-bb3cdf75] */}
    <Sequence from={804} layout='none' name='Narration: Maya'><Audio src={staticFile('narration/Maya-f804.mp3')}/></Sequence>
    {/* flowmotion-narration: Alex @ f647 [id:nar-05a9a2a7] */}
    <Sequence from={647} layout='none' name='Narration: Alex'><Audio src={staticFile('narration/Alex-f647.mp3')}/></Sequence>
    {/* flowmotion-narration: Maya @ f450 [id:nar-61084766] */}
    <Sequence from={450} layout='none' name='Narration: Maya'><Audio src={staticFile('narration/Maya-f450.mp3')}/></Sequence>
    {/* flowmotion-narration: Alex @ f304 [id:nar-282d2a44] */}
    <Sequence from={304} layout='none' name='Narration: Alex'><Audio src={staticFile('narration/Alex-f304.mp3')}/></Sequence>
    {/* flowmotion-narration: Maya @ f150 [id:nar-b8bbc574] */}
    <Sequence from={150} layout='none' name='Narration: Maya'><Audio src={staticFile('narration/Maya-f150.mp3')}/></Sequence>
    {/* flowmotion-narration: Alex @ f0 [id:nar-f0e446fa] */}
    <Sequence from={0} layout='none' name='Narration: Alex'><Audio src={staticFile('narration/Alex-f0.mp3')}/></Sequence>
    <svg viewBox='0 0 1280 720' width='100%' height='100%' xmlns='http://www.w3.org/2000/svg' style={{ position: 'absolute', inset: 0 }}>
      <title>Water Cooler Talk: The Rise of AI Agents</title>
      <Definitions/>
      <g style={{ filter: blur > 0 ? `blur(${blur}px)` : undefined }}>
        <g transform={`translate(${640 + offset} ${centerY}) scale(${zoom}) translate(-640 -340)`}>
          <Office frame={frame}/><Cooler frame={frame}/>
          <Person maya={false} frame={frame} scene={scene} t={t}/>
          <Person maya={true} frame={frame} scene={scene} t={t}/>
        </g>
      </g>
      {scene === 1 && <AssistantGraphic t={t} fps={fps}/>}
      {scene === 2 && <ExampleGraphic t={t} fps={fps}/>}
      {scene === 3 && <Workflow t={t} fps={fps}/>}
      {scene === 4 && t < 19 && <Workflow t={t} fps={fps} leaving/>}
      {(scene === 4 || scene === 5) && <Approval scene={scene} t={t} fps={fps}/>}
      {scene < 5 && <Speech scene={scene} t={t} fps={fps}/>}
      {scene === 5 && t >= 59 && <Conclusion t={t} fps={fps}/>}
    </svg>
    <Audio src={audioSource('music')} loop volume={bed}/>
    <Sequence from={0} durationInFrames={44}><Audio src={audioSource('water')} volume={.24}/></Sequence>
    {[228, 327, 366, 398, 492, 527, 642, 759].map(start => <Sequence key={start} from={start} durationInFrames={9}><Audio src={audioSource('pop')} volume={start === 228 ? .23 : .11}/></Sequence>)}
    <Sequence from={568} durationInFrames={32}><Audio src={staticFile('chime.wav')} volume={.13}/></Sequence>
    <Sequence from={837} durationInFrames={63}><Audio src={staticFile('chime.wav')} volume={(localFrame: number) => .17 * (1 - range(localFrame, 33, 62))}/></Sequence>
  </AbsoluteFill>;
}
