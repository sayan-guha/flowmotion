import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'flowmotion';

export interface WallJumpProps extends Record<string, unknown> {
  skyColor?: string;
  wallColor?: string;
  figureColor?: string;
}

type Point = [number, number];

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const blendPoint = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill='#ffffff' opacity={0.83}>
      <rect x={-70} y={-12} width={144} height={29} rx={15} />
      <circle cx={-30} cy={-14} r={23} />
      <circle cx={5} cy={-25} r={35} />
      <circle cx={39} cy={-12} r={23} />
    </g>
  );
}

function Tree({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d='M-5 0 L-3 -93 L4 -93 L7 0Z' fill='#668F82' />
      <path d='M0 -42 L-23 -71 M0 -61 L19 -83' stroke='#668F82' strokeWidth={5} strokeLinecap='round' />
      <ellipse cx={0} cy={-110} rx={43} ry={64} fill='#80BDA0' />
      <ellipse cx={-12} cy={-121} rx={28} ry={47} fill='#9DCEAA' />
    </g>
  );
}

function Dust({ x, age, strength }: { x: number; age: number; strength: number }) {
  if (age < 0 || age > 0.53) return null;
  const p = age / 0.53;
  return (
    <g opacity={Math.pow(1 - p, 1.6)}>
      {Array.from({ length: 9 }, (_, i) => {
        const direction = i % 2 === 0 ? -1 : 1;
        const dx = direction * (12 + (i * 17) % 54) * p * strength;
        const dy = Math.sin(p * Math.PI * 0.87) * (8 + (i * 13) % 27) * strength;
        return <circle key={i} cx={x + dx} cy={557 - dy} r={(3 + (i % 4) * 1.7) * (0.65 + p) * strength} fill={i % 2 ? '#FFF3D1' : '#E3C69B'} />;
      })}
    </g>
  );
}

