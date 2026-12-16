import { useLayoutEffect, useRef, useState } from 'react';
import { Img, staticFile } from 'flowmotion';

const worker = staticFile('uploads/pngtree-3d-construction-worker-character-holding-spirit-level-with-hard-hat-png-image_20012783.webp');

export interface MaxFaceProps extends Record<string, unknown> {
  frame: number;
  fps: number;
  glassesOffsetX?: number;
  glassesOffsetY?: number;
  mouthOffsetX?: number;
  mouthOffsetY?: number;
  glassesScale?: number;
  mouthScale?: number;
}

type Viseme = 'rest' | 'A' | 'E' | 'O' | 'U' | 'M' | 'F' | 'S' | 'L';
type Cue = [number, Viseme];

// Frame positions are relative to the existing Max narration tracks at 30 fps.
const speech: { start: number; end: number; cues: Cue[] }[] = [
  { start: 0, end: 175, cues: [
    [0,'rest'],[3,'E'],[9,'A'],[15,'rest'],[19,'S'],[22,'E'],[30,'M'],[36,'rest'],
    [42,'M'],[45,'E'],[49,'F'],[52,'O'],[58,'U'],[62,'E'],[66,'A'],[71,'S'],[74,'U'],[78,'O'],[84,'S'],[88,'rest'],
    [94,'L'],[98,'E'],[103,'S'],[108,'E'],[113,'A'],[119,'O'],[124,'S'],[128,'A'],[133,'F'],[137,'E'],[142,'E'],[148,'A'],[154,'rest']
  ] },
  { start: 175, end: 332, cues: [
    [0,'rest'],[3,'U'],[6,'E'],[11,'A'],[15,'M'],[18,'O'],[24,'M'],[27,'E'],[32,'L'],[35,'E'],[40,'F'],[43,'E'],[48,'A'],[52,'S'],
    [56,'A'],[62,'S'],[65,'A'],[71,'S'],[75,'U'],[79,'E'],[84,'M'],[87,'O'],[92,'E'],[96,'S'],[100,'A'],[104,'E'],[108,'S'],
    [112,'F'],[115,'O'],[121,'E'],[125,'O'],[130,'M'],[133,'E'],[138,'S'],[143,'rest']
  ] },
  { start: 332, end: 502, cues: [
    [0,'rest'],[3,'U'],[9,'S'],[13,'E'],[17,'A'],[24,'S'],[27,'A'],[34,'M'],[37,'O'],[42,'E'],[47,'S'],[51,'A'],[55,'U'],
    [60,'A'],[66,'S'],[70,'A'],[74,'E'],[79,'S'],[83,'A'],[89,'S'],[94,'A'],[99,'S'],[103,'F'],[108,'L'],[112,'A'],[118,'E'],
    [123,'S'],[127,'E'],[132,'M'],[135,'E'],[142,'S'],[149,'rest']
  ] },
  { start: 502, end: 669, cues: [
    [0,'rest'],[3,'U'],[7,'E'],[13,'A'],[19,'F'],[22,'E'],[27,'S'],[30,'E'],[35,'M'],[38,'E'],[43,'L'],[46,'E'],[50,'E'],
    [54,'O'],[61,'E'],[66,'S'],[69,'O'],[74,'E'],[79,'U'],[84,'E'],[88,'M'],[91,'E'],[95,'O'],[100,'M'],[103,'E'],[108,'A'],
    [113,'S'],[117,'A'],[121,'S'],[125,'E'],[130,'U'],[134,'M'],[137,'O'],[142,'E'],[147,'S'],[150,'E'],[155,'rest']
  ] },
  { start: 669, end: 841, cues: [
    [0,'rest'],[3,'S'],[6,'U'],[12,'S'],[16,'L'],[20,'A'],[25,'F'],[29,'S'],[33,'U'],[39,'E'],[43,'S'],[47,'U'],[51,'O'],[56,'A'],[63,'S'],[68,'rest'],
    [74,'A'],[78,'S'],[81,'U'],[85,'E'],[90,'M'],[93,'O'],[98,'E'],[103,'S'],[107,'E'],[111,'F'],[115,'S'],[119,'A'],[124,'F'],[128,'E'],[132,'M'],[135,'U'],[143,'S'],[149,'rest']
  ] },
  { start: 841, end: 1053, cues: [
    [0,'rest'],[3,'S'],[6,'E'],[12,'S'],[16,'O'],[22,'M'],[25,'E'],[31,'M'],[34,'E'],[40,'M'],[43,'E'],[50,'M'],[53,'E'],[57,'F'],[60,'O'],
    [66,'E'],[70,'F'],[73,'E'],[78,'E'],[82,'S'],[86,'E'],[91,'F'],[95,'S'],[100,'rest'],[108,'U'],[112,'O'],[119,'S'],[123,'A'],[130,'F'],[135,'rest'],
    [142,'A'],[147,'S'],[151,'O'],[158,'O'],[165,'M'],[169,'S'],[173,'A'],[181,'F'],[186,'rest']
  ] }
];

