import { AbsoluteFill, Audio, Sequence, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'flowmotion';

export interface NewVideoProps extends Record<string, unknown> {
  accentColor?: string;
}

const navy = '#102E49';
const teal = '#087F80';
const amber = '#A7671B';
const font = 'Inter, Segoe UI, Arial, sans-serif';
const starts = [0, 390, 810, 1230, 1680, 2130, 2460];
const cues = [24, 192, 390, 552, 810, 978, 1230, 1434, 1680, 1854, 2130, 2310];
const ends = [180, 369, 540, 795, 966, 1215, 1422, 1665, 1842, 2115, 2298, 2448];
const headings = ['Making the right choices', 'Receiving a gift', 'Business hospitality', 'VIP concert tickets', 'Offering a gift', 'Remember these three steps'];
const clamp = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };
const fade = (f:number, a:number, b:number) => interpolate(f,[a,b],[0,1],clamp);
const ease = (f:number, a:number, b:number) => interpolate(f,[a,b],[0,1],{...clamp,easing:Easing.inOut(Easing.cubic)});
const pop = (f:number, delay=0) => spring({frame:Math.max(0,f-delay),fps:30,config:{damping:20,stiffness:145,mass:.85}});
const range = (n:number) => Array.from({length:n},(_,i)=>i);

function Icon({kind,size=36,color=teal}:{kind:string;size?:number;color?:string}) {
  const paths:Record<string,string> = {
    policy:'M12 4H32L43 15V46H12Z M32 4V15H43 M19 23H36 M19 30H36 M19 37H31',
    pause:'M17 15V35 M33 15V35 M25 3A22 22 0 1 1 24.99 3',
    ask:'M5 8H45V35H25L14 45V35H5Z M14 21H15 M24 21H25 M34 21H35',
    gift:'M5 19H45V28H5Z M9 28V45H41V28 M25 19V45 M25 19C7 20 8 3 17 6Q24 8 25 19C43 20 42 3 33 6Q26 8 25 19',
    tag:'M5 5H25L46 26L26 46L5 25Z M16 12A4 4 0 1 1 15.99 12',
    calendar:'M6 10H44V44H6Z M6 20H44 M15 5V15 M35 5V15 M15 28H19 M25 28H29 M35 28H36 M15 36H19 M25 36H29',
    people:'M16 8A7 7 0 1 1 15.99 8 M35 10A6 6 0 1 1 34.99 10 M3 43V36Q4 26 16 26Q28 26 29 36V43Z M30 28Q45 25 47 36V43H35',
    search:'M21 5A16 16 0 1 1 20.99 5 M33 33L46 46',
    approval:'M25 4L43 11V24Q42 38 25 46Q8 38 7 24V11Z M16 24L23 31L35 18',
    record:'M11 8H39V46H11Z M19 4H31V13H19Z M17 23H33 M17 30H33 M17 37H27',
    mail:'M4 9H46V41H4Z M4 10L25 28L46 10 M4 40L18 25 M46 40L32 25',
    warning:'M25 4L47 44H3Z M25 17V30 M25 36V37',
    ticket:'M4 11H46V20Q36 25 46 30V39H4V30Q14 25 4 20Z M32 13V17 M32 23V27 M32 33V37',
    check:'M8 25L19 36L42 12',
    food:'M6 5V18Q6 25 15 25Q24 25 24 18V5 M15 5V45 M42 5Q30 16 33 29H42 M42 5V45'
  };
  return <svg width={size} height={size} viewBox='0 0 50 50' fill='none' stroke={color} strokeWidth={kind==='pause'?3.7:2.9} strokeLinecap='round' strokeLinejoin='round'><path d={paths[kind]||paths.policy}/></svg>;
}

function Office({frame}:{frame:number}) {
  return <svg data-fm-element='Contemporary corporate office' data-fm-type='background' width='1280' height='720' viewBox='0 0 1280 720' style={{position:'absolute',inset:0}}>
    <defs>
      <linearGradient id='nvSky' x2='0' y2='1'><stop stopColor='#B8DCE8'/><stop offset='1' stopColor='#F5FCFD'/></linearGradient>
      <linearGradient id='nvFloor' x2='0' y2='1'><stop stopColor='#CEDDDD'/><stop offset='1' stopColor='#F9F7EE'/></linearGradient>
      <linearGradient id='nvWood'><stop stopColor='#BB9776'/><stop offset='.5' stopColor='#E0C8AA'/><stop offset='1' stopColor='#BD9672'/></linearGradient>
      <filter id='nvBlur'><feGaussianBlur stdDeviation='2.8'/></filter>
    </defs>
    <rect width='1280' height='720' fill='#EDF4F4'/><rect width='1280' height='505' fill='url(#nvSky)'/>
    <g filter='url(#nvBlur)' opacity='.65'>
      <path d='M0 320L160 228L310 314L470 193L660 322L825 240L967 305L1150 210L1280 277V490H0Z' fill='#98BDBF'/>
      {range(19).map(i=>{const h=70+(i*71)%145;return <g key={i}><rect x={i*72-9} y={485-h} width='65' height={h} fill={i%2?'#A6C2CB':'#D2E2E5'}/>{range(5).map(j=><path key={j} d={`M${i*72-1} ${496-h+j*17}h47`} stroke='#EDF5F5' strokeWidth='5'/>)}</g>;})}
      <rect y='437' width='1280' height='60' fill='#B5CEC1'/>
    </g>
    <rect width='1280' height='497' fill='#FFFFFF' opacity='.28'/>
    {range(7).map(i=><g key={i}><rect x={i*213-6} width='17' height='501' fill='#F8FCFC'/><rect x={i*213+11} width='3' height='501' fill='#A9C1C7'/></g>)}
    <path d='M0 112H1280 M0 425H1280' stroke='#F8FBFB' strokeWidth='13'/>
    <rect width='1280' height='77' fill='#EFF5F4'/><path d='M0 80H1280' stroke='#9AB0B7' strokeWidth='4'/>
    <path d='M0 0H410L115 495H0Z' fill='white' opacity='.15'/>
    <rect y='494' width='1280' height='226' fill='url(#nvFloor)'/>
    {range(10).map(i=><path key={i} d={`M${i*148} 494L${i*242-370} 720`} stroke='#BACBCB' opacity='.38'/>)}
    <g opacity='.84'><rect x='1040' y='150' width='240' height='376' fill='#D2E1E0'/><rect x='1056' y='176' width='224' height='304' fill='#AFC7C8'/>
    {range(3).map(i=><g key={i}><rect x='1056' y={256+i*92} width='224' height='8' fill='#EFF5F4'/>{range(8).map(j=><rect key={j} x={1068+j*26} y={201+i*92+(j%3)*6} width='18' height={55-(j%3)*6} rx='2' fill={['#4B6E7D','#EBEDE8','#87ACAF','#CAAC8B'][j%4]}/>)}</g>)}
    </g>
    <g transform='translate(32 378)'><path d='M0 55L14 149H89L101 55Z' fill='#FCFCF9'/><ellipse cx='50' cy='55' rx='51' ry='12' fill='#9DBAB0'/>{range(9).map(i=><g key={i} transform={`rotate(${(i-4)*13+Math.sin(frame/55+i)*1.1} 50 55)`}><path d='M50 57Q25 -35 49 -115Q80 -63 50 57' fill={i%2?'#609781':'#3F7D69'}/><path d='M50 55V-93' stroke='#93B79D' fill='none'/></g>)}</g>
    <rect x='200' y='466' width='846' height='23' rx='4' fill='url(#nvWood)'/><path d='M226 489V580 M1020 489V580' stroke='#8AA1A4' strokeWidth='13'/>
    <rect width='1280' height='720' fill='#F2FAFA' opacity='.12'/>
  </svg>;
}

