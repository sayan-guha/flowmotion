import { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, Audio, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'flowmotion';
import { M, T, S, X, Y, Z, stageFor } from './SiteRenderer.js';
import { constructionSite, equipment } from './SiteModels.js';
import { MaxFace } from './MaxFace.js';

export interface TheBestPossibleProps extends Record<string, unknown> {
  musicVolume?: number;
  glassesOffsetX?: number;
  glassesOffsetY?: number;
  glassesScale?: number;
  mouthOffsetX?: number;
  mouthOffsetY?: number;
  mouthScale?: number;
}

const worker = staticFile('uploads/pngtree-3d-construction-worker-character-holding-spirit-level-with-hard-hat-png-image_20012783.webp');
const yellow = '#FFD345';
const white = '#FFFDF5';
const mint = '#65EDAE';
const starts = [0,175,332,502,669,841,1053];
const labels = [
  ['01','HARD HAT','Protect Your Head'],
  ['02','EYE PROTECTION','Shield Your Eyes'],
  ['03','HI-VIS VEST','Make Yourself Visible'],
  ['04','PROTECTIVE GLOVES','Protect Your Hands'],
  ['05','SAFETY BOOTS','Protect Your Feet'],
];
const dialogue = [
  ['Hey, team! Before we get to work,', "let's check our safety gear."],
  ['Wear a properly fitted hard hat', 'to help protect against falling objects.'],
  ['Use the right eye protection', 'to guard against dust and flying debris.'],
  ['Wear high-visibility clothing so equipment', 'operators can see you more easily.'],
  ['Choose gloves suited to your task,', 'and wear protective safety boots.'],
  ['Check your PPE before every shift.', 'Work safe, and go home safe!'],
];
const clamp = (v:number) => Math.max(0,Math.min(1,v));
const smooth = (a:number,b:number,x:number) => { const t=clamp((x-a)/(b-a)); return t*t*(3-2*t); };
const track = (f:number,keys:number[],values:number[]) => {
  if(f<=keys[0]) return values[0];
  for(let i=1;i<keys.length;i++) if(f<=keys[i]) return values[i-1]+(values[i]-values[i-1])*smooth(keys[i-1],keys[i],f);
  return values[values.length-1];
};
const siteTime = (frame:number) => interpolate(frame,starts,[0,150,300,450,600,750,900],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});

function SpeechBubble({scene,frame}:{scene:number;frame:number}) {
  const {fps}=useVideoConfig();
  const local=frame-starts[scene];
  const duration=starts[scene+1]-starts[scene];
  const enter=spring({frame:local,fps,config:{damping:18,stiffness:175,mass:.78}});
  const exit=smooth(duration-10,duration,local);
  const opacity=smooth(0,7,local)*(1-exit);
  const lines=dialogue[scene];
  const scale=.92+.08*enter-.025*exit;
  const isBoots=scene===4;
  const left=isBoots?452:115;
  const width=isBoots?780:860;
  const tailX=isBoots?53:165;
  return <div data-fm-element={`Max speech bubble — scene ${scene+1}`} data-fm-type="speech-bubble" style={{position:'absolute',left,top:583,width,height:112,opacity,transformOrigin:`${tailX}px 0px`,transform:`translateY(${(1-enter)*18+exit*12}px) scale(${scale})`,filter:'drop-shadow(0 9px 15px rgba(3,22,35,.27))',zIndex:20}}>
    <svg width="100%" height="140" viewBox={`0 0 ${width} 140`} style={{position:'absolute',left:0,top:-27,overflow:'visible'}}>
      <path d={`M ${tailX} 35 Q ${tailX-17} 17 ${tailX-20} 2 Q ${tailX+12} 17 ${tailX+52} 35 Z`} fill="#FFFEF9"/>
      <rect x="0" y="27" width={width} height="112" rx="27" fill="#FFFEF9"/>
    </svg>
    <div style={{position:'absolute',inset:0,display:'flex',alignItems:'center',padding:'0 26px',gap:22}}>
      <div data-fm-element="Max speaker badge" data-fm-type="text" style={{width:83,height:48,flexShrink:0,borderRadius:14,display:'grid',placeItems:'center',background:yellow,color:'#123346',fontSize:21,fontWeight:900,letterSpacing:'.7px',boxShadow:'inset 0 -3px 0 #e7b731'}}>MAX</div>
      <div style={{height:60,width:2,flexShrink:0,background:'#d9e6e9',borderRadius:2}}/>
      <div data-fm-element={`Max dialogue ${scene+1}`} data-fm-type="text" style={{fontSize:isBoots?26:28,fontWeight:700,letterSpacing:'-.55px',lineHeight:1.3,color:'#123346',whiteSpace:'nowrap'}}>
        <div>{lines[0]}</div>
        <div>{lines[1]}</div>
      </div>
    </div>
  </div>;
}

