import { I,M,T,S,X,Y,Z,point,Stage,type Mat,type V } from './SiteRenderer.js';
import { random } from 'flowmotion';
const yellow='#ffbc08',gold='#e58b00',navy='#203a51',blue='#2678ad',orange='#ff641e',silver='#e1ebdc',skin='#d98d59',hair='#512e24',dark='#172c39';
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const blend=(a:V,b:V,t:number):V=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
export function helmet(s:Stage,m:Mat,detail=false){
  s.add('dome',M(m,T(0,.01,0),S(1.035,.86,.92)),yellow,.4,45);
  s.cyl(m,[0,.005,.055],[1.095,.105,1.01],gold,.24);
  s.cyl(m,[0,.067,.055],[1.1,.07,1.015],'#ffcf25',.36);
  s.box(m,[0,.014,.77],[1.65,.105,.72],yellow,'soft',.36);
  for(const x of [-.44,0,.44])s.ball(m,[x,.49,0],[.092,.395-Math.abs(x)*.16,.73-Math.abs(x)*.13],'#ffcd26',.31);
  for(const side of [-1,1]){
    s.box(m,[side*.98,.13,.09],[.17,.22,.32],gold,'box');
    s.box(m,[side*.995,.16,.09],[.16,.12,.24],yellow,'box');
  }
  s.box(m,[0,.315,.88],[.35,.25,.052],'#fff1bc','soft',.2);
  s.box(m,[0,.315,.913],[.19,.05,.018],'#208269');s.box(m,[0,.315,.914],[.05,.18,.018],'#208269');
  if(detail){
    s.cyl(m,[0,-.056,0],[.85,.045,.77],'#493725');
    s.cyl(m,[0,-.084,0],[.68,.04,.61],navy);
    for(let i=0;i<4;i++){
      const strap=M(m,Y(i*45));s.box(strap,[0,-.12,0],[.115,.05,1.46],'#cdd5ce');
    }
    s.cyl(m,[0,-.155,0],[.23,.07,.22],'#627c85');
    s.box(m,[0,-.13,-.72],[.55,.15,.13],dark);
  }
}
function rim(s:Stage,m:Mat,w:number,h:number,color:string,r:number){
  const pts:V[]=[];
  for(let i=0;i<=32;i++){
    const a=i*Math.PI/16,c=Math.cos(a),b=Math.sin(a);
    pts.push([w*Math.sign(c)*Math.pow(Math.abs(c),.66),h*Math.sign(b)*Math.pow(Math.abs(b),.66),0]);
  }
  s.line(m,pts,r,color,.34);
}
export function eyewear(s:Stage,m:Mat,product=false){
  for(const side of [-1,1]){
    const lens=M(m,T(side*.447,0,0),Y(side*10));
    s.box(lens,[0,0,0],[.855,.556,.078],'#a6ecff','soft',.52,.17);
    rim(s,lens,.427,.276,product?'#127aa5':'#578293',.031);
    s.rod(lens,[-.31,.243,.006],[.31,.243,.006],.042,navy,.3,true);
    s.rod(lens,[-.29,.165,.045],[-.095,.19,.045],.014,'#ecffff',.5,true);
    const arm=M(m,T(side*.864,.12,-.02),Y(side*4));
    s.rod(arm,[0,0,0],[side*.12,-.03,-.8],.047,navy,.22,true);
    s.rod(arm,[side*.12,-.03,-.8],[side*.1,-.18,-1.02],.05,'#2aacc6',.25,true);
  }
  s.rod(m,[-.09,.085,.03],[.09,.085,.03],.042,navy,.26,true);
}
export function vest(s:Stage,m:Mat,sweep=0,product=false){
  if(product){s.box(m,[0,0,-.15],[1.4,1.61,.28],'#d74313','soft');}
  for(const side of [-1,1]){
    const panel=M(m,T(side*.355,0,0),Z(-side*2));
    s.box(panel,[0,-.055,0],[.69,1.5,.36],orange,'soft',.19);
    s.box(panel,[side*.09,.61,-.025],[.49,.44,.28],orange,'soft',.18);
    s.box(panel,[-side*.304,-.085,.174],[.026,1.33,.027],'#fb9a3b');
    s.box(panel,[side*.079,.205,.184],[.175,1.095,.035],silver,'box',.33);
    s.box(panel,[side*.079,.205,.206],[.119,1.084,.017],'#b3ced0','box',.43);
    for(const y of [-.22,-.47]){
      s.box(panel,[0,y,.186],[.68,.141,.036],silver,'box',.38);
      s.box(panel,[0,y,.209],[.675,.085,.017],'#b5c9c8','box',.4);
      if(sweep>0&&sweep<1){const x=-.32+sweep*.64;s.box(panel,[x,y,.226],[.102,.115,.011],'#fffce2','soft',.7);}
    }
    s.box(panel,[0,.05,.19],[.405,.28,.05],'#e95518','box');
    s.box(panel,[0,.173,.222],[.427,.074,.027],'#ff8e3a');
    for(let i=0;i<6;i++)s.box(panel,[-.145+i*.058,-.755,.16],[.028,.012,.014],'#ffb061','cube');
  }
  s.box(m,[0,-.125,.192],[.047,1.29,.03],navy);
  s.box(m,[0,.405,.221],[.084,.13,.037],'#d2dddc');
}
export function glove(s:Stage,m:Mat,side:number,flex=0,thumbUp=false){
  const leather='#eda847',palm='#344c5b';
  s.box(m,[0,-.17,0],[.36,.2,.255],navy,'soft');
  s.box(m,[0,-.122,0],[.39,.074,.267],yellow,'box');
  s.box(m,[0,.038,0],[.42,.38,.265],leather,'soft',.21);
  s.box(m,[0,.032,.108],[.33,.263,.079],palm,'soft');
  for(let j=0;j<3;j++)s.box(m,[0,-.035+j*.053,.153],[.25,.013,.008],'#607881','box');
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.096,len=.235-Math.abs(i-1.3)*.027;
    const finger=M(m,T(x,.166,0),Z((1.5-i)*5),X(thumbUp?75:12+flex*38));
    s.rod(finger,[0,0,0],[0,len,0],.054,leather,.16,true);
    const tip=M(finger,T(0,len,0),X(thumbUp?91:12+flex*36));
    s.rod(tip,[0,0,0],[0,.079,0],.052,palm,.17,true);
  }
  const thumb=M(m,T(-side*.17,.02,.012),Z(side*(thumbUp?10:48)),X(7));
  s.rod(thumb,[0,0,0],[0,thumbUp?.34:.22,0],.079,leather,.18,true);
  s.ball(thumb,[0,thumbUp?.345:.225,0],[.078,.08,.076],palm);
}
export function boot(s:Stage,m:Mat){
  s.box(m,[0,.091,.107],[.53,.172,.91],'#202e36','soft',.12);
  for(let j=0;j<6;j++)s.box(m,[0,.044,-.23+j*.137],[.535,.081,.073],'#17232b','box');
  s.box(m,[0,.207,.102],[.505,.257,.845],'#a95b2d','soft',.2);
  s.box(m,[0,.312,-.125],[.482,.477,.471],'#b97239','soft',.21);
  s.box(m,[0,.247,.348],[.511,.234,.372],'#40525d','soft',.26);
  s.box(m,[0,.526,-.13],[.52,.137,.497],dark,'soft');
  s.box(m,[0,.375,.101],[.328,.28,.088],'#744125','soft');
  for(let j=0;j<3;j++){
    const y=.294+j*.073;
    s.rod(m,[-.144,y,.152],[.144,y+.025,.152],.017,'#f1bc64',.1,true);
    s.rod(m,[.144,y,.154],[-.144,y+.025,.154],.015,'#ffcf7a',.1,true);
  }
  s.box(m,[0,.136,.104],[.535,.034,.895],'#d49446','soft');
}
function face(s:Stage,m:Mat,f:number,scene:number,local:number){
  const speak=local<133?smooth(0,7,local)*(1-smooth(122,140,local)):0;
  const syllable=(.34+.33*Math.sin(f*.73)+.22*Math.sin(f*1.21)+.11*Math.sin(f*.32));
  const mouth=.036+speak*(.055+.092*Math.abs(syllable));
  const blink=Math.min(...[63,169,269,356,432,527,660,787,867].map(b=>Math.abs(f-b)));
  const open=.075+.925*smooth(0,3.4,blink);
  const brow=.032*Math.sin(f*.12)+.075*smooth(13,29,local)*(1-smooth(55,79,local));
  s.ball(m,[0,.035,-.14],[.974,1.015,.86],hair,.13);
  for(const side of [-1,1]){
    s.ball(m,[side*.922,-.055,-.015],[.18,.266,.166],skin);
    s.ball(m,[side*.984,-.064,.074],[.108,.167,.099],'#bd6744');
    s.ball(m,[side*.84,.12,.16],[.12,.43,.24],hair);
  }
  s.ball(m,[0,0,0],[.947,.999,.844],skin,.22);
  s.ball(m,[0,-.426,.132],[.824,.654,.733],hair,.12);
  s.ball(m,[0,-.327,.244],[.791,.548,.669],skin,.19);
  for(const side of [-1,1]){
    s.ball(m,[side*.534,-.219,.567],[.302,.25,.246],'#e59761',.16);
    const eye=M(m,T(side*.368,.11,.765),Y(side*13));
    s.ball(eye,[0,0,0],[.234,.249*open,.134],'#fff6e5',.32);
    if(open>.15){
      const e=M(eye,T(-side*.026+.009*Math.sin(f*.062),.002,.112));
      s.ball(e,[0,0,0],[.127,.156*open,.055],'#6d3921',.36);
      s.ball(e,[0,0,.032],[.087,.111*open,.043],'#221b19',.4);
      s.ball(e,[-.037,.052*open,.073],[.037,.04*open,.015],'#ffffff',.64);
      s.ball(e,[.044,-.052*open,.07],[.014,.014,.009],'#fff2cb',.54);
    }
    const eyebrow=M(m,T(side*.378,.437+brow,.752),Z(side*(-7+Math.sin(f*.09)*3)),Y(side*13));
    s.ball(eyebrow,[0,0,0],[.251,.065,.062],hair,.09);
    s.ball(m,[side*.277,-.375,.859],[.25,.083,.087],hair,.11);
    s.ball(m,[side*.65,-.435,.516],[.134,.25,.156],hair,.1);
  }
  s.ball(m,[0,-.055,.826],[.175,.235,.156],skin,.2);
  s.ball(m,[0,-.165,.929],[.218,.154,.17],'#e69965',.29);
  for(const side of [-1,1])s.ball(m,[side*.112,-.231,1.025],[.041,.021,.026],'#a55036');
  const smile=M(m,T(0,-.501,.866));
  s.ball(smile,[0,0,0],[.325,mouth+.061,.053],'#4c2223',.08);
  s.ball(smile,[0,.038,.039],[.264,.045,.026],'#fff7e6',.19);
  if(mouth>.065)s.ball(smile,[0,-mouth*.59,.039],[.174,mouth*.31,.023],'#e77a73',.18);
  for(const side of [-1,1])s.rod(smile,[side*.21,.005,.01],[side*.324,.061,-.018],.032,'#6b3328',.07,true);
  s.ball(m,[0,-.755,.657],[.465,.195,.161],hair,.1);
  eyewear(s,M(m,T(0,.103,.966),S(1.015,1.025,1)));
  helmet(s,M(m,T(0,.61,-.018),X(-3)),false);
  if(scene===1&&local>30&&local<87){
    const a=(local-30)/57;
    s.ball(m,[-.72+1.44*a,1.076,.705],[.035,.125,.022],'#fff6ae',.5,.53);
  }
}
export function supervisor(s:Stage,f:number){
  const scene=Math.floor(f/150),local=f%150;
  const walk=smooth(18,57,f)*(1-smooth(579,615,f));
  const phase=f*.167,step=Math.sin(phase)*walk;
  const bob=Math.abs(Math.sin(phase))*.053*walk+.009*Math.sin(f*.1);
  const nod=(scene===1||scene===3||scene===5)?Math.sin((local-94)*.145)*smooth(89,100,local)*(1-smooth(116,130,local))*5:0;
  const body=M(T(.035*step,bob,0),Y(3.2*step));
  s.shadow(I,.15,-.12,1.04,.62,.22);
  s.shadow(I,.4,-.55,.87,1.22,.085);
  for(const side of [-1,1]){
    const stride=side*step;
    const lift=Math.max(0,Math.cos(phase)*side)*walk*.16;
    const demonstrate=scene===4&&side===1?smooth(66,91,local):0;
    const stay=scene===5&&side===1?1:0;
    const foot:V=[side*.355,lift,.24*stride+.24*(demonstrate+stay)];
    const knee:V=[side*.35,.89+bob*.38,.15*stride+.05+lift*.55];
    const hip:V=[side*.305,1.63+bob,.008];
    s.rod(I,hip,knee,.269,'#263f57',.13,true);
    s.rod(I,knee,[foot[0],foot[1]+.38,foot[2]-.045],.237,'#21394e',.12,true);
    s.box(I,[side*.482,1.19+bob*.5,.064+stride*.084],[.239,.38,.32],'#304c63','soft');
    s.box(I,[side*.482,1.328+bob*.5,.231+stride*.084],[.239,.085,.049],'#45627a');
    s.shadow(I,foot[0],foot[2]+.055,.34,.535,.31-lift*.8,.019);
    boot(s,M(T(...foot),Y(side*7),X(-lift*34)));
  }
  s.box(body,[0,1.626,0],[1.23,.413,.76],navy,'soft');
  s.box(body,[0,1.699,0],[1.29,.17,.79],'#4d3327','soft');
  s.box(body,[0,1.697,.412],[.25,.158,.054],'#b7bfc0');
  s.ball(body,[0,2.411,0],[.776,.973,.51],blue,.2);
  s.cyl(body,[0,3.31,0],[.328,.47,.315],skin);
  s.ball(body,[0,3.108,.028],[.645,.226,.448],'#165581');
  const v=M(body,T(0,2.415,.292),S(1.025,1.04,1));
  vest(s,v,scene===3?clamp((local-37)/57):0);
  for(const side of [-1,1]){
    const collar=M(body,T(side*.197,3.122,.422),Z(side*22));
    s.box(collar,[0,0,0],[.308,.219,.107],'#3e92c3','box');
  }
  s.box(body,[-.359,2.71,.539],[.297,.159,.033],'#faf0d2');
  s.box(body,[-.426,2.707,.56],[.063,.065,.013],'#237c69');
  for(let i=0;i<3;i++)s.box(body,[-.341+i*.044,2.71,.561],[.022,.046,.012],navy,'cube');
  const yaw=2.7*Math.sin(f*.046)-step*2.2;
  const head=M(body,T(0,4.095,0),Y(yaw),X(nod+1.6*Math.sin(f*.074)),Z(-1.7*Math.sin(f*.051)));
  face(s,head,f,scene,local);
  for(const side of [-1,1]){
    const shoulder=point(body,[side*.691,2.995,0]);
    let elbow:V=[side*.862,2.396+bob,-side*step*.16];
    let hand:V=[side*.917,1.916+bob,.185-side*step*.37];
    let angle=side*166,forward=6,flex=.4,thumb=false;
    const gesture=smooth(7,28,local)*(1-smooth(105,132,local));
    if(scene===0&&side===-1){
      const w=smooth(3,24,local)*(1-smooth(75,112,local));
      elbow=blend(elbow,[-1.18,3.04,.22],w);hand=blend(hand,[-1.41+.124*Math.sin(f*.23),3.71,.38],w);angle=mix(angle,15+17*Math.sin(f*.23),w);flex=0;
    }else if((scene===1||scene===2)&&side===-1){
      const tap=scene===1?.07*Math.cos(local*.35):0;
      const target=point(head,scene===1?[-1.078,.404+tap,.428]:[-1.012,-.038,.776]);
      elbow=blend(elbow,[-1.323,3.285,.28],gesture);hand=blend(hand,target,gesture);angle=mix(angle,-25,gesture);forward=gesture*9;flex=.24;
    }else if(scene===3&&side===-1){
      elbow=blend(elbow,[-1.009,2.539,.116],gesture);hand=blend(hand,[-.51,2.505,.697],gesture);angle=mix(angle,-67,gesture);forward=gesture*12;
    }else if(scene===4){
      const g=smooth(2,20,local)*(1-smooth(57,79,local));
      elbow=blend(elbow,[side*.983,2.496,.317],g);hand=blend(hand,[side*.674,3.016,.953],g);angle=mix(angle,side*-12,g);flex=.5+.5*Math.sin(local*.235);
    }else if(scene===5&&side===-1){
      const g=smooth(3,27,local);elbow=blend(elbow,[-1.022,2.486,.299],g);hand=blend(hand,[-1.046,3.038,.895],g);angle=mix(angle,8,g);thumb=g>.55;flex=1;
    }
    s.rod(I,shoulder,elbow,.226,blue,.17,true);
    s.rod(I,elbow,hand,.18,'#266e9c',.16,true);
    const near=blend(elbow,hand,.824);
    s.rod(I,near,hand,.19,'#194b71',.15,true);
    const handMat=M(T(...hand),Z(angle),X(forward),S(1.14));
    glove(s,handMat,side,flex,thumb);
  }
}
function crane(s:Stage,m:Mat){
  const c='#df9227';
  for(const x of [-.27,.27])s.box(m,[x,5.2,0],[.09,10.4,.12],c,'cube');
  for(let j=0;j<13;j++){
    const y=j*.8;s.rod(m,[-.27,y,0],[.27,y+.8,0],.036,c);s.rod(m,[.27,y,0],[-.27,y+.8,0],.036,c);
  }
  s.box(m,[2.85,10.04,0],[10.9,.125,.32],c,'cube');s.box(m,[2.85,10.55,0],[10.9,.095,.23],c,'cube');
  for(let j=0;j<15;j++)s.rod(m,[-2.57+j*.72,10.04,0],[-1.85+j*.72,10.55,0],.035,c);
  s.box(m,[-1.86,9.69,0],[1.24,.65,.78],'#627581');s.box(m,[.44,9.548,0],[.81,.85,.75],'#edd48c');
  s.box(m,[.44,9.606,.39],[.595,.508,.055],'#426678');
  s.rod(m,[0,10.5,0],[0,12.35,0],.081,c);s.rod(m,[0,12.35,0],[7.68,10.51,0],.028,navy);s.rod(m,[0,12.35,0],[-2.44,10.51,0],.028,navy);
  s.rod(m,[6.55,10,0],[6.55,7.078,0],.026,navy);s.box(m,[6.55,7,0],[.219,.27,.19],gold);
}
function excavator(s:Stage,m:Mat){
  s.shadow(m,0,0,2.1,1.1,.28);
  for(const z of [-.62,.62]){
    s.box(m,[0,.395,z],[3.18,.696,.466],'#243945','soft');
    s.box(m,[0,.395,z+.238],[2.887,.493,.05],'#62717a','soft');
    for(let i=0;i<5;i++)s.cyl(M(m,T(-1.084+i*.542,.39,z+.268),X(90)),[0,0,0],[.176,.048,.176],'#354c58');
    for(let j=0;j<13;j++)s.box(m,[-1.393+j*.23,.083,z],[.137,.105,.49],'#172d37','box');
  }
  s.cyl(m,[0,.809,0],[.884,.248,.79],navy);
  s.box(m,[-.26,1.193,0],[2.883,.805,1.713],yellow,'soft',.28);
  s.box(m,[-.9,1.251,.864],[.987,.391,.033],'#d98b17');
  for(let j=0;j<6;j++)s.box(m,[-1.242+j*.134,1.262,.896],[.057,.26,.025],navy);
  s.box(m,[.351,1.984,.191],[1.416,1.419,1.35],navy,'box');
  s.box(m,[.348,2.116,.877],[1.204,.938,.048],'#538a9f','box',.52);
  s.box(m,[.368,2.114,.907],[.078,.987,.04],dark);
  s.box(m,[.325,2.729,.189],[1.55,.177,1.459],yellow);
  s.box(m,[1.071,2.088,.132],[.039,.974,1.074],'#5d95a3');
  s.rod(m,[.918,1.25,-.463],[1.573,3.33,-.463],.224,yellow,.22,true);
  s.rod(m,[1.573,3.33,-.463],[2.988,2.317,-.463],.192,yellow,.22,true);
  s.rod(m,[2.988,2.317,-.463],[2.756,.748,-.463],.157,gold,.22,true);
  s.rod(m,[1.174,1.3,-.263],[1.764,2.97,-.263],.075,'#d6e2d8',.37,true);
  s.box(M(m,T(2.743,.47,-.458),Z(-18)),[0,0,0],[.915,.713,.941],'#5b6463','soft');
  for(const p of [[1.57,3.33,-.212],[2.988,2.317,-.248]] as V[])s.ball(m,p,[.118,.118,.077],navy);
}
export function constructionSite(s:Stage,f:number){
  const travel=13.8*smooth(0,640,f);
  const m=T(0,0,-travel);
  s.box(I,[0,-.167,-12],[85,.29,80],'#b6a38a','cube',.04);
  s.box(I,[0,-.061,-12],[4.719,.122,78],'#819490','cube',.05);
  s.box(I,[0,-.013,-12],[3.76,.03,78],'#6d8e84','cube',.08);
  for(const side of [-1,1]){
    s.box(I,[side*1.847,.009,-12],[.09,.018,78],'#ffe7a3','cube');
    s.box(I,[side*2.225,.06,-12],[.196,.143,78],'#c2b8a4','cube');
  }
  for(let i=-10;i<=6;i++){
    const z=i*2.5+(travel%2.5);
    s.box(I,[0,.007,z],[4.4,.008,.021],'#526e6a','cube');
    for(const side of [-1,1])s.box(I,[side*1.51,.014,z],[.075,.017,.759],'#e0e6c9','cube');
  }
  for(let i=0;i<17;i++){
    const z=7-i*2.85+(travel%2.85);
    for(const side of [-1,1]){
      const x=side*2.59;
      s.box(I,[x,.124,z],[.408,.24,.505],navy,'box');
      s.cyl(I,[x,.693,z],[.079,1.209,.079],'#f17620');
      s.cyl(I,[x,.927,z],[.082,.195,.082],'#fff3cd');
      s.ball(I,[x,1.306,z],[.103,.092,.103],yellow);
      for(const y of [.444,1.069])s.box(I,[x,y,z-1.425],[.126,.118,2.87],y>.8?'#ffc43e':'#e0e7db','box');
    }
  }
  for(let i=0;i<20;i++){
    const x=-36+i*3.8,h=3+random('building'+i)*9;
    s.box(I,[x,h/2,-34-random(i)*9],[3.62,h,4],'#91a7ae','cube');
    if(i%3===0)s.box(I,[x,h+.33,-35],[1.14,.7,1.15],'#94a4aa','cube');
  }
  crane(s,M(T(-10,0,-23),Y(-14),S(1.1)));
  crane(s,M(T(6,0,-27),Y(170),S(1.28)));
  for(const side of [-1,1]){
    const steel=side===-1?'#657e89':'#9b7360';
    for(let i=0;i<7;i++){
      const z=4.5-i*4-(travel%4);
      for(const x of [side*5.35,side*9.8]){
        s.box(I,[x,3.61,z],[.237,7.22,.267],steel,'cube');
        s.box(I,[x,.299,z],[.48,.598,.49],'#aa9d8a','box');
        for(const y of [3.62,7.146])s.box(I,[x,y,z-2],[.275,.264,4.12],steel,'cube');
      }
      for(const y of [3.62,7.146]){
        s.box(I,[side*7.575,y,z],[4.671,.264,.254],steel,'cube');
        s.box(I,[side*7.575,y+.18,z-2],[4.63,.129,4.053],'#aca69a','cube');
      }
      if(i%2===0)s.rod(I,[side*5.35,3.65,z],[side*5.35,7.12,z-4],.073,'#879ba0');
    }
  }
  for(let i=0;i<6;i++){
    const z=-3-i*3+(travel%3);
    for(let j=0;j<3;j++){
      const x=-4.1-j*.24;
      s.rod(I,[x,.13,z],[x,5.177,z],.035,'#b4c1bd');
      for(const y of [1.57,3.17,4.77])s.rod(I,[x,y,z],[x,y,z-3],.04,'#c7c9bb');
    }
    for(const y of [1.53,3.13,4.73])s.box(I,[-4.38,y,z-1.5],[.769,.092,3.03],'#b58d5a','cube');
    s.rod(I,[-4.1,.12,z],[-4.1,3.13,z-3],.033,'#b6c5c7');
  }
  excavator(s,M(T(-5.58,0,-4.15+travel*.15),Y(15),S(.91)));
  for(const side of [-1,1])for(let k=0;k<3;k++){
    const stack=M(m,T(side*(3.77+k*.23),0,1-k*6));
    for(let j=0;j<5;j++)for(let i=0;i<3;i++)s.box(stack,[(i-1)*.296,.116+j*.148,0],[.284,.137,2.303],j%2?'#ba7f48':'#d79b59','box');
    for(const z of [-.72,.72])s.box(stack,[0,.427,z],[.934,.82,.048],'#4f6670','cube');
  }
  for(let i=0;i<4;i++){
    const cone=M(I,T(2.99,0,2.42-i*4+(travel%4)));
    s.box(cone,[0,.056,0],[.491,.112,.491],dark);
    s.add('cone',M(cone,T(0,.41,0),S(.202,.675,.202)),orange,.2);
    s.add('cone',M(cone,T(0,.474,0),S(.117,.145,.117)),'#fff5db',.3);
  }
  const gate=T(0,0,-18+travel*.94);
  for(const side of [-1,1]){
    s.box(gate,[side*3.103,2.61,0],[.348,5.22,.354],navy);
    s.box(gate,[side*3.103,.917,0],[.471,1.834,.47],yellow);
    for(let j=0;j<3;j++)s.box(M(gate,T(side*3.103,.391+j*.493,.244),Z(-25)),[0,0,0],[.486,.153,.027],navy,'cube');
  }
  s.box(gate,[0,5.202,0],[6.55,.439,.427],navy);
  s.box(gate,[0,5.249,.225],[6.45,.088,.035],yellow);
}
export function equipment(s:Stage,index:number,m:Mat,local:number){
  if(index===0)helmet(s,M(m,T(0,-.265,0)),true);
  if(index===1)eyewear(s,M(m,T(0,.046,.25),S(1.15)),true);
  if(index===2)vest(s,M(m,S(1.02)),clamp((local-24)/66),true);
  if(index===3){
    for(const side of [-1,1])glove(s,M(m,T(side*.408,-.157,0),Z(-side*14),Y(-side*13),S(1.74)),side,.21+.18*Math.sin(local*.1));
  }
  if(index===4){
    for(const side of [-1,1])boot(s,M(m,T(side*.391,-.439,-side*.09),Y(side*9-28),S(1.461)));
  }
}