function Avatar({brandon,frame,talking,phase,serious}:{brandon:boolean;frame:number;talking:boolean;phase:number;serious:boolean}) {
  const n=brandon?'nvB':'nvR';
  const skin=brandon?'#D69A73':'#AC6B49';
  const light=brandon?'#F5C7A2':'#DA9D75';
  const dark=brandon?'#A96148':'#78412F';
  const hair=brandon?'#392B28':'#252C32';
  const blinkPhase=(frame+(brandon?18:84))%139;
  const blink=interpolate(blinkPhase,[0,3,6,139],[1,.055,1,1],clamp);
  const talk=talking?(.18+.82*Math.abs(Math.sin(phase*.39)*Math.cos(phase*.107)))*fade(phase,0,3):0;
  const turn=Math.sin(frame/51+(brandon?0:1))*1.5;
  const nod=talking?Math.sin(phase*.143)*1.7:Math.sin(frame*.066)*1.2;
  const breath=Math.sin(frame/25+(brandon?0:1.5))*1.9;
  const hand=talking?fade(phase,3,19)*(.78+.13*Math.sin(phase/14))*(brandon?1:.67):0;
  return <svg data-fm-element={brandon?'Brandon — Mentor':'Ravish — New Employee'} data-fm-type='character' viewBox='0 0 360 520' width='100%' height='100%' style={{overflow:'visible'}}>
    <defs>
      <linearGradient id={n+'skin'} x1='0' y1='.2' x2='1' y2='.6'><stop stopColor={dark}/><stop offset='.34' stopColor={skin}/><stop offset='.78' stopColor={light}/><stop offset='1' stopColor={skin}/></linearGradient>
      <linearGradient id={n+'shirt'} x2='1' y2='1'><stop stopColor={brandon?'#F8FCFF':'#CFE9FA'}/><stop offset='.55' stopColor={brandon?'#DDECF4':'#A0CDEB'}/><stop offset='1' stopColor={brandon?'#B8C9D8':'#669FC9'}/></linearGradient>
      <linearGradient id={n+'jacket'} x2='1' y2='1'><stop stopColor='#395B78'/><stop offset='.54' stopColor='#183651'/><stop offset='1' stopColor='#0D2238'/></linearGradient>
      <linearGradient id={n+'hair'} x2='.7' y2='1'><stop stopColor={brandon?'#63473D':'#525D67'}/><stop offset='.5' stopColor={hair}/><stop offset='1' stopColor='#1B2228'/></linearGradient>
      <radialGradient id={n+'cheek'}><stop stopColor={light} stopOpacity='.65'/><stop offset='1' stopColor={light} stopOpacity='0'/></radialGradient>
    </defs>
    <g transform={brandon?'translate(360 0) scale(-1 1)':undefined}>
      <g transform={`translate(0 ${breath})`}>
        <path d='M136 237L85 255Q40 267 31 319L9 520H348L330 320Q322 277 281 260L229 238Z' fill={`url(#${n}shirt)`}/>
        <path d='M140 180L136 248Q145 279 187 293Q219 284 230 245L222 176Z' fill={`url(#${n}skin)`}/>
        <path d='M137 196Q177 246 225 208L226 242Q184 263 137 223Z' fill={dark} opacity='.35'/>
        <path d='M134 230L116 250L154 308L184 278L145 250Z M229 231L248 249L218 306L185 278L223 249Z' fill={brandon?'#F8FCFE':'#D5EDFC'} stroke='#9DBFD5' strokeWidth='1.5'/>
        <path d='M184 278L189 520' stroke='#8AB3CE' strokeWidth='2'/>
        {range(5).map(i=><circle key={i} cx={187+i*.6} cy={309+i*44} r='3.4' fill='#ECF7FF' stroke='#7EABC3' strokeWidth='.7'/>)}
        {!brandon&&<g><path d='M82 278Q91 345 78 520 M279 275Q264 328 276 520' stroke='#5F9CC6' strokeWidth='2' fill='none' opacity='.5'/><path d='M223 350H266V394L245 406L223 394Z' stroke='#719FC1' fill='#91BEDC' strokeWidth='1.3'/><path d='M35 340L70 360L39 350 M304 339L278 381L310 351' fill='#729FC3' opacity='.45'/></g>}
        {brandon&&<g><path d='M129 237L77 253Q30 267 24 331L3 520H166L174 419L139 290Z M236 236L283 254Q326 267 336 331L357 520H192L185 418L227 289Z' fill={`url(#${n}jacket)`}/><path d='M129 236L94 263L109 297L91 308L174 435L150 307Z M236 236L267 263L253 296L272 309L185 435L214 304Z' fill='#34516C' stroke='#58738A'/><path d='M169 288L185 278L202 289L192 312L198 380L179 429L166 386L178 312Z' fill='#147D80'/><path d='M172 291L193 300 M176 321L193 334 M173 346L195 364' stroke='#58A6A3' strokeWidth='3' opacity='.65'/><path d='M55 348L93 342 M267 348L310 344' stroke='#0D263E' strokeWidth='5'/><path d='M270 341L284 328L295 341' fill='#E6F3F5'/><circle cx='177' cy='454' r='6' fill='#0B2337' stroke='#45647C'/></g>}
        <g transform={`rotate(${turn+nod} 181 215) translate(0 ${nod})`}>
          <ellipse cx='113' cy='139' rx='16' ry='26' fill={skin}/><path d='M112 129Q102 136 115 152' fill='none' stroke={dark} strokeWidth='3'/><ellipse cx='253' cy='136' rx='13' ry='24' fill={skin}/>
          <path d='M111 92Q112 39 176 32Q240 27 254 83L255 137Q256 174 235 203L213 222Q192 235 168 225L139 204Q118 185 115 153Z' fill={`url(#${n}skin)`}/>
          <path d='M117 104Q119 170 145 197L170 218Q190 232 210 220L231 206Q197 241 165 228L135 205Q112 179 112 140Z' fill={dark} opacity='.27'/>
          <ellipse cx='226' cy='157' rx='29' ry='22' fill={`url(#${n}cheek)`}/><ellipse cx='158' cy='157' rx='28' ry='22' fill={`url(#${n}cheek)`}/>
          {!brandon?<g><path d='M111 145L100 106Q92 70 107 49Q124 18 166 19Q218 11 247 43Q268 65 255 119L247 104L242 78Q212 68 189 55Q159 83 127 82L125 121L116 150Z' fill={`url(#${n}hair)`}/><path d='M109 104L110 74Q114 54 129 43 M115 113L119 77 M246 75L251 103 M133 47Q172 23 212 36' stroke='#76828A' strokeWidth='2.5' fill='none' opacity='.6'/></g>:<g><path d='M111 144Q99 115 102 90Q85 62 109 39Q104 15 149 19Q175 0 204 15Q248 10 260 47Q276 66 251 104L242 78Q232 75 222 55Q191 81 132 76L126 112L117 144Z' fill={`url(#${n}hair)`}/><path d='M114 55Q152 28 193 31 M128 60Q172 44 208 38 M218 34Q239 43 244 60' stroke='#94715B' opacity='.48' strokeWidth='3' fill='none' strokeLinecap='round'/></g>}
          <path d={`M139 ${112-(talking?3:0)}Q154 ${103-(talking?3:0)} 174 111 M207 110Q224 ${102-(serious?0:3)} 239 111`} fill='none' stroke={hair} strokeWidth='5.3' strokeLinecap='round'/>
          {[155,222].map((x,i)=><g key={x} transform={`translate(${x} 129) scale(1 ${blink})`}><path d='M-15 0Q-2 -12 14 -2Q0 9 -15 0' fill='#FAF8F0'/><ellipse cx={i?2:3} cy='-1' rx='5.7' ry='6.3' fill='#58402F'/><circle cx={i?2:3} cy='-1' r='3.7' fill='#19252A'/><circle cx='5' cy='-3' r='1.7' fill='white'/><path d='M-15 0Q-2 -12 14 -2' fill='none' stroke='#5F3B30' strokeWidth='2.1' strokeLinecap='round'/></g>)}
          {!brandon&&<g stroke='#263A43' strokeWidth='2.8' fill='#D6EBF1' fillOpacity='.1'><rect x='131' y='115' width='49' height='31' rx='11'/><rect x='199' y='115' width='47' height='31' rx='11'/><path d='M180 125Q190 121 199 125 M131 122L112 115 M246 121L254 119' fill='none'/></g>}
          <path d='M192 123Q190 144 184 157Q182 164 193 166L205 162' stroke={dark} strokeWidth='2.1' strokeLinecap='round' fill='none' opacity='.65'/><path d='M195 131L199 154' stroke={light} strokeWidth='4' strokeLinecap='round' opacity='.8'/>
          {brandon&&<path d='M139 147Q155 153 172 147 M208 147Q223 152 237 146 M154 165Q142 174 149 190 M229 163Q240 173 234 188' fill='none' stroke={dark} strokeWidth='1.4' opacity='.32'/>}
          <path d={`M165 ${serious?184:179}Q190 ${183+talk*2} 218 ${serious?184:178}Q192 ${190+talk*20} 165 ${serious?184:179}Z`} fill='#693429'/>
          {talk>.15&&<path d={`M169 181Q192 185 214 180Q194 ${183+talk*9} 169 181Z`} fill='#F6EEE3'/>}
          <path d={`M173 ${187+talk*5}Q191 ${195+talk*9} 210 ${186+talk*5}`} fill='none' stroke={brandon?'#B46A58':'#914D3D'} strokeWidth='2.6' strokeLinecap='round'/>
        </g>
        <g transform={`translate(0 ${110*(1-hand)}) rotate(${-8*hand} 286 420)`} opacity={hand}>
          <path d='M320 490Q331 444 317 396L286 360L253 383L266 460L286 501Z' fill={brandon?'#1C3C59':'#96C3E3'}/><path d='M258 386L286 366L298 378L268 402Z' fill='#E0F0F8'/>
          <path d='M262 383Q251 369 232 357L207 340Q200 332 210 330L242 340L223 318Q219 310 228 310L254 328L248 306Q248 298 256 301L272 327L276 314Q282 309 285 318L288 342Q295 362 283 373Z' fill={`url(#${n}skin)`} stroke={dark} strokeWidth='.8'/><path d='M239 342L259 350M251 328L267 340M261 333L274 339' stroke={dark} opacity='.45' fill='none'/>
        </g>
      </g>
    </g>
  </svg>;
}