// Width, opening, rounding, teeth visibility, smile and tongue visibility.
const shapes: Record<Viseme, number[]> = {
  rest: [1,.10,0,.48,.93,0],
  A: [1.02,1,.08,.85,.42,.65],
  E: [1.12,.49,0,1,.84,.20],
  O: [.76,.86,.92,.28,.12,.30],
  U: [.61,.46,1,.08,.05,.08],
  M: [.92,.015,.06,0,.54,0],
  F: [.96,.25,.08,.86,.45,0],
  S: [1.03,.27,.02,.98,.56,.04],
  L: [.98,.53,.12,.90,.48,.91]
};

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

function speechPose(frame: number) {
  const line = speech.find(s => frame >= s.start && frame < s.end);
  if (!line) return shapes.rest;
  const f = frame - line.start;
  const next = line.cues.findIndex(c => c[0] > f);
  if (next < 1) return shapes.rest;
  const a = line.cues[next - 1];
  const b = line.cues[next];
  const p = smooth((f - a[0]) / (b[0] - a[0]));
  return shapes[a[1]].map((v,i) => v + (shapes[b[1]][i] - v) * p);
}

type Landmarks = { x: number; eyes: number; mouthX: number; mouthY: number; span: number; smileWidth: number };
const defaults: Landmarks = { x: 187, eyes: 64.5, mouthX: 187, mouthY: 81.5, span: 53, smileWidth: 19 };

