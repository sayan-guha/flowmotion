import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from '../../core/index.js';
import { useResponsiveLayout } from '../layout.js';
import { useTheme } from '../theme.js';

export interface StatCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  label: string;
  sublabel?: string;
  startFrame?: number;
  durationInFrames?: number;
  accentColor?: string;
}

/**
 * Deterministic animated KPI stat counter card.
 */
export function StatCounter({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  label,
  sublabel,
  startFrame = 0,
  durationInFrames = 36,
  accentColor,
}: StatCounterProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();
  const layout = useResponsiveLayout();

  const localFrame = Math.max(0, frame - startFrame);
  const currentVal = interpolate(localFrame, [0, Math.max(1, durationInFrames)], [0, value], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const pop = spring({ frame: localFrame, fps, config: theme.motion.springConfig });
  const formatted =
    decimals > 0
      ? currentVal.toFixed(decimals)
      : Math.round(currentVal).toLocaleString('en-US');

  return (
    <div
      data-fm-type="text"
      data-fm-element={`KPI: ${label}`}
      style={{
        backgroundColor: theme.colors.surface,
        border: `1px solid ${theme.colors.surfaceBorder}`,
        borderTop: `3px solid ${accentColor ?? theme.colors.primary}`,
        borderRadius: theme.spacing.radius,
        padding: Math.round(20 * layout.scale),
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        opacity: pop,
        transform: `translateY(${((1 - pop) * 14).toFixed(2)}px)`,
      }}
    >
      <div style={{ fontSize: Math.round(13 * layout.fontScale), color: theme.colors.textMuted, fontWeight: 600 }}>
        {label}
      </div>
      <div
        style={{
          fontFamily: theme.typography.displayFont,
          fontWeight: theme.typography.headingWeight,
          fontSize: Math.round(36 * layout.fontScale),
          color: theme.colors.text,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {prefix}
        {formatted}
        {suffix}
      </div>
      {sublabel && (
        <div style={{ fontSize: Math.round(12 * layout.fontScale), color: accentColor ?? theme.colors.secondary }}>
          {sublabel}
        </div>
      )}
    </div>
  );
}

export interface BarChartDatum {
  label: string;
  value: number;
  color?: string;
}

export interface AnimatedBarChartProps {
  data: BarChartDatum[];
  title?: string;
  subtitle?: string;
  maxValue?: number;
  unit?: string;
  orientation?: 'vertical' | 'horizontal';
  startFrame?: number;
  staggerFrames?: number;
}

/**
 * Spring-animated vertical or horizontal bar chart driven by `useCurrentFrame()`.
 */
export function AnimatedBarChart({
  data,
  title,
  subtitle,
  maxValue: explicitMax,
  unit = '',
  orientation = 'vertical',
  startFrame = 0,
  staggerFrames = 5,
}: AnimatedBarChartProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const theme = useTheme();
  const layout = useResponsiveLayout();

  const maxVal = explicitMax ?? Math.max(1, ...data.map((d) => d.value));

  return (
    <div
      data-fm-type="object"
      data-fm-element={title ?? 'Bar Chart'}
      style={{
        backgroundColor: theme.colors.surface,
        border: `1px solid ${theme.colors.surfaceBorder}`,
        borderRadius: theme.spacing.radius,
        padding: Math.round(22 * layout.scale),
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        flex: 1,
        minHeight: 220,
      }}
    >
      {(title || subtitle) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {title && (
            <div style={{ fontWeight: 700, fontSize: Math.round(18 * layout.fontScale), color: theme.colors.text }}>
              {title}
            </div>
          )}
          {subtitle && (
            <div style={{ fontSize: Math.round(12 * layout.fontScale), color: theme.colors.textMuted }}>
              {subtitle}
            </div>
          )}
        </div>
      )}

      {orientation === 'vertical' ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'flex-end',
            gap: 14,
            minHeight: 150,
            paddingTop: 18,
          }}
        >
          {data.map((item, idx) => {
            const p = spring({
              frame: Math.max(0, frame - (startFrame + idx * staggerFrames)),
              fps,
              config: theme.motion.springConfig,
            });
            const pct = Math.max(2, (item.value / maxVal) * 100 * p);
            const shownVal = Math.round(item.value * p);
            const barColor = item.color ?? (idx % 2 === 0 ? theme.colors.primary : theme.colors.secondary);

            return (
              <div
                key={`${item.label}-${idx}`}
                style={{
                  flex: 1,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700, color: theme.colors.textMuted }}>
                  {shownVal}
                  {unit}
                </span>
                <div
                  style={{
                    width: '100%',
                    maxWidth: 56,
                    height: `${pct.toFixed(1)}%`,
                    borderRadius: '8px 8px 3px 3px',
                    backgroundColor: barColor,
                  }}
                />
                <span style={{ fontSize: 12, color: theme.colors.textMuted, textAlign: 'center' }}>
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {data.map((item, idx) => {
            const p = spring({
              frame: Math.max(0, frame - (startFrame + idx * staggerFrames)),
              fps,
              config: theme.motion.springConfig,
            });
            const pct = Math.max(2, (item.value / maxVal) * 100 * p);
            const barColor = item.color ?? (idx % 2 === 0 ? theme.colors.primary : theme.colors.secondary);

            return (
              <div key={`${item.label}-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: theme.colors.text }}>{item.label}</span>
                  <span style={{ color: theme.colors.textMuted }}>
                    {Math.round(item.value * p)}
                    {unit}
                  </span>
                </div>
                <div style={{ height: 12, borderRadius: 999, backgroundColor: theme.colors.backgroundAlt }}>
                  <div
                    style={{
                      width: `${pct.toFixed(1)}%`,
                      height: '100%',
                      borderRadius: 999,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface LineChartDatum {
  label: string;
  value: number;
}

export interface AnimatedLineChartProps {
  data: LineChartDatum[];
  title?: string;
  subtitle?: string;
  strokeColor?: string;
  fillArea?: boolean;
  showDots?: boolean;
  unit?: string;
  startFrame?: number;
  durationInFrames?: number;
}

/**
 * Deterministic SVG line chart with stroke-dashoffset draw-on and dot reveal.
 */
export function AnimatedLineChart({
  data,
  title,
  subtitle,
  strokeColor,
  fillArea = true,
  showDots = true,
  unit = '',
  startFrame = 0,
  durationInFrames = 42,
}: AnimatedLineChartProps) {
  const frame = useCurrentFrame();
  const theme = useTheme();
  const layout = useResponsiveLayout();

  const color = strokeColor ?? theme.colors.secondary;
  const W = 440;
  const H = 180;
  const padX = 24;
  const padY = 20;

  const values = data.map((d) => d.value);
  const minVal = values.length ? Math.min(...values) * 0.9 : 0;
  const maxVal = values.length ? Math.max(...values, minVal + 1) : 100;

  const points = data.map((d, idx) => {
    const x = padX + (idx / Math.max(1, data.length - 1)) * (W - padX * 2);
    const y = H - padY - ((d.value - minVal) / Math.max(1e-6, maxVal - minVal)) * (H - padY * 2);
    return { x, y, ...d };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1]!.x.toFixed(1)} ${H - padY} L ${points[0]!.x.toFixed(1)} ${H - padY} Z`
      : '';

  const drawProgress = interpolate(
    Math.max(0, frame - startFrame),
    [0, Math.max(1, durationInFrames)],
    [0, 1],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    },
  );
  const pathBudget = 1200;

  return (
    <div
      data-fm-type="object"
      data-fm-element={title ?? 'Line Chart'}
      style={{
        backgroundColor: theme.colors.surface,
        border: `1px solid ${theme.colors.surfaceBorder}`,
        borderRadius: theme.spacing.radius,
        padding: Math.round(22 * layout.scale),
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        flex: 1,
      }}
    >
      {(title || subtitle) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div>
            {title && (
              <div style={{ fontWeight: 700, fontSize: Math.round(18 * layout.fontScale), color: theme.colors.text }}>
                {title}
              </div>
            )}
            {subtitle && (
              <div style={{ fontSize: Math.round(12 * layout.fontScale), color: theme.colors.textMuted }}>
                {subtitle}
              </div>
            )}
          </div>
          {points.length > 0 && (
            <span style={{ fontSize: 13, fontWeight: 700, color }}>
              {points[points.length - 1]!.value}
              {unit}
            </span>
          )}
        </div>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={180} style={{ overflow: 'visible' }}>
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke={theme.colors.surfaceBorder} />
        {fillArea && areaPath && (
          <path d={areaPath} fill={color} opacity={(0.14 * drawProgress).toFixed(3)} />
        )}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={pathBudget}
            strokeDashoffset={((1 - drawProgress) * pathBudget).toFixed(1)}
          />
        )}
        {showDots &&
          points.map((pt, idx) => {
            const threshold = idx / Math.max(1, points.length - 1);
            const dotScale = drawProgress >= threshold ? 1 : 0;
            return (
              <g key={`${pt.label}-${idx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={dotScale * 5}
                  fill={theme.colors.surface}
                  stroke={color}
                  strokeWidth={3}
                />
                <text
                  x={pt.x}
                  y={H - 2}
                  textAnchor="middle"
                  fontSize={11}
                  fill={theme.colors.textMuted}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
      </svg>
    </div>
  );
}

export interface DonutChartDatum {
  label: string;
  value: number;
  color?: string;
}

export interface AnimatedDonutChartProps {
  data: DonutChartDatum[];
  title?: string;
  centerLabel?: string;
  centerValue?: string;
  startFrame?: number;
  durationInFrames?: number;
}

/**
 * Deterministic SVG donut chart sweeping segments around the ring.
 */
export function AnimatedDonutChart({
  data,
  title,
  centerLabel,
  centerValue,
  startFrame = 0,
  durationInFrames = 38,
}: AnimatedDonutChartProps) {
  const frame = useCurrentFrame();
  const theme = useTheme();
  const layout = useResponsiveLayout();

  const total = Math.max(1, data.reduce((sum, d) => sum + Math.max(0, d.value), 0));
  const sweep = interpolate(
    Math.max(0, frame - startFrame),
    [0, Math.max(1, durationInFrames)],
    [0, 1],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.cubic),
    },
  );

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const palette = [theme.colors.primary, theme.colors.secondary, theme.colors.accent, theme.colors.success];
  let cumulativeFraction = 0;

  return (
    <div
      data-fm-type="object"
      data-fm-element={title ?? 'Donut Chart'}
      style={{
        backgroundColor: theme.colors.surface,
        border: `1px solid ${theme.colors.surfaceBorder}`,
        borderRadius: theme.spacing.radius,
        padding: Math.round(22 * layout.scale),
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        flex: 1,
      }}
    >
      {title && (
        <div style={{ fontWeight: 700, fontSize: Math.round(18 * layout.fontScale), color: theme.colors.text }}>
          {title}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 20, flex: 1 }}>
        <svg width={156} height={156} viewBox="0 0 156 156" style={{ flexShrink: 0 }}>
          <circle
            cx={78}
            cy={78}
            r={radius}
            fill="none"
            stroke={theme.colors.backgroundAlt}
            strokeWidth={18}
          />
          {data.map((seg, idx) => {
            const frac = Math.max(0, seg.value) / total;
            const segStart = cumulativeFraction;
            cumulativeFraction += frac;
            const visibleFrac = Math.max(0, Math.min(frac, sweep - segStart));
            const dashLen = visibleFrac * circumference;
            const rotateDeg = -90 + segStart * 360;
            const segColor = seg.color ?? palette[idx % palette.length]!;

            return (
              <circle
                key={`${seg.label}-${idx}`}
                cx={78}
                cy={78}
                r={radius}
                fill="none"
                stroke={segColor}
                strokeWidth={18}
                strokeDasharray={`${dashLen.toFixed(2)} ${circumference.toFixed(2)}`}
                transform={`rotate(${rotateDeg.toFixed(2)} 78 78)`}
              />
            );
          })}
          {centerValue && (
            <text
              x={78}
              y={76}
              textAnchor="middle"
              fill={theme.colors.text}
              fontSize={20}
              fontWeight={800}
            >
              {centerValue}
            </text>
          )}
          {centerLabel && (
            <text
              x={78}
              y={96}
              textAnchor="middle"
              fill={theme.colors.textMuted}
              fontSize={11}
            >
              {centerLabel}
            </text>
          )}
        </svg>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
          {data.map((seg, idx) => {
            const segColor = seg.color ?? palette[idx % palette.length]!;
            const pct = Math.round((Math.max(0, seg.value) / total) * 100);
            return (
              <div
                key={`${seg.label}-${idx}`}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: theme.colors.text }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: segColor }} />
                  {seg.label}
                </span>
                <span style={{ color: theme.colors.textMuted, fontWeight: 600 }}>{pct}%</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface DataDashboardTemplateProps {
  title: string;
  subtitle?: string;
  stats?: StatCounterProps[];
  bars?: BarChartDatum[];
  barTitle?: string;
  line?: LineChartDatum[];
  lineTitle?: string;
  donut?: DonutChartDatum[];
  donutTitle?: string;
}

/**
 * Responsive KPI and animated data visualization dashboard template.
 */
export function DataDashboardTemplate({
  title,
  subtitle,
  stats = [],
  bars,
  barTitle = 'Breakdown',
  line,
  lineTitle = 'Trend',
  donut,
  donutTitle = 'Share',
}: DataDashboardTemplateProps) {
  const theme = useTheme();
  const layout = useResponsiveLayout();

  return (
    <AbsoluteFill
      data-fm-type="background"
      data-fm-element="Data Dashboard Stage"
      style={{
        background: `linear-gradient(155deg, ${theme.colors.background} 0%, ${theme.colors.backgroundAlt} 100%)`,
        fontFamily: theme.typography.bodyFont,
        padding: layout.safePadding,
        display: 'flex',
        flexDirection: 'column',
        gap: Math.round(20 * layout.scale),
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div
          data-fm-type="text"
          data-fm-element="Dashboard Title"
          style={{
            fontFamily: theme.typography.displayFont,
            fontWeight: theme.typography.headingWeight,
            fontSize: Math.round(34 * layout.fontScale),
            color: theme.colors.text,
          }}
        >
          {title}
        </div>
        {subtitle && (
          <div
            data-fm-type="text"
            data-fm-element="Dashboard Subtitle"
            style={{
              fontSize: Math.round(16 * layout.fontScale),
              color: theme.colors.textMuted,
            }}
          >
            {subtitle}
          </div>
        )}
      </div>

      {stats.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${layout.isPortrait ? Math.min(2, stats.length) : stats.length}, 1fr)`,
            gap: 14,
          }}
        >
          {stats.map((st, idx) => (
            <StatCounter key={`${st.label}-${idx}`} startFrame={idx * 6} {...st} />
          ))}
        </div>
      )}

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: layout.isPortrait
            ? '1fr'
            : [bars, line, donut].filter(Boolean).length >= 2
              ? '1fr 1fr'
              : '1fr',
          gap: 16,
        }}
      >
        {bars && bars.length > 0 && <AnimatedBarChart data={bars} title={barTitle} startFrame={10} />}
        {line && line.length > 0 && <AnimatedLineChart data={line} title={lineTitle} startFrame={12} />}
        {donut && donut.length > 0 && (
          <AnimatedDonutChart
            data={donut}
            title={donutTitle}
            centerValue={String(donut.reduce((s, d) => s + d.value, 0))}
            centerLabel="Total"
            startFrame={14}
          />
        )}
      </div>
    </AbsoluteFill>
  );
}