function Person({brandon,frame,speaker,phase,scene}:{brandon:boolean;frame:number;speaker:number;phase:number;scene:number}) {
  const active=speaker===Number(brandon);
  const emphasis=active?fade(phase,0,12):0;
  const w=329+emphasis*12;
  const left=brandon?950-emphasis*6:1-emphasis*6;
  const entrance=pop(frame,brandon?27:22);
  return <>
    <div style={{position:'absolute',left,top:141-emphasis*9,width:w,height:w*520/360,opacity:entrance,transform:`translateX(${(1-entrance)*(brandon?65:-65)}px)`,filter:'drop-shadow(0 9px 9px #14364A17)'}}><Avatar brandon={brandon} frame={frame} talking={active} phase={phase} serious={scene===3}/></div>
    <div data-fm-element={brandon?'Brandon | Mentor':'Ravish | New Employee'} data-fm-type='text' style={{position:'absolute',left:brandon?975:28,top:595,width:277,height:87,boxSizing:'border-box',background:active?navy:'#FFFFFFF7',borderLeft:`5px solid ${active?'#4DD7BF':'#A7BFC8'}`,color:active?'white':navy,borderRadius:15,boxShadow:'0 10px 30px #17394F26',padding:'13px 19px',display:'flex',alignItems:'center',justifyContent:'space-between',opacity:entrance,transform:`translateY(${(1-entrance)*25}px)`,zIndex:4}}>
      <div><div style={{fontSize:25,fontWeight:760}}>{brandon?'Brandon':'Ravish'}</div><div style={{fontSize:17,marginTop:4,color:active?'#C1E8E6':'#526D7E'}}>{brandon?'Mentor':'New Employee'}</div></div>
      {active&&<div style={{display:'flex',gap:4,alignItems:'center'}}>{range(4).map(i=><div key={i} style={{width:4,height:7+Math.abs(Math.sin(frame*.34+i))*18,borderRadius:4,background:'#50D4BE'}}/>)}</div>}
    </div>
  </>;
}

