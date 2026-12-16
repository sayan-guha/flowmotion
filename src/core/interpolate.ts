import type { ExtrapolateType, InterpolateOptions } from './types.js';

function applyExtrapolation(
  value: number,
  inputMin: number,
  inputMax: number,
  outputMin: number,
  outputMax: number,
  extrapolate: ExtrapolateType,
  side: 'left' | 'right',
  easing: (t: number) => number,
): number {
  if (extrapolate === 'identity') {
    return value;
  }
  if (extrapolate === 'clamp') {
    return side === 'left' ? outputMin : outputMax;
  }
  const span = inputMax - inputMin;
  if (span === 0) {
    return outputMin;
  }
  const t = (value - inputMin) / span;
  const eased = easing(t);
  return outputMin + eased * (outputMax - outputMin);
}

/**
 * Maps an input value across piecewise-linear or eased segments from inputRange to outputRange.
 */
export function interpolate(
  input: number,
  inputRange: readonly number[],
  outputRange: readonly number[],
  options: InterpolateOptions = {},
): number {
  if (!Number.isFinite(input)) {
    throw new Error(`interpolate: input must be a finite number, received ${String(input)}`);
  }
  if (inputRange.length < 2 || outputRange.length < 2) {
    throw new Error('interpolate: inputRange and outputRange must have at least 2 elements');
  }
  if (inputRange.length !== outputRange.length) {
    throw new Error(
      `interpolate: inputRange (${inputRange.length}) and outputRange (${outputRange.length}) must have the same length`,
    );
  }
  for (let i = 1; i < inputRange.length; i++) {
    if (inputRange[i]! < inputRange[i - 1]!) {
      throw new Error('interpolate: inputRange must be monotonically non-decreasing');
    }
  }

  const {
    extrapolateLeft = 'extend',
    extrapolateRight = 'extend',
    easing = (t) => t,
  } = options;

  const firstIn = inputRange[0]!;
  const lastIn = inputRange[inputRange.length - 1]!;

  if (input < firstIn) {
    return applyExtrapolation(
      input,
      firstIn,
      inputRange[1]!,
      outputRange[0]!,
      outputRange[1]!,
      extrapolateLeft,
      'left',
      easing,
    );
  }

  if (input > lastIn) {
    const lastIdx = inputRange.length - 1;
    return applyExtrapolation(
      input,
      inputRange[lastIdx - 1]!,
      lastIn,
      outputRange[lastIdx - 1]!,
      outputRange[lastIdx]!,
      extrapolateRight,
      'right',
      easing,
    );
  }

  let segmentIndex = inputRange.length - 2;
  for (let i = 0; i < inputRange.length - 1; i++) {
    if (input >= inputRange[i]! && input <= inputRange[i + 1]!) {
      segmentIndex = i;
      break;
    }
  }

  const inStart = inputRange[segmentIndex]!;
  const inEnd = inputRange[segmentIndex + 1]!;
  const outStart = outputRange[segmentIndex]!;
  const outEnd = outputRange[segmentIndex + 1]!;

  if (inStart === inEnd) {
    return input <= inStart ? outStart : outEnd;
  }

  const progress = (input - inStart) / (inEnd - inStart);
  const eased = easing(progress);
  return outStart + eased * (outEnd - outStart);
}

interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseColor(color: string): RgbaColor {
  const trimmed = color.trim();

  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0]! + hex[0]!, 16);
      const g = parseInt(hex[1]! + hex[1]!, 16);
      const b = parseInt(hex[2]! + hex[2]!, 16);
      const a = hex.length === 4 ? parseInt(hex[3]! + hex[3]!, 16) / 255 : 1;
      if (![r, g, b, a].some(Number.isNaN)) {
        return { r, g, b, a };
      }
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if (![r, g, b, a].some(Number.isNaN)) {
        return { r, g, b, a };
      }
    }
  }

  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*([+-]?\d*\.?\d+)\s*[,\s]\s*([+-]?\d*\.?\d+)\s*[,\s]\s*([+-]?\d*\.?\d+)(?:\s*[,/]\s*([+-]?\d*\.?\d+%?))?\s*\)$/i,
  );
  if (rgbaMatch) {
    const r = Number(rgbaMatch[1]);
    const g = Number(rgbaMatch[2]);
    const b = Number(rgbaMatch[3]);
    let a = 1;
    if (rgbaMatch[4] !== undefined) {
      a = rgbaMatch[4].endsWith('%')
        ? Number(rgbaMatch[4].slice(0, -1)) / 100
        : Number(rgbaMatch[4]);
    }
    return { r, g, b, a };
  }

  throw new Error(`interpolateColors: unsupported color format "${color}". Use hex (#rgb, #rrggbb, #rrggbbaa) or rgb()/rgba().`);
}

/**
 * Smoothly interpolates between CSS color stops (#hex, rgb(), rgba()), returning an rgba(...) string.
 */
export function interpolateColors(
  input: number,
  inputRange: readonly number[],
  outputColorRange: readonly string[],
): string {
  if (inputRange.length !== outputColorRange.length) {
    throw new Error(
      `interpolateColors: inputRange (${inputRange.length}) and outputColorRange (${outputColorRange.length}) must have the same length`,
    );
  }

  const parsed = outputColorRange.map(parseColor);
  const clampOpts: InterpolateOptions = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

  const r = Math.round(
    Math.min(255, Math.max(0, interpolate(input, inputRange, parsed.map((c) => c.r), clampOpts))),
  );
  const g = Math.round(
    Math.min(255, Math.max(0, interpolate(input, inputRange, parsed.map((c) => c.g), clampOpts))),
  );
  const b = Math.round(
    Math.min(255, Math.max(0, interpolate(input, inputRange, parsed.map((c) => c.b), clampOpts))),
  );
  const aRaw = Math.min(1, Math.max(0, interpolate(input, inputRange, parsed.map((c) => c.a), clampOpts)));
  const a = Number(aRaw.toFixed(4));

  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