// Measure the uploaded raster in its original 360-unit character coordinate space.
// The constrained search keeps dark hair, the hard hat and plaid shirt out of the face anchors.
function measureFace(image: HTMLImageElement): Landmarks {
  const canvas = document.createElement('canvas');
  canvas.width = 360; canvas.height = 360;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !image.naturalWidth) return defaults;
  const k = Math.min(360 / image.naturalWidth, 360 / image.naturalHeight);
  const w = image.naturalWidth * k, h = image.naturalHeight * k;
  ctx.drawImage(image, (360-w)/2, (360-h)/2, w, h);
  const data = ctx.getImageData(0,0,360,360).data;
  const pixel = (x:number,y:number) => {
    const i = (Math.round(y)*360 + Math.round(x))*4;
    return [data[i],data[i+1],data[i+2],data[i+3]];
  };
  const dark = (x:number,y:number) => {
    const [r,g,b,a] = pixel(x,y);
    return a < 150 ? 0 : clamp((126 - (r*.28 + g*.52 + b*.20))/85);
  };
  const light = (x:number,y:number) => {
    const [r,g,b,a] = pixel(x,y);
    return a < 150 ? 0 : clamp((Math.min(r,g,b)-136)/93) * clamp(1-(Math.max(r,g,b)-Math.min(r,g,b))/90);
  };
  let best = -1, bestX = defaults.x, bestY = defaults.eyes, bestD = 10;
  for (let y=52;y<=72;y++) for (let x=177;x<=196;x++) for (let d=7;d<=15;d++) {
    const l=x-d, r=x+d;
    let score = 0;
    for (const e of [l,r]) {
      score += dark(e,y)*1.5 + dark(e,y+1)*.8 + dark(e+1,y)*.6;
      score += (light(e-3,y)+light(e+3,y)+light(e-2,y+1)+light(e+2,y+1))*.68;
      score += (1-dark(e,y+5))*.35;
    }
    score -= dark(x,y)*.7 + Math.abs(x-187)*.055 + Math.abs(y-64)*.055 + Math.abs(d-10)*.10;
    if (score>best) {best=score;bestX=x;bestY=y;bestD=d;}
  }
  if (best < 3.9) { bestX=defaults.x;bestY=defaults.eyes;bestD=10; }
  let mx=bestX,my=bestY+17,whiteScore=0,teethWidth=16;
  for (let y=Math.round(bestY+10);y<=Math.min(bestY+25,94);y++) {
    for (let x=Math.round(bestX-5);x<=bestX+5;x++) {
      let score=0,count=0;
      for(let dx=-9;dx<=9;dx++) {
        const value = Math.max(light(x+dx,y),light(x+dx,y+1));
        score+=value*(1-Math.abs(dx)*.025);
        if(value>.25) count++;
      }
      score += dark(x,y+3)*1.3 + dark(x,y-3)*.7 - Math.abs(x-bestX)*.25 - Math.abs(y-bestY-17)*.16;
      if (score>whiteScore) {whiteScore=score;mx=x;my=y+1.5;teethWidth=count+4;}
    }
  }
  if(whiteScore<3.8) {mx=bestX;my=bestY+17;teethWidth=18;}
  return { x:bestX,eyes:bestY,mouthX:mx,mouthY:my,span:clamp(bestD*4.45+9,47,59),smileWidth:clamp(teethWidth,16,23) };
}