function GiftArt({f,outgoing=false}:{f:number;outgoing?:boolean}) {
  const p=pop(f,10);
  return <svg data-fm-element={outgoing?'Corporate gift for a client':'Client gift hamper'} data-fm-type='image' width='100%' height='100%' viewBox='0 0 515 235'>
    <defs><linearGradient id='nvGift' x2='1' y2='1'><stop stopColor='#329C9D'/><stop offset='1' stopColor='#076069'/></linearGradient><linearGradient id='nvBasket' x2='0' y2='1'><stop stopColor='#D6AF7A'/><stop offset='1' stopColor='#A96D3A'/></linearGradient></defs>
    <rect width='515' height='235' rx='18' fill='#E7F2F2'/><path d='M0 176H515V235H0Z' fill='#DCC6A7'/><path d='M0 186H515 M0 215H515' stroke='#C5A785' opacity='.46'/>
    <g transform={`translate(${(1-pop(f))*-100} 0)`}><ellipse cx='217' cy='214' rx='135' ry='13' fill='#6D503A' opacity='.17'/>
      {!outgoing&&<g><path d='M104 136C97 32 315 22 319 136' stroke='#A77543' strokeWidth='13' fill='none'/><rect x='125' y='74' width='38' height='79' rx='7' fill='#315B4D' transform='rotate(-14 144 114)'/><rect x='122' y='102' width='35' height='30' rx='2' fill='#F2D7A4'/><rect x='270' y='78' width='46' height='82' rx='8' fill='#C48752' transform='rotate(11 290 117)'/><circle cx='291' cy='113' r='13' fill='#F5E5C6'/></g>}
      <rect x='160' y='79' width='110' height='109' rx='4' fill='url(#nvGift)'/><rect x='154' y='68' width='122' height='27' rx='4' fill='#228E92'/><rect x='207' y='68' width='17' height='120' fill='#F8D8A0'/><path d='M215 69Q148 60 174 38Q200 25 215 69Q234 23 257 42Q276 62 215 69' stroke='#D7A458' strokeWidth='8' fill='none'/>
      {!outgoing&&<g><path d='M89 133H338L318 210H109Z' fill='url(#nvBasket)'/><path d='M92 144H334M96 159H332M102 176H326M105 193H321' stroke='#E6C393' strokeWidth='5'/>{range(12).map(i=><path key={i} d={`M${100+i*20} 136L${117+i*17} 207`} stroke='#A97748' strokeWidth='4' opacity='.8'/>)}<rect x='85' y='125' width='257' height='17' rx='8' fill='#B0804D'/><path d='M205 127V210' stroke='#13878A' strokeWidth='22'/><path d='M206 130Q144 101 161 145Q171 158 206 130Q260 105 257 140Q252 163 206 130' fill='#16898A'/></g>}
    </g>
    <g transform={`translate(${(1-p)*95} 0) rotate(-8 391 133)`} opacity={p}><rect x='319' y='87' width='166' height='105' rx='8' fill='#6A5742' opacity='.15'/><rect x='313' y='80' width='166' height='105' rx='8' fill='#FFFCF5'/><path d='M330 96H462V169H330Z' fill='none' stroke='#C8A373'/><text x='396' y='127' textAnchor='middle' fontFamily='Georgia,serif' fontStyle='italic' fontSize='22' fill='#355962'>{outgoing?'For our client':'Thank you!'}</text><path d='M368 144H424' stroke='#C5A170' strokeWidth='2'/></g>
  </svg>;
}