function BrickWall({ color }: { color: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const flicker = 0.5 + 0.28 * Math.sin(time * 13) + 0.22 * Math.sin(time * 21 + 0.7);

  function flamePath(x: number, y: number, w: number, h: number, phase: number) {
    const sway = Math.sin(time * 7.6 + phase) * w * 0.54 + Math.sin(time * 13.8 + phase * 2) * w * 0.17;
    const curl = Math.cos(time * 9.2 + phase) * w * 0.34;
    return `M${x - w} ${y}
      C${x - w * 1.2} ${y - h * 0.23} ${x - w * 0.36 + curl} ${y - h * 0.37} ${x - w * 0.67} ${y - h * 0.61}
      Q${x - w * 0.24} ${y - h * 0.54} ${x - w * 0.22} ${y - h * 0.44}
      C${x + w * 0.08 + curl} ${y - h * 0.69} ${x + sway - w * 0.28} ${y - h * 0.81} ${x + sway} ${y - h}
      C${x + sway + w * 0.04} ${y - h * 0.78} ${x + w * 0.81 + curl} ${y - h * 0.65} ${x + w * 0.55} ${y - h * 0.39}
      Q${x + w * 0.91} ${y - h * 0.46} ${x + w * 0.85} ${y - h * 0.58}
      C${x + w * 1.26} ${y - h * 0.31} ${x + w * 1.06} ${y - h * 0.12} ${x + w} ${y}
      Q${x} ${y + h * 0.11} ${x - w} ${y}Z`;
  }

  const flames = [
    { x: 588, w: 15, h: 48 },
    { x: 606, w: 20, h: 72 },
    { x: 624, w: 19, h: 57 },
    { x: 645, w: 24, h: 94 },
    { x: 666, w: 20, h: 68 },
    { x: 687, w: 21, h: 80 },
    { x: 707, w: 16, h: 51 },
    { x: 720, w: 10, h: 32 },
  ].map((flame, i) => {
    const phase = i * 2.37;
    return {
      ...flame,
      phase,
      height: flame.h * (0.93 + 0.13 * Math.sin(time * 8.4 + phase) + 0.08 * Math.sin(time * 15.1 + phase * 1.3)),
    };
  });

  return (
    <g data-fm-element='Brick wall obstacle' data-fm-type='object'>
      <defs>
        <radialGradient id='wall-fire-halo'>
          <stop offset='0%' stopColor='#FFB21E' stopOpacity={0.8} />
          <stop offset='48%' stopColor='#FF8B20' stopOpacity={0.36} />
          <stop offset='100%' stopColor='#FF6423' stopOpacity={0} />
        </radialGradient>
        <linearGradient id='wall-fire-outer' x1='0' y1='1' x2='0' y2='0'>
          <stop offset='0%' stopColor='#FF8B17' />
          <stop offset='54%' stopColor='#FF531C' />
          <stop offset='100%' stopColor='#E9381A' />
        </linearGradient>
        <linearGradient id='wall-fire-middle' x1='0' y1='1' x2='0' y2='0'>
          <stop offset='0%' stopColor='#FFE24A' />
          <stop offset='65%' stopColor='#FFAB18' />
          <stop offset='100%' stopColor='#FF7617' />
        </linearGradient>
        <linearGradient id='wall-fire-core' x1='0' y1='1' x2='0' y2='0'>
          <stop offset='0%' stopColor='#FFF9CB' />
          <stop offset='100%' stopColor='#FFE44B' />
        </linearGradient>
        <linearGradient id='wall-fire-reflection' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0%' stopColor='#FFCA42' stopOpacity={0.75} />
          <stop offset='38%' stopColor='#FF781B' stopOpacity={0.37} />
          <stop offset='100%' stopColor='#FF4B12' stopOpacity={0} />
        </linearGradient>
      </defs>
      <ellipse cx={668} cy={565} rx={106} ry={10} fill='#8F724D' opacity={0.17} />
      <ellipse cx={650} cy={374} rx={134 + flicker * 8} ry={116 + flicker * 10} fill='url(#wall-fire-halo)' opacity={0.62 + flicker * 0.27} />
      <path d='M704 411 L725 423 L725 560 L704 560Z' fill='#A84C3C' />
      <rect x={582} y={411} width={124} height={149} rx={3} fill='#F3BC92' />
      <g clipPath='url(#wall-clip)'>
        {Array.from({ length: 6 }, (_, row) =>
          Array.from({ length: 4 }, (_, col) => {
            const shades = [color, '#D76B50', '#E47D5E', '#CD6049'];
            const bx = 583 + col * 50 - (row % 2 ? 25 : 0);
            const by = 413 + row * 25;
            return (
              <g key={`${row}-${col}`}>
                <rect x={bx} y={by} width={47} height={22} rx={2} fill={shades[(row * 3 + col) % 4]} />
                <path d={`M${bx + 4} ${by + 3} h38`} stroke='#F8A380' strokeWidth={1.5} opacity={0.65} />
              </g>
            );
          })
        )}
      </g>
      {[436, 461, 486, 511, 536].map((y) => <path key={y} d={`M706 ${y} l19 8`} stroke='#D98C6F' strokeWidth={2.5} />)}
      <path d='M575 397 H712 L732 407 H595Z' fill='#F3A27B' />
      <path d='M712 397 L732 407 V423 L712 414Z' fill='#A94B39' />
      <rect x={575} y={397} width={137} height={18} rx={3} fill='#C45C44' />
      <rect x={575} y={397} width={137} height={5} rx={2.5} fill='#F4A47C' />
      <path d='M582 416 H706' stroke='#9C4836' strokeWidth={4} opacity={0.42} />
      <rect x={582} y={411} width={124} height={103} fill='url(#wall-fire-reflection)' opacity={0.56 + flicker * 0.35} />
      <path d='M706 415 L725 423 V495 L706 487Z' fill='url(#wall-fire-reflection)' opacity={0.48 + flicker * 0.24} />
      <rect x={576} y={397} width={136} height={17} rx={3} fill='#FF6B19' opacity={0.35 + flicker * 0.28} />
      <g>
        {flames.map(({ x, w, height, phase }, i) => (
          <path key={`outer-${i}`} d={flamePath(x, 403 + (i > 6 ? 5 : 0), w, height, phase)} fill='url(#wall-fire-outer)' />
        ))}
        {flames.map(({ x, w, height, phase }, i) => (
          <path key={`middle-${i}`} d={flamePath(x + Math.sin(time * 9 + phase) * 2, 403 + (i > 6 ? 5 : 0), w * 0.81, height * 0.73, phase + 0.33)} fill='url(#wall-fire-middle)' />
        ))}
        {flames.map(({ x, w, height, phase }, i) => (
          <path key={`core-${i}`} d={flamePath(x, 403 + (i > 6 ? 5 : 0), w * 0.55, height * (0.38 + 0.055 * Math.sin(time * 12 + phase)), phase + 0.75)} fill='url(#wall-fire-core)' />
        ))}
        <path d='M579 403 Q612 397 646 402 T711 403' fill='none' stroke='#FFF2A0' strokeWidth={3.5} strokeLinecap='round' opacity={0.68 + flicker * 0.26} />
      </g>
      {Array.from({ length: 23 }, (_, i) => {
        const p = (time * (0.62 + (i % 6) * 0.083) + ((i * 47) % 101) / 101) % 1;
        const origin = 585 + (i * 37) % 135;
        const ex = origin + Math.sin(time * 4.8 + i * 2.3 + p * 4) * (3 + p * 10) + p * 8;
        const ey = 388 - p * (56 + (i * 23) % 76);
        const size = (1.2 + (i % 4) * 0.48) * (1 - p * 0.48);
        return (
          <g key={`ember-${i}`} transform={`translate(${ex} ${ey}) rotate(${Math.sin(time * 6 + i) * 28})`} opacity={Math.sin(p * Math.PI) * 0.95}>
            <ellipse rx={size * 1.8} ry={size * 2.6} fill='#FF9A1C' opacity={0.19} />
            <ellipse rx={size * 0.67} ry={size * 1.48} fill={i % 3 === 0 ? '#FF6720' : i % 3 === 1 ? '#FFB51B' : '#FFE35A'} />
          </g>
        );
      })}
    </g>
  );
}

function joint(a: Point, b: Point, length: number, bend: number): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.max(0.01, Math.hypot(dx, dy));
  const offset = Math.sqrt(Math.max(0, length * length - d * d / 4)) * bend;
  return [(a[0] + b[0]) / 2 + dy / d * offset, (a[1] + b[1]) / 2 - dx / d * offset];
}