export function MaxFace({ frame, fps, glassesOffsetX=0, glassesOffsetY=0, mouthOffsetX=0, mouthOffsetY=0, glassesScale=1, mouthScale=1 }: MaxFaceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [face,setFace] = useState<Landmarks>(defaults);
  useLayoutEffect(() => {
    const image = ref.current?.querySelector('img');
    if (!image) return;
    const read = () => {
      try { setFace(measureFace(image)); } catch { setFace(defaults); }
    };
    if (image.complete && image.naturalWidth) read();
    else image.addEventListener('load',read);
    return () => image.removeEventListener('load',read);
  },[]);
  const f = frame * 30 / fps;
  const [width,open,round,teeth,smile,tongue] = speechPose(f);
  const gx = face.x + glassesOffsetX;
  const gy = face.eyes + glassesOffsetY;
  const s = face.span / 54 * glassesScale;
  const mx = face.mouthX + mouthOffsetX;
  const my = face.mouthY + mouthOffsetY;
  const ms = face.smileWidth / 19 * mouthScale;
  const half = 9.4*width;
  const top = -1.25 - open*.78;
  const lower = -.4 + open*6.7;
  const corners = -smile*1.8 + round*.65;
  const side = half*(.63+round*.30);
  const mouth = `M${-half} ${corners} C${-side} ${top-.5} ${-half*.28} ${top-.33} 0 ${top} C${half*.28} ${top-.33} ${side} ${top-.5} ${half} ${corners} C${half*.87} ${lower+.4} ${half*.44} ${lower+1.2} 0 ${lower+1.2} C${-half*.44} ${lower+1.2} ${-half*.87} ${lower+.4} ${-half} ${corners}Z`;
  const glint = Math.sin(f*.039)*2.3;
  const leftLens = 'M-25 -5.2 Q-24 -8 -19 -8.1 L-7 -7.4 Q-2.1 -7 -2.1 -3 L-3 2.5 Q-3.6 7.4 -9 7.8 L-17 7.5 Q-23 7 -24.1 2.1Z';
  const rightLens = 'M25 -5.2 Q24 -8 19 -8.1 L7 -7.4 Q2.1 -7 2.1 -3 L3 2.5 Q3.6 7.4 9 7.8 L17 7.5 Q23 7 24.1 2.1Z';
  return <div ref={ref} data-fm-element="Max — talking face and safety glasses" data-fm-type="character" style={{position:'absolute',inset:0,pointerEvents:'none'}}>
    <Img src={worker} style={{width:360,height:360,display:'block',objectFit:'contain'}} />
    <svg width="360" height="360" viewBox="0 0 360 360" style={{position:'absolute',inset:0,overflow:'visible'}}>
      <defs>
        <linearGradient id="max-clear-lens" x1="0" y1="0" x2=".3" y2="1">
          <stop offset="0" stopColor="#c8f4ff" stopOpacity=".41"/><stop offset=".34" stopColor="#8ad5e9" stopOpacity=".13"/><stop offset=".69" stopColor="#e1f9ff" stopOpacity=".06"/><stop offset="1" stopColor="#65bddb" stopOpacity=".29"/>
        </linearGradient>
        <linearGradient id="max-goggle-frame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#263f4b"/><stop offset=".22" stopColor="#577887"/><stop offset=".52" stopColor="#244756"/><stop offset="1" stopColor="#98cad6"/>
        </linearGradient>
        <linearGradient id="max-mouth-interior" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#301419"/><stop offset=".6" stopColor="#521e22"/><stop offset="1" stopColor="#873b35"/>
        </linearGradient>
        <linearGradient id="max-teeth" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d6bca5"/><stop offset=".4" stopColor="#fff9e8"/><stop offset="1" stopColor="#fff6dc"/>
        </linearGradient>
        <radialGradient id="max-lip-blend">
          <stop offset="0" stopColor="#8e4532" stopOpacity=".98"/><stop offset=".58" stopColor="#9c5139" stopOpacity=".87"/><stop offset="1" stopColor="#bb7653" stopOpacity="0"/>
        </radialGradient>
        <clipPath id="max-glasses-reflection"><path d={leftLens}/><path d={rightLens}/></clipPath>
        <clipPath id="max-speaking-mouth"><path d={mouth}/></clipPath>
      </defs>
      <g data-fm-element="Clear wraparound safety glasses" data-fm-type="object" transform={`translate(${gx} ${gy}) scale(${s})`} strokeLinejoin="round" strokeLinecap="round">
        <path d="M-24 -4 L-29 -6.5 L-31 -2.5 M24 -4 L29 -6.5 L31 -2.5" fill="none" stroke="#142f3d" strokeWidth="2.6" opacity=".93"/>
        <path d="M-24 -4.7 L-29 -6.8 M24 -4.7 L29 -6.8" stroke="#82b8cd" strokeWidth=".75" fill="none"/>
        <path d="M-25 -5 L-28 -4 L-27 2 Q-26.4 5 -22 5 M25 -5 L28 -4 L27 2 Q26.4 5 22 5" fill="#8fcadd" fillOpacity=".28" stroke="#7da7b4" strokeWidth=".7"/>
        <g transform="translate(0 1.1)" fill="none" stroke="#42291e" strokeWidth="1.6" opacity=".23"><path d={leftLens}/><path d={rightLens}/></g>
        <path d={leftLens} fill="url(#max-clear-lens)" stroke="url(#max-goggle-frame)" strokeWidth="1.12"/>
        <path d={rightLens} fill="url(#max-clear-lens)" stroke="url(#max-goggle-frame)" strokeWidth="1.12"/>
        <path d="M-3 -3.5 Q0 -6.2 3 -3.5" stroke="#234554" strokeWidth="2.3" fill="none"/>
        <path d="M-3 -4.1 Q0 -6.8 3 -4.1" stroke="#b3dded" strokeWidth=".65" fill="none"/>
        <path d="M-24.7 -5.4 Q-24 -8.7 -18.5 -8.6 L-7 -8 Q-4 -7.9 -2.8 -6.4 M24.7 -5.4 Q24 -8.7 18.5 -8.6 L7 -8 Q4 -7.9 2.8 -6.4" fill="none" stroke="#1d3a49" strokeWidth="1.65"/>
        <path d="M-24 -6.3 Q-22 -8.1 -18 -8 L-8 -7.5 M24 -6.3 Q22 -8.1 18 -8 L8 -7.5" stroke="#b9e4ed" strokeWidth=".48" opacity=".86" fill="none"/>
        <g clipPath="url(#max-glasses-reflection)" transform={`translate(${glint*.15} 0)`}>
          <path d={`M${-19+glint} -9 l-6 13 h3.2 l6 -13 Z M${10+glint} -9 l-6 13 h3.2 l6 -13 Z`} fill="#fff" opacity=".26"/>
          <path d={`M${-13+glint} -9 l-6 13 M${16+glint} -9 l-6 13`} stroke="#fff" strokeWidth=".75" opacity=".36"/>
          <path d="M-25 -4 Q-15 -8 -4 -4 M4 -4 Q15 -8 25 -4" fill="none" stroke="#e4fbff" strokeWidth=".7" opacity=".64"/>
          <path d="M-24 4 Q-13 9 -4 4 M4 4 Q13 9 24 4" fill="none" stroke="#b4e6f2" strokeWidth=".62" opacity=".57"/>
        </g>
        {[-1,1].map(d => <g key={d} transform={`scale(${d} 1)`}><rect x="23.4" y="-5.9" width="3.4" height="3.2" rx=".9" fill="#193b4b"/><rect x="24" y="-5.3" width="2.1" height=".82" rx=".35" fill="#ffcb43"/><circle cx="25" cy="-3.7" r=".35" fill="#c9edf5"/></g>)}
      </g>
      <g data-fm-element="Max — animated speech and smile" data-fm-type="character" transform={`translate(${mx} ${my}) scale(${ms})`}>
        <ellipse cx="0" cy="1.2" rx="13.8" ry="7.5" fill="url(#max-lip-blend)" opacity=".93"/>
        <path d={`M-11 -1.2 Q-10 4 0 ${4.1+open*3.9} Q10 4 11 -1.2 Q6 2 0 2 Q-6 2 -11 -1.2`} fill="#af674d" opacity=".85"/>
        <path d={mouth} fill="url(#max-mouth-interior)" stroke="#713428" strokeWidth=".7" strokeLinejoin="round"/>
        <g clipPath="url(#max-speaking-mouth)">
          <ellipse cx="0" cy={lower+1.7-tongue*1.7} rx={half*.69} ry={1.7+tongue*.7} fill="#cf6966" opacity={.45+tongue*.48}/>
          <path d={`M${-half*.94} ${top-1} H${half*.94} L${half*.81} ${top+teeth*2.4} Q0 ${top+teeth*3.6} ${-half*.81} ${top+teeth*2.4} Z`} fill="url(#max-teeth)" opacity={clamp(teeth*1.8)}/>
          <path d={`M${-half*.72} ${lower+.6} Q0 ${lower-.45} ${half*.72} ${lower+.6} L${half*.7} ${lower+2} H${-half*.7}Z`} fill="#f9ebd3" opacity={teeth*.48*open}/>
        </g>
        <path d={`M${-half} ${corners} Q0 ${top-.65} ${half} ${corners}`} stroke="#77372e" strokeWidth=".5" fill="none" strokeLinecap="round"/>
        <path d={`M${-half*.47} ${lower+1.35} Q0 ${lower+2.2} ${half*.47} ${lower+1.35}`} stroke="#f1ab82" strokeWidth=".58" opacity=".72" fill="none" strokeLinecap="round"/>
        {[-1,1].map(d => <path key={d} d={`M${d*(half+.1)} ${corners-.8} q${d*1.4} .7 ${d*.7} 2.2`} fill="none" stroke="#884533" strokeWidth=".55" opacity=".72" strokeLinecap="round"/>)}
      </g>
    </svg>
  </div>;
}