function SiteView({frame}:{frame:number}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const {width,height}=useVideoConfig();
  useLayoutEffect(()=>{
    if(!ref.current) return;
    const s=stageFor(ref.current);
    const t=siteTime(frame);
    const keys=[0,56,137,191,284,334,419,477,581,622,655,687,726,774,900];
    const scale=track(t,keys,[70,101,105,140,142,146,138,108,109,126,128,156,154,103,109]);
    const target=track(t,keys,[2.77,2.65,2.68,3.46,3.47,3.53,3.46,2.69,2.68,3.12,3.08,1.13,1.12,2.61,2.65]);
    const pitch=track(t,keys,[16,5,3,1,1,0,1,4,4,2,3,12,12,4,3]);
    const yaw=track(t,keys,[-9,-4,0,3,1,-5,4,1,0,0,0,4,4,-3,1]);
    constructionSite(s,t);
    s.render(width,height,370,356,scale,target,12.7,pitch,yaw,1);
  },[frame,width,height]);
  return <canvas ref={ref} width={width*1.25} height={height*1.25} data-fm-element="Three-dimensional construction site" data-fm-type="background" style={{position:'absolute',inset:0,width,height}}/>;
}

const headClip='polygon(44% 4%,57% 4%,63% 8%,64% 16%,63% 22%,60% 25%,56% 28%,54% 30%,48% 30%,45% 27%,43% 24%,42% 20%,41% 15%)';
const torsoClip='polygon(22% 14%,43% 14%,45% 22%,48% 25%,56% 25%,60% 22%,67% 23%,68% 29%,72% 34%,74% 42%,73% 47%,68% 52%,63% 55%,64% 61%,66% 65%,57% 65%,49% 61%,43% 64%,34% 65%,32% 57%,35% 48%,38% 45%,38% 39%,32% 39%,27% 37%,26% 32%,28% 25%,22% 23%)';
const leftLegClip='polygon(34% 55%,49.8% 54%,49.8% 68%,49% 76%,48% 84%,49% 89%,47% 94%,32% 94%,32% 88%,36% 83%,36% 72%)';
const rightLegClip='polygon(48% 54%,63% 55%,65% 63%,67% 72%,69% 82%,71% 89%,69% 96%,57% 96%,55% 90%,54% 83%,50% 75%,48% 69%)';

function WorkerLayer({clip,name,transform,origin}:{clip:string;name:string;transform?:string;origin?:string}) {
  return <div data-fm-element={name} data-fm-type="character" style={{position:'absolute',inset:0,transform,transformOrigin:origin||'50% 50%',clipPath:clip}}><Img src={worker} style={{width:360,height:360,display:'block',objectFit:'contain'}}/></div>;
}

function OriginalFace({faceProps}:{faceProps:TheBestPossibleProps}) {
  const {fps}=useVideoConfig();
  const glassesRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const glasses=glassesRef.current?.querySelector<SVGGElement>('g[data-fm-element="Clear wraparound safety glasses"]');
    if(!glasses) return;
    const base=(glasses.getAttribute('transform')||'').replace(/\s*rotate\(8\s+[-+\d.eE]+\s+[-+\d.eE]+\)\s*$/,'');
    const bounds=glasses.getBBox();
    const cx=bounds.x+bounds.width/2;
    const cy=bounds.y+bounds.height/2;
    glasses.setAttribute('transform',`${base} rotate(8 ${cx} ${cy})`);
  });
  return <div data-fm-element="Max — original expression and safety glasses" data-fm-type="character" style={{position:'absolute',inset:0}}>
    <Img src={worker} style={{position:'absolute',inset:0,width:360,height:360,display:'block',objectFit:'contain'}}/>
    <div ref={glassesRef} data-fm-element="Max — clear safety glasses" data-fm-type="object" style={{position:'absolute',inset:0,clipPath:'inset(0px 0px 284px 0px)',overflow:'hidden'}}>
      <MaxFace frame={0} fps={fps} glassesOffsetX={faceProps.glassesOffsetX} glassesOffsetY={faceProps.glassesOffsetY} glassesScale={faceProps.glassesScale} mouthOffsetX={1000} mouthOffsetY={1000} mouthScale={0}/>
    </div>
  </div>;
}

