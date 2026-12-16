import type { MeasureSpringOptions, SpringConfig, SpringOptions } from './types.js';

const DEFAULT_SPRING_CONFIG: Required<SpringConfig> = {
  damping: 10,
  mass: 1,
  stiffness: 100,
  overshootClamping: false,
};

/**
 * Evaluates a damped harmonic oscillator at continuous time t >= 0 (seconds),
 * transitioning from 0 to 1.
 */
function evaluateNormalizedSpring(t: number, config: Required<SpringConfig>): number {
  if (t <= 0) {
    return 0;
  }

  const { damping, mass, stiffness, overshootClamping } = config;
  const c = damping;
  const m = Math.max(1e-6, mass);
  const k = Math.max(1e-6, stiffness);

  const omega0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));

  let value: number;
  if (zeta < 1) {
    // Underdamped
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const envelope = Math.exp(-zeta * omega0 * t);
    value =
      1 -
      envelope *
        (Math.cos(omegaD * t) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * t));
  } else if (Math.abs(zeta - 1) < 1e-6) {
    // Critically damped
    const envelope = Math.exp(-omega0 * t);
    value = 1 - envelope * (1 + omega0 * t);
  } else {
    // Overdamped
    const s = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega0 * (zeta - s);
    const r2 = -omega0 * (zeta + s);
    const c1 = r2 / (r2 - r1);
    const c2 = -r1 / (r2 - r1);
    value = 1 - (c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t));
  }

  if (overshootClamping) {
    return Math.min(1, Math.max(0, value));
  }

  return value;
}

/**
 * Computes the number of frames required for a spring to settle within `threshold` of 1.
 */
export function measureSpring({
  fps,
  config = {},
  threshold = 0.005,
}: MeasureSpringOptions): number {
  if (fps <= 0) {
    throw new Error(`measureSpring: fps must be positive, received ${fps}`);
  }
  const merged = { ...DEFAULT_SPRING_CONFIG, ...config };
  const maxFrames = Math.ceil(fps * 30);

  let settledStreak = 0;
  for (let frame = 0; frame <= maxFrames; frame++) {
    const t = frame / fps;
    const val = evaluateNormalizedSpring(t, merged);
    if (Math.abs(1 - val) <= threshold) {
      settledStreak++;
      // Confirm it stays settled across consecutive frames for underdamped oscillations
      if (settledStreak >= Math.max(3, Math.ceil(fps * 0.1))) {
        return Math.max(1, frame - settledStreak + 1);
      }
    } else {
      settledStreak = 0;
    }
  }

  return maxFrames;
}

/**
 * Deterministic physics-based spring animation returning a value between `from` (default 0)
 * and `to` (default 1) at the given frame.
 */
export function spring({
  frame,
  fps,
  config = {},
  from = 0,
  to = 1,
  durationInFrames,
  durationRestThreshold = 0.005,
  delay = 0,
  reverse = false,
}: SpringOptions): number {
  if (fps <= 0) {
    throw new Error(`spring: fps must be positive, received ${fps}`);
  }

  const merged = { ...DEFAULT_SPRING_CONFIG, ...config };
  const delayedFrame = frame - delay;

  if (delayedFrame <= 0) {
    return reverse ? to : from;
  }

  let effectiveFps = fps;
  if (durationInFrames !== undefined && durationInFrames > 0) {
    const naturalDuration = measureSpring({
      fps,
      config: merged,
      threshold: durationRestThreshold,
    });
    const stretchFactor = durationInFrames / naturalDuration;
    effectiveFps = fps * stretchFactor;
  }

  const t = delayedFrame / effectiveFps;
  let progress = evaluateNormalizedSpring(t, merged);
  if (reverse) {
    progress = 1 - progress;
  }

  return from + progress * (to - from);
}