function Dining({luxury}:{luxury:boolean}) {
  return <svg data-fm-element={luxury?'Luxury dinner':'Business lunch'} data-fm-type='image' viewBox='0 0 264 166' width='100%' height='100%'>
    <rect width='264' height='166' rx='15' fill={luxury?'#23374B':'#CEE6E5'}/><rect x='14' y='10' width='236' height='96' rx='7' fill={luxury?'#17263A':'#E6F1EE'}/>
    {range(5).map(i=><g key={i}><rect x={23+i*48} y={luxury?50-i%3*12:24} width='31' height={luxury?56+i%3*12:81} fill={luxury?'#3B5268':'#CAE1E6'}/>{luxury&&range(3).map(j=><path key={j} d={`M${27+i*48} ${57+j*14}h17`} stroke='#E8BE7E' strokeWidth='3'/>)}</g>)}
    {luxury?<g stroke='#E5C993' strokeWidth='2' fill='#F6DE9D'><path d='M132 0V25 M95 25Q132 57 169 25 M110 25Q132 48 154 25' fill='none'/>{range(5).map(i=><circle key={i} cx={96+i*18} cy={24+(i%2)*9} r='4'/>)}</g>:<g><path d='M132 0V20' stroke='#617C81' strokeWidth='3'/><path d='M105 43L119 20H145L160 43Z' fill='#508482'/><ellipse cx='133' cy='43' rx='27' ry='5' fill='#FFF1C9'/></g>}
    {[0,1].map(i=><g key={i} transform={i?'translate(264 0) scale(-1 1)':undefined}><path d='M26 151V105Q23 85 52 82H70Q88 89 94 131L91 152Z' fill={i?'#315369':'#608EA7'}/><path d='M49 90V73H69V93L63 105Z' fill='#B57851'/><ellipse cx='61' cy='62' rx='21' ry='26' fill={i?'#B6744D':'#DFA17A'}/><path d='M41 68Q29 34 60 33Q82 32 83 51L76 50L66 46L54 56L49 69Z' fill='#443731'/><circle cx='73' cy='60' r='2' fill='#293535'/><path d='M61 112L92 124L112 109' stroke={i?'#315369':'#608EA7'} strokeWidth='14' fill='none' strokeLinecap='round'/><circle cx='112' cy='109' r='6' fill='#C88962'/></g>)}
    <path d='M49 130H215L236 166H28Z' fill={luxury?'#FAF0E1':'#CAA887'}/><ellipse cx='91' cy='135' rx='28' ry='7' fill='#FEFFFF'/><ellipse cx='174' cy='135' rx='28' ry='7' fill='#FEFFFF'/><ellipse cx='91' cy='133' rx='15' ry='5' fill='#7DA377'/><ellipse cx='174' cy='133' rx='15' ry='5' fill='#AC7653'/>
    {luxury?<g><path d='M132 128V99' stroke='#F4C66D' strokeWidth='4'/><path d='M132 100Q123 94 132 85Q141 94 132 100' fill='#FFD984'/></g>:<path d='M120 144L147 138L157 150L126 155Z' fill='#F7FAFB'/>}
  </svg>;
}

function Tickets({f}:{f:number}) {
  const p=pop(f,9);
  return <svg data-fm-element='VIP tickets and pending supplier proposal' data-fm-type='image' width='100%' height='100%' viewBox='0 0 540 225'>
    <rect width='540' height='225' rx='18' fill='#E8EFF1'/><path d='M0 184L540 113V225H0Z' fill='#D8E5E8'/>
    <g transform='rotate(7 407 120)'><rect x='326' y='29' width='176' height='178' rx='7' fill='#C2D2D7'/><rect x='319' y='20' width='176' height='178' rx='7' fill='white'/><text x='337' y='49' fill={navy} fontWeight='700' fontSize='16'>Supplier proposal</text><path d='M338 65H473 M338 80H458 M338 95H470 M338 110H447' stroke='#B9CFD5' strokeWidth='5'/><rect x='337' y='130' width='138' height='38' rx='6' fill='#FFF0D4'/><text x='406' y='154' textAnchor='middle' fill={amber} fontSize='14' fontWeight='700'>PENDING</text></g>
    <path d='M200 137Q278 210 349 156' fill='none' stroke='#CE8B31' strokeWidth='3' strokeDasharray='230' strokeDashoffset={230*(1-ease(f,65,105))}/>
    {[0,1].map(i=><g key={i} opacity={p} transform={`translate(${126+i*23} ${98+i*22}) rotate(${i?9:-12}) scale(${p}) translate(-110 -50)`}><rect width='221' height='105' rx='11' fill={i?'#163A57':'#157D80'}/><path d='M166 7V98' stroke='#fff' opacity='.65' strokeDasharray='5 5'/><text x='18' y='47' fill='#FFE1A6' fontSize='35' fontWeight='800'>VIP</text><text x='18' y='73' fill='white' fontSize='15' letterSpacing='2'>CONCERT</text><path d='M18 84H139' stroke='#93B8C5'/>{range(8).map(j=><path key={j} d={`M${178+j*4} 16V87`} stroke='#E7F4F4' strokeWidth={j%3?1:2.7}/>)}</g>)}
  </svg>;
}

function Row({icon,text,f,delay,warm=false,selected=false}:{icon:string;text:string;f:number;delay:number;warm?:boolean;selected?:boolean}) {
  const p=pop(f,delay);
  return <div data-fm-element={text} data-fm-type='object' style={{display:'flex',alignItems:'center',gap:14,background:warm?'#FFF1DC':selected?'#DDF4EE':'#F0F6F7',border:`1px solid ${warm?'#EFD3AA':selected?'#A2DED1':'#E2ECEE'}`,borderRadius:13,padding:'11px 15px',minHeight:56,boxSizing:'border-box',opacity:p,transform:`translateX(${(1-p)*29}px)`}}><div style={{display:'flex',flexShrink:0}}><Icon kind={icon} size={29} color={warm?amber:teal}/></div><span style={{fontSize:19.5,fontWeight:650,lineHeight:1.24,color:warm?'#86521D':navy}}>{text}</span></div>;
}

function IntroPanel({f}:{f:number}) {
  const p=pop(f,33);
  return <div style={{textAlign:'center',marginTop:18}}>
    <div data-fm-element='Gifts and Invitations Policy document' data-fm-type='object' style={{width:224,height:242,margin:'0 auto',borderRadius:13,background:'white',boxSizing:'border-box',boxShadow:'0 15px 35px #183A5122',border:'1px solid #DDE9EB',padding:22,textAlign:'left',opacity:p,transform:`rotate(-4deg) translateY(${(1-p)*45+Math.sin(f/35)*3}px)`}}>
      <Icon kind='policy' size={44}/><div style={{fontSize:23,fontWeight:760,lineHeight:1.17,marginTop:10,color:navy}}>Gifts and<br/>Invitations<br/>(G&I) Policy</div><div style={{height:3,width:48,background:teal,marginTop:14}}/><div style={{fontSize:13,color:'#5D7889',marginTop:12}}>Version 1.0</div>
    </div>
    <div data-fm-element='Policy introduction question' data-fm-type='speech-bubble' style={{marginTop:26,background:'#E6F4F2',padding:'17px 22px',borderRadius:16,color:navy,fontSize:21,fontWeight:650,lineHeight:1.35}}>{f<192?'How do I know what’s appropriate?':'Let’s look at four workplace examples.'}</div>
    <div style={{display:'flex',justifyContent:'center',gap:18,marginTop:19,opacity:fade(f,194,215)}}>{['gift','food','ticket','policy'].map((kind,i)=><div key={kind} style={{opacity:pop(f,195+i*12),display:'flex'}}><Icon kind={kind} size={32}/></div>)}</div>
  </div>;
}