function Max({frame,faceProps}:{frame:number;faceProps:TheBestPossibleProps}) {
  const t=siteTime(frame);
  const keys=[0,58,137,183,281,329,423,476,577,618,651,688,729,775,900];
  const size=track(t,keys,[1.46,2.01,2.04,3.08,3.12,3.28,3.15,2.14,2.15,2.73,2.76,3.72,3.70,2.01,2.08]);
  const centerX=track(t,keys,[431,346,342,336,339,337,342,351,350,338,338,340,337,320,323]);
  const focusY=track(t,keys,[183,181,181,116,115,110,111,169,168,139,142,266,266,181,180]);
  const screenY=track(t,keys,[377,369,366,350,350,350,350,358,358,350,350,353,353,365,365]);
  const walking=smooth(10,44,t)*(1-smooth(563,610,t));
  const phase=t*.217;
  const stride=Math.sin(phase)*walking;
  const bob=-Math.abs(Math.sin(phase))*3.6*walking+Math.sin(t*.077)*.85;
  const breath=Math.sin(t*.083);
  const nod=Math.sin(t*.128)*1.05+Math.sin(t*.055)*.75+Math.sin((t-235)*.24)*2.3*smooth(229,237,t)*(1-smooth(253,264,t))+Math.sin((t-787)*.19)*1.8*smooth(780,795,t)*(1-smooth(820,837,t));
  const final=smooth(749,790,t);
  const tilt=stride*.75+Math.sin(t*.049)*.32-final*.55;
  const left=centerX-180*size+stride*4;
  const top=screenY-focusY*size+bob*size;
  const feetY=top+330*size;
  const shadowOpacity=1-smooth(680,765,feetY);
  const liftL=Math.max(0,stride)*3.2;
  const liftR=Math.max(0,-stride)*3.2;
  const headMotion=`translate(${breath*.38}px,${breath*.8}px) rotate(${nod}deg)`;
  const vestSweep=clamp((t-476)/68);
  return <>
    <div data-fm-element="Ground contact shadow" data-fm-type="object" style={{position:'absolute',left:centerX-size*89,top:feetY-12,width:size*179,height:24*size,borderRadius:'50%',opacity:shadowOpacity*.73,background:'radial-gradient(ellipse,#30291db0 0%,#51483570 40%,transparent 72%)',filter:'blur(5px)',transform:`scaleX(${1+Math.abs(stride)*.055})`}}/>
    <div data-fm-element="Max — uploaded construction supervisor" data-fm-type="character" style={{position:'absolute',left,top,width:360,height:360,transformOrigin:'0 0',transform:`scale(${size})`,filter:'drop-shadow(2px 4px 3px rgba(22,34,40,.24))'}}>
      <WorkerLayer name="Max — left work boot and trousers" clip={leftLegClip} origin="163px 202px" transform={`translateY(${-liftL}px) rotate(${stride*2.1}deg)`}/>
      <WorkerLayer name="Max — right work boot and trousers" clip={rightLegClip} origin="194px 202px" transform={`translateY(${-liftR}px) rotate(${-stride*2.1}deg)`}/>
      <div style={{position:'absolute',inset:0,transformOrigin:'180px 200px',transform:`rotate(${tilt}deg) scaleY(${1+breath*.003})`}}>
        <WorkerLayer name="Max — plaid shirt, reflective vest, level and tool belt" clip={torsoClip}/>
        <div data-fm-element="Max — articulated head" data-fm-type="character" style={{position:'absolute',inset:0,transformOrigin:'185px 91px',transform:headMotion,clipPath:headClip}}>
          <OriginalFace faceProps={faceProps}/>
        </div>
        {t>475&&t<548&&<div data-fm-element="Reflective vest light sweep" data-fm-type="object" style={{position:'absolute',inset:0,clipPath:'polygon(42% 28%,47% 26%,46% 42%,54% 43%,56% 27%,61% 28%,59% 47%,41% 47%)',background:`linear-gradient(108deg, transparent ${vestSweep*100-13}%,rgba(255,255,223,.67) ${vestSweep*100}%,transparent ${vestSweep*100+9}%)`,mixBlendMode:'screen'}}/>}
      </div>
    </div>
  </>;
}

