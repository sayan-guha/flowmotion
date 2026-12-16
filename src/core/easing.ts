import type { EasingFunction } from './types.js';

function cubicBezier(x1: number, y1: number, x2: number, y2: number): EasingFunction {
  if (x1 === y1 && x2 === y2) {
    return (t) => t;
  }

  const sampleCurveX = (t: number) => ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
  const sampleCurveY = (t: number) => ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
  const sampleCurveDerivativeX = (t: number) => (3 * (1 - 3 * x2 + 3 * x1) * t + 2 * (3 * x2 - 6 * x1)) * t + 3 * x1;

  const solveCurveX = (x: number) => {
    let t2 = x;
    for (let i = 0; i < 8; i++) {
      const x2Est = sampleCurveX(t2) - x;
      if (Math.abs(x2Est) < 1e-7) {
        return t2;
      }
      const d2 = sampleCurveDerivativeX(t2);
      if (Math.abs(d2) < 1e-6) {
        break;
      }
      t2 -= x2Est / d2;
    }

    let t0 = 0;
    let t1 = 1;
    t2 = x;
    while (t0 < t1) {
      const x2Est = sampleCurveX(t2);
      if (Math.abs(x2Est - x) < 1e-7) {
        return t2;
      }
      if (x > x2Est) {
        t0 = t2;
      } else {
        t1 = t2;
      }
      t2 = (t1 - t0) * 0.5 + t0;
      if (t1 - t0 < 1e-7) {
        break;
      }
    }
    return t2;
  };

  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return sampleCurveY(solveCurveX(t));
  };
}

function bounce(t: number): number {
  if (t < 1 / 2.75) {
    return 7.5625 * t * t;
  }
  if (t < 2 / 2.75) {
    const t2 = t - 1.5 / 2.75;
    return 7.5625 * t2 * t2 + 0.75;
  }
  if (t < 2.5 / 2.75) {
    const t2 = t - 2.25 / 2.75;
    return 7.5625 * t2 * t2 + 0.9375;
  }
  const t2 = t - 2.625 / 2.75;
  return 7.5625 * t2 * t2 + 0.984375;
}

const linear: EasingFunction = (t) => t;
const quad: EasingFunction = (t) => t * t;
const cubic: EasingFunction = (t) => t * t * t;
const poly = (n: number): EasingFunction => (t) => Math.pow(t, n);
const sin: EasingFunction = (t) => 1 - Math.cos((t * Math.PI) / 2);
const circle: EasingFunction = (t) => 1 - Math.sqrt(Math.max(0, 1 - t * t));
const exp: EasingFunction = (t) => (t <= 0 ? 0 : Math.pow(2, 10 * (t - 1)));
const elastic = (bounciness = 1): EasingFunction => {
  const p = bounciness * Math.PI;
  return (t) => 1 - Math.pow(Math.cos((t * Math.PI) / 2), 3) * Math.cos(t * p);
};
const back = (s = 1.70158): EasingFunction => (t) => t * t * ((s + 1) * t - s);

const easeInFn = (easing: EasingFunction): EasingFunction => easing;
const easeOutFn = (easing: EasingFunction): EasingFunction => (t) => 1 - easing(1 - t);
const easeInOutFn = (easing: EasingFunction): EasingFunction => (t) =>
  t < 0.5 ? easing(t * 2) / 2 : 1 - easing((1 - t) * 2) / 2;

const ease = cubicBezier(0.42, 0, 1, 1);
const easeIn = easeInFn(cubic);
const easeOut = easeOutFn(cubic);
const easeInOut = easeInOutFn(cubic);

/**
 * Standard easing functions and combinators matching deterministic animation curves.
 */
export const Easing = {
  linear,
  quad,
  cubic,
  poly,
  sin,
  circle,
  exp,
  elastic,
  back,
  bounce,
  bezier: cubicBezier,
  in: easeInFn,
  out: easeOutFn,
  inOut: easeInOutFn,
  ease,
  easeIn,
  easeOut,
  easeInOut,
} as const;