function ScenarioPanel({scene,f}:{scene:number;f:number}) {
  const p=pop(f,2);
  const giftSwap=ease(f,149,171);
  const givingSwap=ease(f,162,184);
  const contact=ease(f,357,376);
  return <div data-fm-element={headings[scene]} data-fm-type='object' style={{position:'absolute',left:330,top:89,width:620,height:577,boxSizing:'border-box',background:'#FFFFFFFB',borderRadius:27,padding:'27px 30px',boxShadow:'0 17px 50px #17364B24',overflow:'hidden',opacity:p,transform:`translateY(${(1-p)*35}px) scale(${.975+.025*p})`,zIndex:3}}>
    <div style={{display:'flex',gap:12,alignItems:'center'}}><span style={{fontSize:15,fontWeight:800,color:teal,letterSpacing:2.1}}>{scene===0?'POLICY OVERVIEW':scene===5?'KEY TAKEAWAYS':`SCENARIO 0${scene}`}</span><div style={{height:1,flex:1,background:'#D6E5E7'}}/><span style={{fontSize:15,fontWeight:650,color:'#728995'}}>{scene>0&&scene<5?`0${scene} / 04`:'G&I POLICY'}</span></div>
    <div data-fm-element='Chapter title' data-fm-type='text' style={{fontSize:scene===5?32:35,fontWeight:770,color:navy,letterSpacing:-1.1,lineHeight:1.15,marginTop:12}}>{headings[scene]}</div>
    {scene===0&&<IntroPanel f={f}/>}
    {scene===1&&<>
      <div style={{fontSize:21.5,color:'#486476',marginTop:17,lineHeight:1.4}}>A client sends a thank-you hamper.<br/><b style={{color:navy}}>Can I keep it?</b></div>
      <div style={{position:'absolute',left:30,right:30,top:188,height:268,opacity:1-giftSwap,transform:`scale(${1-.08*giftSwap})`}}><GiftArt f={f}/></div>
      <div style={{position:'absolute',left:30,right:30,top:194,opacity:giftSwap}}>
        <div style={{fontSize:20,color:teal,fontWeight:750,marginBottom:13}}>Before accepting, consider:</div>
        <div style={{display:'grid',gap:12}}><Row icon='tag' text='The value of the gift' f={f} delay={175} selected={f<252}/><Row icon='calendar' text='When it is being offered' f={f} delay={229} selected={f>=252&&f<305}/><Row icon='people' text='Your business relationship' f={f} delay={278} selected={f>=305}/></div>
        <div style={{marginTop:22,padding:'15px 18px',display:'flex',gap:12,alignItems:'center',background:'#E3F5EF',borderRadius:13,color:teal,fontSize:19,fontWeight:700,opacity:fade(f,330,350)}}><Icon kind='policy' size={29}/>Check the policy before accepting.</div>
      </div>
    </>}
    {scene===2&&<>
      <div style={{fontSize:21,color:'#486476',marginTop:15,fontWeight:600}}>A working lunch or a luxury dinner?</div>
      <div style={{position:'absolute',left:30,right:30,top:147,display:'flex',gap:16}}>{[false,true].map((luxury,i)=>{const q=pop(f,i?75:8);return <div key={i} style={{width:272,opacity:q,transform:`translateX(${(1-q)*(i?40:-40)}px)`}}><div style={{height:166}}><Dining luxury={luxury}/></div><div style={{textAlign:'center',fontSize:17,fontWeight:700,color:luxury?amber:navy,marginTop:4}}>{luxury?'Luxury dinner':'Business lunch'}</div></div>;})}</div>
      <div style={{position:'absolute',left:30,right:30,top:357,display:'grid',gap:8}}><Row icon='ask' text='Is there a genuine business purpose?' f={f} delay={170}/><Row icon='search' text='Is the cost reasonable?' f={f} delay={230}/><Row icon='warning' text='Could it influence your judgment?' f={f} delay={286} warm/></div>
    </>}
    {scene===3&&<>
      <div style={{fontSize:21,lineHeight:1.4,color:'#486476',marginTop:15}}>A supplier offers two VIP tickets.<br/><b style={{color:navy}}>Their proposal is under review.</b></div>
      <div style={{position:'absolute',left:30,right:30,top:171,height:219}}><Tickets f={f}/></div>
      <div data-fm-element='Potential conflict of interest' data-fm-type='object' style={{position:'absolute',left:30,right:30,top:402,padding:'16px 18px',borderRadius:15,background:'#FFF0D7',border:'1px solid #EDC991',display:'flex',gap:14,alignItems:'center',opacity:fade(f,190,210),transform:`translateY(${(1-pop(f,190))*20}px)`}}><Icon kind='warning' size={40} color={amber}/><div><div style={{fontSize:22,fontWeight:750,color:'#875015'}}>Potential conflict of interest</div><div style={{fontSize:17.5,marginTop:5,color:'#795B31'}}>Appearances matter, even if you are impartial.</div></div></div>
      <div style={{position:'absolute',left:33,bottom:28,display:'flex',gap:10,alignItems:'center',fontWeight:700,fontSize:18,color:teal,opacity:fade(f,335,357)}}><Icon kind='ask' size={26}/>Seek guidance from Team Compliance.</div>
    </>}
    {scene===4&&<>
      <div style={{position:'absolute',left:30,right:30,top:120,opacity:1-givingSwap}}><div style={{fontSize:22,color:'#486476',lineHeight:1.4}}>What if I’m arranging a gift for a client?</div><div style={{height:288,marginTop:19}}><GiftArt f={f} outgoing/></div><div style={{fontSize:18,color:teal,fontWeight:700,textAlign:'center',marginTop:7}}>Check before making arrangements.</div></div>
      <div style={{position:'absolute',left:30,right:30,top:119,opacity:givingSwap*(1-contact)}}><div style={{fontSize:21,color:teal,fontWeight:750,marginBottom:16}}>Before giving or accepting:</div><div style={{display:'grid',gap:12}}><Row icon='policy' text='1. Consult the G&I Policy' f={f} delay={180} selected={f<231}/><Row icon='search' text='2. Assess the circumstances' f={f} delay={218} selected={f>=231&&f<260}/><Row icon='approval' text='3. Check approval requirements' f={f} delay={250} selected={f>=260&&f<302}/><Row icon='record' text='4. Check reporting and recording requirements' f={f} delay={285} selected={f>=302}/></div><div style={{fontSize:17,color:'#66818E',marginTop:21}}>Refer to the full policy for applicable requirements.</div></div>
      <div data-fm-element='Contact Team Compliance' data-fm-type='object' style={{position:'absolute',left:30,right:30,top:120,opacity:contact,transform:`translateY(${(1-contact)*25}px)`}}><div style={{fontSize:24,fontWeight:750,color:navy}}>When unsure, ask Team Compliance.</div><div style={{marginTop:22,borderRadius:16,overflow:'hidden',border:'1px solid #D3E4E7'}}><div style={{display:'flex',alignItems:'center',gap:12,padding:17,background:'#E5F4F1',color:teal,fontSize:20,fontWeight:700}}><Icon kind='mail' size={28}/>New message</div><div style={{padding:20,fontSize:18,color:'#4B6878',lineHeight:1.5}}><div style={{paddingBottom:14,borderBottom:'1px solid #D8E6E9'}}>To: <b style={{color:navy}}>Team Compliance</b></div><div style={{padding:'14px 0',borderBottom:'1px solid #D8E6E9'}}>Subject: Gifts & Invitations Policy</div><div style={{paddingTop:17}}>Could you please advise me before I arrange a gift for a client?</div></div></div></div>
    </>}
    {scene===5&&<div style={{marginTop:24,display:'grid',gap:13}}>
      {[['pause','PAUSE','Consider the circumstances.'],['policy','CHECK','Refer to the policy.'],['ask','ASK','Seek guidance when unsure.']].map(([icon,label,copy],i)=>{const q=pop(f,[12,57,101][i]);return <div key={label} data-fm-element={label} data-fm-type='object' style={{display:'flex',alignItems:'center',gap:19,background:i===2?'#E0F4EF':'#F0F6F7',borderRadius:17,padding:'17px 20px',opacity:q,transform:`translateX(${(1-q)*35}px)`}}><div style={{display:'grid',placeItems:'center',width:58,height:58,background:'white',borderRadius:16}}><Icon kind={icon} size={38}/></div><div><div style={{fontSize:22,color:teal,fontWeight:800,letterSpacing:1.6}}>{label}</div><div style={{fontSize:19.5,color:'#355368',marginTop:4}}>{copy}</div></div></div>;})}
      <div data-fm-element='Integrity starts with you' data-fm-type='text' style={{fontSize:25,fontWeight:760,color:navy,marginTop:13,textAlign:'center',opacity:fade(f,181,207)}}>Integrity starts with you.</div>
    </div>}
  </div>;
}