function Product({index,local,final=false}:{index:number;local:number;final?:boolean}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    if(!ref.current) return;
    const s=stageFor(ref.current);
    if(final){
      for(let i=0;i<5;i++){
        const p=smooth(4+i*7,23+i*7,local);
        if(p<.001) continue;
        const a=(i-2)*.315;
        const x=Math.sin(a)*4.18;
        const y=Math.cos(a)*2.33-2.04;
        const itemScale=[.487,.494,.51,.535,.53][i]*p;
        equipment(s,i,M(T(x,y-(1-p)*.68,0),Y(-14+7*Math.sin(local*.04+i)),X(8),S(itemScale)),local);
      }
      s.render(600,205,300,105,95,0,12,0,0,0);
    }else{
      const rot=-22+Math.sin(local*.036)*17;
      const tilt=index===0?13-47*smooth(35,66,local)*(1-smooth(76,108,local)):index===1?5:9;
      const turn=index===0?rot+54*smooth(32,87,local):index===4?-2+Math.sin(local*.058)*12:rot;
      equipment(s,index,M(T(0,.033*Math.sin(local*.097),0),Z(index===1?-6:0),X(tilt),Y(turn)),local);
      s.render(470,330,235,168,[144,145,147,144,154][index],0,8.8,0,0,0);
    }
  },[index,local,final]);
  return <canvas ref={ref} width={final?1200:940} height={final?410:660} data-fm-type="object" data-fm-element={final?'Five checked PPE items':labels[index][1]+' demonstration'} style={{display:'block',width:final?600:470,height:final?205:330}}/>;
}

function Check({progress,size=54}:{progress:number;size?:number}) {
  return <div data-fm-type="object" data-fm-element="Safety confirmation" style={{width:size,height:size,borderRadius:'50%',background:'linear-gradient(145deg,#9bf9c6,#24c885)',boxShadow:'0 5px 0 #12835d,0 12px 24px #001a2e55',display:'grid',placeItems:'center',opacity:clamp(progress*3),transform:`scale(${progress})`}}>
    <svg width={size*.65} height={size*.65} viewBox="0 0 40 40"><path d="M6 20 L16 30 L34 10" fill="none" stroke="#073e35" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="45" strokeDashoffset={45*(1-clamp(progress))}/></svg>
  </div>;
}

function Stripes(){return <div style={{display:'flex',gap:7,marginLeft:3}}>{[0,1,2].map(i=><div key={i} style={{height:9,width:i===2?38:19,transform:'skewX(-28deg)',background:yellow,opacity:1-i*.16}}/>)}</div>;}

function Intro({local}:{local:number}) {
  const fade=smooth(8,33,local)*(1-smooth(129,150,local));
  return <div style={{position:'absolute',left:669,top:139,width:584,opacity:fade,transform:`translateY(${(1-fade)*22}px)`}}>
    <Stripes/>
    <div data-fm-element="Gear Up Stay Safe title" data-fm-type="text" style={{fontSize:84,fontWeight:1000,letterSpacing:'-4px',lineHeight:.99,marginTop:25,textShadow:'0 6px 0 #092b3d,0 13px 32px #00152280'}}><div>GEAR UP,</div><div style={{color:yellow,marginTop:10}}>STAY SAFE!</div></div>
    <div data-fm-element="Personal Protective Equipment" data-fm-type="text" style={{marginTop:30,fontSize:29,fontWeight:600,letterSpacing:'-.6px',color:'#e6f3f2',opacity:smooth(29,48,local)}}>Personal Protective Equipment</div>
    <div data-fm-element="Max site supervisor identification" data-fm-type="text" style={{display:'flex',alignItems:'center',gap:12,marginTop:35,opacity:smooth(42,61,local),transform:`translateX(${(1-smooth(42,61,local))*25}px)`}}><span style={{color:'#102c3c',background:yellow,padding:'7px 14px',borderRadius:5,fontWeight:900,fontSize:20,letterSpacing:'.5px'}}>MAX</span><span style={{color:'#d7e7ec',fontWeight:700,fontSize:19,letterSpacing:'1.5px'}}>SITE SUPERVISOR</span></div>
  </div>;
}