function limb(a: Point, b: Point, c: Point) {
  return `M${a[0]} ${a[1]} L${b[0]} ${b[1]} L${c[0]} ${c[1]}`;
}

export function WallJump({ skyColor = '#C9EAF1', wallColor = '#DF7254', figureColor = '#203344' }: WallJumpProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const time = frame / fps;
  const takeoff = 1.4;
  const landing = 2.9;
  const flight = clamp((time - takeoff) / (landing - takeoff));
  const airborne = time >= takeoff && time < landing;
  const arc = 4 * flight * (1 - flight);
  const tLand = time - landing;
  const x = time < takeoff
    ? mix(105, 432, time / takeoff)
    : time < landing
      ? mix(432, 866, flight)
      : 866 + 237 * (1 - Math.pow(1 - clamp(tLand / 1.17), 1.4));

  const phase = time < takeoff ? time * Math.PI * 4.3 : (time - landing) * Math.PI * 4.3 + Math.PI;
  const runStrength = time < takeoff ? 1 - smooth((time - 1.19) / 0.21) : smooth(tLand / 0.2) * (1 - smooth((tLand - 0.65) / 0.52));
  const crouch = time < takeoff ? Math.sin(clamp((time - 1.14) / 0.26) * Math.PI) : 0;
  const impact = tLand >= 0 ? Math.sin(clamp(tLand / 0.32) * Math.PI) : 0;
  const cheer = spring({ frame: frame - Math.round(4.02 * fps), fps, config: { damping: 12, stiffness: 125, mass: 0.65 } });
  const bob = Math.abs(Math.sin(phase)) * 6 * runStrength;
  const hipY = 476 - bob + crouch * 26 + impact * 26 - arc * 229 - Math.sin(clamp((time - 4.05) / 0.52) * Math.PI) * 8;
  const hip: Point = [0, 0];
  const lean = 12 * runStrength + crouch * 14 + impact * 13 + arc * 13;
  const shoulder: Point = [lean, -64 + crouch * 9 + impact * 8];
  const head: Point = [lean + 4, shoulder[1] - 31];
  const ground = 554 - hipY;
  const tuck = Math.sin(Math.PI * flight);

  function foot(side: number): Point {
    const step = Math.sin(phase) * side;
    const lift = Math.max(0, Math.cos(phase) * side);
    const resting: Point = [side * 17, ground];
    const running: Point = [step * 42 - lift * 14, ground - lift * 38];
    let result = blendPoint(resting, running, runStrength);
    if (airborne) {
      const target: Point = side === 1
        ? [18 + 56 * tuck, 78 - 53 * tuck]
        : [-18 - 38 * tuck, 78 - 64 * tuck];
      result = target;
    }
    return result;
  }

  function arm(side: number): { elbow: Point; hand: Point } {
    const swing = -Math.sin(phase) * side;
    let elbow: Point = [shoulder[0] + side * 13, shoulder[1] + 34];
    let hand: Point = [shoulder[0] + side * 19, shoulder[1] + 63];
    elbow = blendPoint(elbow, [shoulder[0] + swing * 27 - 5, shoulder[1] + 27], runStrength);
    hand = blendPoint(hand, [shoulder[0] + swing * 48 + 9, shoulder[1] + 16 - swing * 19], runStrength);
    const compress = Math.max(crouch, impact);
    elbow = blendPoint(elbow, [shoulder[0] - 30, shoulder[1] + 19], compress);
    hand = blendPoint(hand, [shoulder[0] - 54, shoulder[1] + 27 + side * 8], compress);
    if (airborne) {
      const lift = smooth(flight / 0.17) * (1 - smooth((flight - 0.78) / 0.22));
      elbow = blendPoint(elbow, side === 1 ? [shoulder[0] + 29, shoulder[1] - 16] : [shoulder[0] - 32, shoulder[1] + 11], lift);
      hand = blendPoint(hand, side === 1 ? [shoulder[0] + 55, shoulder[1] - 39] : [shoulder[0] - 61, shoulder[1] + 2], lift);
    }
    elbow = blendPoint(elbow, [shoulder[0] + side * 30, shoulder[1] - 21], cheer);
    hand = blendPoint(hand, [shoulder[0] + side * 46, shoulder[1] - 53], cheer);
    return { elbow, hand };
  }

  const backFoot = foot(-1);
  const frontFoot = foot(1);
  const backKnee = joint(hip, backFoot, 44, 1);
  const frontKnee = joint(hip, frontFoot, 44, 1);
  const backArm = arm(-1);
  const frontArm = arm(1);
  const shadowScale = 1 - arc * 0.48;
  const celebration = clamp((time - 4.07) / 0.65);
  const blink = (time > 0.75 && time < 0.84) || (time > 3.01 && time < 3.1);

  return (
    <AbsoluteFill style={{ backgroundColor: skyColor, overflow: 'hidden' }}>
      <svg width={width} height={height} viewBox='0 0 1280 720' preserveAspectRatio='xMidYMid slice' xmlns='http://www.w3.org/2000/svg'>
        <defs>
          <linearGradient id='sky-gradient' x1='0' y1='0' x2='0' y2='1'>
            <stop offset='0%' stopColor={skyColor} />
            <stop offset='100%' stopColor='#FFF5D9' />
          </linearGradient>
          <linearGradient id='ground-gradient' x1='0' y1='0' x2='0' y2='1'>
            <stop offset='0%' stopColor='#F4D9AD' />
            <stop offset='100%' stopColor='#F9E7C7' />
          </linearGradient>
          <clipPath id='wall-clip'><rect x={582} y={411} width={124} height={149} rx={3} /></clipPath>
        </defs>

        <g data-fm-element='Sunny park landscape' data-fm-type='background'>
          <rect width={1280} height={720} fill='url(#sky-gradient)' />
          <circle cx={1055} cy={125} r={89} fill='#FFF1AC' opacity={0.4} />
          <circle cx={1055} cy={125} r={65} fill='#FFDA76' />
          <Cloud x={165 + time * 6} y={126} scale={1.05} />
          <Cloud x={480 + time * 4} y={76} scale={0.65} />
          <Cloud x={844 + time * 7} y={191} scale={0.8} />
          <Cloud x={1236 + time * 3} y={87} scale={0.55} />
          <path d='M0 390 Q130 260 300 353 T641 353 T994 351 T1340 327 V570 H0Z' fill='#B8DCCA' />
          <path d='M0 444 Q182 337 385 421 T805 398 T1280 389 V570 H0Z' fill='#9DCCB1' />
          <Tree x={44} y={496} scale={1.22} />
          <Tree x={230} y={484} scale={0.78} />
          <Tree x={352} y={485} scale={0.53} />
          <Tree x={918} y={480} scale={0.65} />
          <Tree x={1203} y={502} scale={1.25} />
          <path d='M0 482 Q140 459 320 482 T650 478 T986 482 T1280 478 V577 H0Z' fill='#8FC69A' />
          <path d='M0 520 Q300 505 620 518 T1280 515 V580 H0Z' fill='#B6D99C' />
          {Array.from({ length: 36 }, (_, i) => {
            const gx = (i * 137 + 35) % 1280;
            const gy = 507 + (i * 13) % 40;
            return <path key={i} d={`M${gx} ${gy} l-4 -7 M${gx} ${gy} l4 -10 M${gx} ${gy} l8 -4`} fill='none' stroke='#72AE81' strokeWidth={2.5} strokeLinecap='round' opacity={0.65} />;
          })}
          <rect y={552} width={1280} height={168} fill='url(#ground-gradient)' />
          <path d='M0 553 H1280' stroke='#D8B787' strokeWidth={4} />
          <path d='M0 565 H1280' stroke='#FFECCA' strokeWidth={3} />
          {Array.from({ length: 44 }, (_, i) => {
            const px = (i * 191 + 21) % 1280;
            const py = 580 + (i * 37) % 130;
            return <path key={i} d={`M${px} ${py} h${5 + (i * 7) % 20}`} stroke='#D9BA89' strokeWidth={2.5} strokeLinecap='round' opacity={0.38} />;
          })}
        </g>

        <ellipse data-fm-element='Moving ground shadow' data-fm-type='object' cx={x} cy={561} rx={53 * shadowScale} ry={7 * shadowScale} fill='#70563F' opacity={0.22 - arc * 0.13} />
        <BrickWall color={wallColor} />

        {airborne && (
          <g data-fm-element='Jump motion trails' data-fm-type='object' fill='none' stroke='#FFFFFF' strokeLinecap='round' opacity={0.8 * Math.sin(flight * Math.PI)}>
            {[0, 1, 2].map((i) => {
              const start = Math.max(0, flight - 0.22 + i * 0.035);
              const end = Math.max(0, flight - 0.12 + i * 0.015);
              const points = Array.from({ length: 12 }, (_, n) => {
                const p = mix(start, end, n / 11);
                return `${mix(432, 866, p)},${440 - 229 * 4 * p * (1 - p) + i * 13}`;
              }).join(' ');
              return <polyline key={i} points={points} strokeWidth={4 - i * 0.6} />;
            })}
          </g>
        )}

        <Dust x={432} age={time - takeoff} strength={1.1} />
        <Dust x={866} age={time - landing} strength={1.35} />
        {[0.19, 0.42, 0.65, 0.89, 1.12].map((t) => <Dust key={t} x={mix(105, 432, t / takeoff) - 12} age={time - t} strength={0.43} />)}

        <g data-fm-element='Jumping stick figure' data-fm-type='character' transform={`translate(${x} ${hipY})`} strokeLinecap='round' strokeLinejoin='round'>
          <g fill='none' stroke='#466071' strokeWidth={10}>
            <path d={limb(shoulder, backArm.elbow, backArm.hand)} />
            <path d={limb(hip, backKnee, backFoot)} />
            <path d={`M${backFoot[0] - 4} ${backFoot[1]} l17 0`} strokeWidth={12} />
          </g>
          <path d={limb(hip, frontKnee, frontFoot)} fill='none' stroke={figureColor} strokeWidth={11} />
          <path d={`M${frontFoot[0] - 4} ${frontFoot[1]} l18 0`} stroke={figureColor} strokeWidth={12} />
          <path d={`M0 0 Q${lean * 0.34} -36 ${shoulder[0]} ${shoulder[1]} L${head[0]} ${head[1] + 17}`} fill='none' stroke={figureColor} strokeWidth={12} />
          <path d={limb(shoulder, frontArm.elbow, frontArm.hand)} fill='none' stroke={figureColor} strokeWidth={10} />
          <circle cx={frontArm.hand[0]} cy={frontArm.hand[1]} r={5.8} fill={figureColor} />
          <circle cx={backArm.hand[0]} cy={backArm.hand[1]} r={5.5} fill='#466071' />
          <g transform={`translate(${head[0]} ${head[1]}) rotate(${lean * 0.3 - cheer * 8})`}>
            <circle r={25} fill='#FFFBED' stroke={figureColor} strokeWidth={7} />
            {blink ? (
              <path d='M2 -4 h4 M14 -4 h4' stroke={figureColor} strokeWidth={2.5} />
            ) : (
              <g fill={figureColor}>
                <ellipse cx={4} cy={-4} rx={2.4} ry={3.6} />
                <ellipse cx={16} cy={-4} rx={2.4} ry={3.6} />
              </g>
            )}
            <path d={`M4 8 Q10 ${11 + cheer * 6 + arc * 3} 16 6`} fill='none' stroke={figureColor} strokeWidth={2.7} />
          </g>
          <path d={`M${shoulder[0] - 5} ${shoulder[1] + 1} l15 2`} stroke='#EF7656' strokeWidth={8} />
          <path d={`M${shoulder[0] - 2} ${shoulder[1] + 2} q-14 ${-6 + Math.sin(time * 19) * 4} -${18 + runStrength * 17 + arc * 12} ${7 + Math.sin(time * 19) * 5}`} fill='none' stroke='#EF7656' strokeWidth={7} />
        </g>

        {celebration > 0 && celebration < 1 && (
          <g data-fm-element='Celebration sparks' data-fm-type='object' opacity={Math.sin(celebration * Math.PI)}>
            {Array.from({ length: 12 }, (_, i) => {
              const angle = Math.PI * (1.04 + i * 0.085);
              const radius = interpolate(celebration, [0, 1], [42, 113]);
              const sx = x + Math.cos(angle) * radius;
              const sy = hipY - 88 + Math.sin(angle) * radius;
              return <path key={i} d={`M${sx} ${sy} l${Math.cos(angle) * 12} ${Math.sin(angle) * 12}`} stroke={['#F7AC32', '#EF7656', '#359D91'][i % 3]} strokeWidth={5} strokeLinecap='round' />;
            })}
          </g>
        )}
      </svg>
    </AbsoluteFill>
  );
}