function TitleCard({f,closing=false}:{f:number;closing?:boolean}) {
  const p=pop(f,0);
  return <div data-fm-element={closing?'Compliance contact card':'Opening title card'} data-fm-type='background' style={{position:'absolute',inset:0,background:'linear-gradient(118deg,#09233B 0%,#123A55 70%,#10545D 100%)',overflow:'hidden',color:'white',fontFamily:font}}>
    <svg width='1280' height='720' style={{position:'absolute',inset:0}}><defs><linearGradient id='nvWave' x2='1' y2='1'><stop stopColor='#42C9BB' stopOpacity='.2'/><stop offset='1' stopColor='#32AFA9' stopOpacity='.02'/></linearGradient></defs><circle cx='1170' cy='80' r={390+Math.sin(f/55)*10} fill='url(#nvWave)'/>{range(7).map(i=><circle key={i} cx='1155' cy='35' r={190+i*43+Math.sin(f/48)*6} fill='none' stroke='#6BE0CF' opacity={.055+i*.014} strokeWidth='1.5'/>)}<path d='M0 625Q380 745 730 645T1280 605V720H0Z' fill='#43B7AD' opacity='.09'/><path d='M0 674Q375 746 740 683T1280 650' stroke='#56CDBD' opacity='.18' strokeWidth='2' fill='none'/></svg>
    <div style={{position:'absolute',left:85,top:68,display:'flex',gap:16,alignItems:'center'}}><div style={{width:45,height:45,display:'grid',placeItems:'center',border:'1px solid #6ACBC5',borderRadius:12}}><Icon kind='approval' color='#8AE4D9' size={31}/></div><div style={{fontSize:22,fontWeight:650}}>Intercontinental Trust Limited</div></div>
    {closing?<div style={{position:'absolute',left:85,right:75,top:170,opacity:.85+.15*p,transform:`translateY(${(1-p)*12}px)`}}><div style={{fontSize:19,letterSpacing:3,fontWeight:750,color:'#8ADFD4'}}>GIFTS AND INVITATIONS (G&I) POLICY</div><div data-fm-element='Integrity starts with you.' data-fm-type='text' style={{fontSize:66,fontWeight:770,letterSpacing:-2.5,marginTop:19}}>Integrity starts with you.</div><div style={{width:84,height:5,background:'#4AC6B8',borderRadius:3,margin:'30px 0'}}/><div style={{fontSize:23,fontWeight:650,color:'#C8E7E8'}}>Team Compliance</div><div data-fm-element='Official Compliance email address' data-fm-type='text' style={{display:'flex',alignItems:'center',gap:16,marginTop:17,fontSize:36,fontWeight:650,letterSpacing:-.6}}><Icon kind='mail' color='#7CDED1' size={42}/>teamcompliance@intercontinentaltrust.com</div><div style={{marginTop:48,color:'#B9D8DD',fontSize:19}}>For guidance, consult the full policy or contact Team Compliance.</div></div>:<div style={{position:'absolute',left:85,right:85,top:195,opacity:.72+.28*p,transform:`translateY(${(1-p)*22}px)`}}><div style={{fontSize:19,fontWeight:720,letterSpacing:3.4,color:'#84DED1'}}>A CONVERSATION WITH BRANDON AND RAVISH</div><div data-fm-element='Gifts & Invitations Policy' data-fm-type='text' style={{fontSize:77,fontWeight:780,letterSpacing:-3.2,lineHeight:1.1,marginTop:22}}>Gifts & Invitations<br/>Policy</div><div style={{display:'flex',alignItems:'center',gap:20,marginTop:30}}><div style={{width:68,height:4,background:'#59D3C3'}}/><div style={{fontSize:31,color:'#C9E9ED',fontWeight:500}}>Making the Right Choices</div></div></div>}
  </div>;
}