function Demonstration({index,local,short}:{index:number;local:number;short:boolean}) {
  const {fps}=useVideoConfig();
  const duration=short?75:150;
  const enter=spring({frame:local,fps,config:{damping:17,stiffness:135,mass:.78}});
  const opacity=smooth(0,12,local)*(1-smooth(duration-13,duration,local));
  const check=spring({frame:Math.max(0,local-(short?41:91)),fps,config:{damping:12,stiffness:190}});
  const [num,name,caption]=labels[index];
  const accent=index===1?'#7bdeff':yellow;
  return <div style={{position:'absolute',left:663,top:28,width:580,height:530,opacity,transform:`translateX(${(1-enter)*49}px)`}}>
    <div style={{position:'absolute',top:2,left:39,width:480,height:341,display:'grid',placeItems:'center'}}>
      <div style={{position:'absolute',width:315,height:315,borderRadius:'50%',background:`radial-gradient(circle,${index===1?'#398ca766':'#4479926b'} 0%,#2c638132 60%,#345f7511 71%)`,border:'1px solid #c6edff28',transform:`scale(${.86+enter*.14})`}}/>
      <div style={{position:'absolute',width:263,height:263,border:'1px dashed #d4eff33b',borderRadius:'50%',transform:`rotate(${local*.2}deg)`}}/>
      <div style={{position:'absolute',left:5,top:4,transform:`scale(${.82+.18*enter})`,filter:'drop-shadow(0px 18px 15px #020f2166)'}}><Product index={index} local={local}/></div>
      {index===1&&Array.from({length:13},(_,i)=>{
        const t=clamp((local-21-i*3.5)/33);
        const bounce=t<.52?t/.52:1-(t-.52)/.48;
        const y=84+(i*43)%143;
        return <div key={i} style={{position:'absolute',width:4+i%4,height:4+i%4,borderRadius:'50%',background:i%2?'#bcefff':'#ffe4af',left:24+bounce*140,top:y-(t>.52?(t-.52)*120:0),opacity:Math.sin(t*Math.PI),boxShadow:'0 0 7px #9ee8ff'}}/>;
      })}
      <div style={{position:'absolute',right:39,bottom:36}}><Check progress={check}/></div>
    </div>
    <div style={{position:'absolute',top:357,left:8,right:8,textAlign:'center'}}>
      <div style={{display:'flex',justifyContent:'center',alignItems:'center',gap:15}}><div style={{fontSize:33,lineHeight:1,fontWeight:900,color:accent,fontVariantNumeric:'tabular-nums'}}>{num}</div><div style={{height:34,width:3,background:accent,opacity:.7}}/><div data-fm-type="text" data-fm-element={name} style={{fontSize:name.length>15?32:41,fontWeight:900,letterSpacing:'-.9px',lineHeight:1.1,color:white,whiteSpace:'nowrap'}}>{name}</div></div>
      <div data-fm-type="text" data-fm-element={caption} style={{fontSize:35,fontWeight:650,letterSpacing:'-1px',color:'#cfebf3',marginTop:15}}>{caption}</div>
      <div style={{display:'flex',justifyContent:'center',marginTop:23,gap:8}}>{labels.map((_,i)=><div key={i} style={{height:5,width:i===index?57:20,borderRadius:4,background:i<index?mint:i===index?accent:'#a6c9d44d'}}/>)}</div>
    </div>
  </div>;
}