function Progress({frame,scene,accent}:{frame:number;scene:number;accent:string}) {
  return <div data-fm-element='Chapter progress' data-fm-type='object' style={{position:'absolute',bottom:0,left:0,right:0,height:5,display:'flex',gap:3,zIndex:5}}>{starts.slice(0,-1).map((s,i)=><div key={s} style={{flex:starts[i+1]-s,background:'#B6CDD2'}}><div style={{width:`${100*fade(frame,s,starts[i+1])}%`,height:'100%',background:i===scene?'#2BB9A7':accent}}/></div>)}</div>;
}

export function NewVideo({accentColor=teal}:NewVideoProps) {
  const frame=useCurrentFrame();
  const {fps,durationInFrames}=useVideoConfig();
  const scene=Math.max(0,starts.filter(s=>s<=frame).length-1);
  const f=frame-starts[scene];
  const index=cues.filter(s=>s<=frame).length-1;
  const phase=index>=0?frame-cues[index]:0;
  const speaker=index>=0&&frame<ends[index]?index%2:-1;
  const intro=1-ease(frame,Math.round(fps*1.25),Math.round(fps*1.8));
  const outro=ease(frame,durationInFrames-5*fps-12,durationInFrames-5*fps);
  const visibleScene=Math.min(scene,5);
  return <AbsoluteFill data-fm-element='Gifts & Invitations Policy — 87 second conversation' data-fm-type='background' style={{background:navy,fontFamily:font,color:navy,overflow:'hidden'}}>
    {/* flowmotion-narration: Brandon @ f2430 [id:nar-1880c38c] */}
    <Sequence from={2430} layout="none" name="Narration: Brandon">
      <Audio src={staticFile("narration/Brandon-f2430.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Ravish @ f2262 [id:nar-12954778] */}
    <Sequence from={2262} layout="none" name="Narration: Ravish">
      <Audio src={staticFile("narration/Ravish-f2262.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Brandon @ f1854 [id:nar-b56f3345] */}
    <Sequence from={1854} layout="none" name="Narration: Brandon">
      <Audio src={staticFile("narration/Brandon-f1854.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Ravish @ f1724 [id:nar-30de8ef7] */}
    <Sequence from={1724} layout="none" name="Narration: Ravish">
      <Audio src={staticFile("narration/Ravish-f1724.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Brandon @ f1471 [id:nar-cdf5c532] */}
    <Sequence from={1471} layout="none" name="Narration: Brandon">
      <Audio src={staticFile("narration/Brandon-f1471.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Ravish @ f1236 [id:nar-b63088a6] */}
    <Sequence from={1236} layout="none" name="Narration: Ravish">
      <Audio src={staticFile("narration/Ravish-f1236.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Brandon @ f978 [id:nar-6416534e] */}
    <Sequence from={978} layout="none" name="Narration: Brandon">
      <Audio src={staticFile("narration/Brandon-f978.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Ravish @ f810 [id:nar-fd056194] */}
    <Sequence from={810} layout="none" name="Narration: Ravish">
      <Audio src={staticFile("narration/Ravish-f810.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Brandon @ f552 [id:nar-061e6987] */}
    <Sequence from={552} layout="none" name="Narration: Brandon">
      <Audio src={staticFile("narration/Brandon-f552.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Ravish @ f410 [id:nar-c4961f94] */}
    <Sequence from={410} layout="none" name="Narration: Ravish">
      <Audio src={staticFile("narration/Ravish-f410.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Brandon @ f209 [id:nar-5403ec45] */}
    <Sequence from={209} layout="none" name="Narration: Brandon">
      <Audio src={staticFile("narration/Brandon-f209.mp3")} />
    </Sequence>
    {/* flowmotion-narration: Ravish @ f24 [id:nar-3d91d607] */}
    <Sequence from={24} layout="none" name="Narration: Ravish">
      <Audio src={staticFile("narration/Ravish-f24.mp3")} />
    </Sequence>
    {outro<1&&<div style={{position:'absolute',inset:0,overflow:'hidden'}}>
      <div style={{position:'absolute',inset:0,transform:`scale(${1.015+.009*Math.sin(frame/220)})`}}><Office frame={frame}/></div>
      <div style={{position:'absolute',inset:0,background:'linear-gradient(0deg,#102E4921,#FFFFFF05 70%)'}}/>
      <div data-fm-element='Corporate header' data-fm-type='text' style={{position:'absolute',top:0,left:0,right:0,height:61,display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 43px',background:'#FFFFFFF4',color:navy,boxShadow:'0 1px 12px #16364B0A'}}><div style={{display:'flex',gap:12,alignItems:'center'}}><Icon kind='approval' size={30} color={accentColor}/><span style={{fontWeight:720,fontSize:19}}>Intercontinental Trust Limited</span></div><div style={{display:'flex',alignItems:'center',gap:12,fontWeight:650,fontSize:17,color:'#496476'}}><span style={{width:7,height:7,background:accentColor,borderRadius:8}}/>Gifts & Invitations Policy</div></div>
      <Person brandon={false} frame={frame} speaker={speaker} phase={phase} scene={visibleScene}/>
      <Person brandon frame={frame} speaker={speaker} phase={phase} scene={visibleScene}/>
      <div style={{position:'absolute',left:0,right:0,top:579,height:145,background:'linear-gradient(172deg,#D9B897,#BE9571)',borderTop:'6px solid #F1D9B8',boxShadow:'0 -5px 20px #503D2E10',zIndex:2}}><div style={{height:22,background:'#FFF5DE22',marginTop:38}}/></div>
      <ScenarioPanel scene={visibleScene} f={f}/>
      <Progress frame={frame} scene={visibleScene} accent={accentColor}/>
    </div>}
    {intro>0&&<div style={{position:'absolute',inset:0,opacity:intro,zIndex:8}}><TitleCard f={frame}/></div>}
    {outro>0&&<div style={{position:'absolute',inset:0,opacity:outro,zIndex:9}}><TitleCard f={Math.max(0,frame-2448)} closing/></div>}
    {[2142,2187,2231].map(start=><Sequence key={start} from={start} durationInFrames={35}><Audio src={staticFile('chime.wav')} volume={.075}/></Sequence>)}
  </AbsoluteFill>;
}