function Finale({local}:{local:number}) {
  const {fps}=useVideoConfig();
  const title=smooth(7,29,local);
  const line=smooth(24,43,local);
  const foot=smooth(41,56,local);
  return <div style={{position:'absolute',left:627,top:57,width:626,height:505,textAlign:'center',opacity:smooth(0,13,local)}}>
    <div style={{display:'flex',justifyContent:'center',opacity:title}}><Stripes/></div>
    <div data-fm-type="text" data-fm-element="Check your PPE" style={{fontWeight:1000,fontSize:60,letterSpacing:'-2.6px',whiteSpace:'nowrap',color:yellow,marginTop:24,textShadow:'0 5px 0 #715724,0 11px 21px #04182e88',opacity:title,transform:`translateY(${(1-title)*22}px)`}}>CHECK YOUR PPE.</div>
    <div data-fm-type="text" data-fm-element="Work safe go home safe" style={{fontWeight:950,fontSize:37,letterSpacing:'-1.3px',whiteSpace:'nowrap',marginTop:14,textShadow:'0 4px 0 #09283d',opacity:line,transform:`translateY(${(1-line)*18}px)`}}>WORK SAFE. GO HOME SAFE.</div>
    <div style={{position:'relative',width:600,height:205,margin:'21px auto 0',filter:'drop-shadow(0 10px 10px #03122444)'}}>
      <Product index={0} local={local} final/>
      {[0,1,2,3,4].map(i=>{
        const a=(i-2)*.315;
        const p=spring({frame:Math.max(0,local-32-i*7),fps,config:{damping:14,stiffness:205}});
        return <div key={i} style={{position:'absolute',left:300+Math.sin(a)*397-13,top:105-(Math.cos(a)*2.33-2.04)*95+43}}><Check progress={p} size={27}/></div>;
      })}
    </div>
    <div data-fm-type="text" data-fm-element="Site-specific requirements" style={{position:'absolute',top:424,left:0,right:0,fontWeight:550,fontSize:24,color:'#d6e9ed',opacity:foot}}>Follow site-specific PPE requirements.</div>
  </div>;
}

let musicCache='';
function soundtrack():string {
  if(musicCache||typeof btoa==='undefined') return musicCache;
  const rate=12000,length=Math.ceil(rate*35.1);
  const bytes=new Uint8Array(44+length*2);
  const v=new DataView(bytes.buffer);
  const text=(o:number,t:string)=>{for(let i=0;i<t.length;i++)bytes[o+i]=t.charCodeAt(i);};
  text(0,'RIFF');v.setUint32(4,36+length*2,true);text(8,'WAVE');text(12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,length*2,true);
  const chords=[[146.83,220,293.66,369.99],[110,164.81,220,277.18],[123.47,185,246.94,293.66],[98,146.83,196,246.94]];
  const wave=(h:number,t:number)=>Math.sin(2*Math.PI*h*t);
  let seed=1117,wind=0;
  for(let i=0;i<length;i++){
    const t=i/rate,beat=Math.floor(t*2),a=t%.5,k=t%2;
    const chord=t>32?chords[0]:chords[Math.floor(t/2)%4];
    const note=chord[[2,3,1,3,2,1,3,1][beat%8]];
    const envelope=Math.min(1,a*100)*Math.exp(-a*6.9);
    let value=(wave(note*2,a)+.27*wave(note*3,a)+.09*wave(note*4,a))*envelope*.123;
    value+=wave(chord[0],k)*Math.min(1,k*12)*Math.exp(-k*1.42)*.19;
    value+=wave(chord[1],k)*Math.sin(Math.PI*k/2)*.062;
    if(beat%2===0)value+=wave(65+38*Math.exp(-a*23),a)*Math.exp(-a*17)*.18;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const n=seed/2147483648-1;
    wind=wind*.982+n*.018;
    value+=wind*.12+n*Math.exp(-a*58)*.023;
    if(t>32.5){const d=t-32.5;value+=(wave(587.32,d)+wave(739.98,d)+wave(880,d))*.066*Math.exp(-d*1.4);}
    value*=smooth(0,.42,t)*(1-smooth(34.1,35.08,t));
    v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,value))*32767),true);
  }
  let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  musicCache='data:audio/wav;base64,'+btoa(binary);
  return musicCache;
}

export function TheBestPossible(props:TheBestPossibleProps) {
  const {musicVolume=.23}=props;
  const frame=useCurrentFrame();
  const {fps,durationInFrames}=useVideoConfig();
  const time=siteTime(frame);
  const scene=Math.min(5,Math.floor(time/150));
  const local=time-scene*150;
  const productIndex=scene===4?(local<75?3:4):Math.max(0,scene-1);
  const productLocal=scene===4?local%75:local;
  const reveal=smooth(1,42,time);
  const sky=interpolate(time,[0,240,600,900],[0,15,29,37]);
  const music=soundtrack();
  return <AbsoluteFill data-fm-element="Morning construction site" data-fm-type="background" style={{overflow:'hidden',fontFamily:'Arial, Helvetica, sans-serif',background:'linear-gradient(180deg,#71bbdf 0%,#bce1e9 40%,#f6d8ab 68%,#bcaa8d 100%)',color:white}}>
    {/* flowmotion-narration: Max @ f841 [id:nar-a75c46e2] */}
    <Sequence from={841} layout="none" name="Narration: Max"><Audio src={staticFile('narration/Max-f841.mp3')}/></Sequence>
    {/* flowmotion-narration: Max @ f669 [id:nar-71f34587] */}
    <Sequence from={669} layout="none" name="Narration: Max"><Audio src={staticFile('narration/Max-f669.mp3')}/></Sequence>
    {/* flowmotion-narration: Max @ f502 [id:nar-be408a07] */}
    <Sequence from={502} layout="none" name="Narration: Max"><Audio src={staticFile('narration/Max-f502.mp3')}/></Sequence>
    {/* flowmotion-narration: Max @ f332 [id:nar-f576925b] */}
    <Sequence from={332} layout="none" name="Narration: Max"><Audio src={staticFile('narration/Max-f332.mp3')}/></Sequence>
    {/* flowmotion-narration: Max @ f175 [id:nar-bf2397ae] */}
    <Sequence from={175} layout="none" name="Narration: Max"><Audio src={staticFile('narration/Max-f175.mp3')}/></Sequence>
    {/* flowmotion-narration: Max @ f0 [id:nar-2411f91f] */}
    <Sequence from={0} layout="none" name="Narration: Max"><Audio src={staticFile('narration/Max-f0.mp3')}/></Sequence>
    <div style={{position:'absolute',left:-157+sky,top:-213,width:745,height:745,borderRadius:'50%',background:'radial-gradient(circle,#fff8c7bb 0%,#fff5c57a 23%,#fff3cb00 68%)'}}/>
    {[0,1,2,3].map(i=><div key={i} style={{position:'absolute',left:[65,402,796,1091][i]+sky,top:[127,65,153,78][i],width:145+i*22,height:29+i*4,borderRadius:'50%',filter:'blur(16px)',background:'#fff5da6b'}}/>)}
    <div style={{position:'absolute',inset:-4,filter:`blur(${.65+smooth(150,185,time)*(1-smooth(423,476,time))*1.8+smooth(750,786,time)*1.35}px)`}}><SiteView frame={frame}/></div>
    <div style={{position:'absolute',inset:0,pointerEvents:'none',background:'linear-gradient(115deg,#ffda8820 0%,transparent 32%,transparent 70%,#0b273333 100%)'}}/>
    <div data-fm-type="background" data-fm-element="Cinematic information gradient" style={{position:'absolute',inset:0,opacity:reveal,background:'linear-gradient(90deg,transparent 0%,transparent 34%,rgba(8,31,46,.12) 42%,rgba(9,35,53,.76) 54%,rgba(8,33,50,.94) 66%,rgba(7,29,46,.98) 100%)'}}/>
    <Max frame={frame} faceProps={props}/>
    <div style={{position:'absolute',inset:0,background:'radial-gradient(ellipse at 38% 40%,transparent 43%,#061c2c24 100%)',pointerEvents:'none'}}/>
    {scene===0&&<Intro local={local}/>}
    {scene>0&&scene<5&&<Demonstration index={productIndex} local={productLocal} short={scene===4}/>}
    {scene===5&&<Finale local={local}/>}
    <SpeechBubble key={scene} scene={scene} frame={frame}/>
    {music&&<Audio src={music} volume={musicVolume}/>}
    {[270,435,603,716,802,971].map((start,i)=><Sequence key={start} from={start} durationInFrames={Math.min(Math.round(fps*1.1),durationInFrames-start)} layout="none"><Audio src={staticFile('chime.wav')} volume={i===5?.17:.105}/></Sequence>)}
  </AbsoluteFill>;
}
