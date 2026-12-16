export type SceneElementCategory =
  | 'background'
  | 'text'
  | 'speech-bubble'
  | 'character'
  | 'image'
  | 'object';

export interface SceneElementRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScannedSceneElement {
  id: string;
  label: string;
  category: SceneElementCategory;
  tagName: string;
  textPreview?: string;
  colorSwatch?: string;
  rect: SceneElementRect;
  styles: Record<string, string>;
  htmlSnippet: string;
}

const VALID_CATEGORIES = new Set<SceneElementCategory>([
  'background',
  'text',
  'speech-bubble',
  'character',
  'image',
  'object',
]);

const SKIP_TAGS = new Set(['AUDIO', 'VIDEO', 'SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT']);
const TEXT_LEAF_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'SPAN', 'LABEL', 'STRONG', 'EM', 'A', 'BUTTON']);
const SVG_DESCENDANT_TAGS = new Set([
  'PATH',
  'CIRCLE',
  'RECT',
  'LINE',
  'POLYGON',
  'POLYLINE',
  'ELLIPSE',
  'G',
  'DEFS',
  'LINEARGRADIENT',
  'RADIALGRADIENT',
  'STOP',
  'CLIPPATH',
  'MASK',
  'USE',
  'TSPAN',
]);

function isTransparentColor(color: string | undefined): boolean {
  if (!color) return true;
  const c = color.trim().toLowerCase();
  return c === '' || c === 'transparent' || c === 'rgba(0, 0, 0, 0)';
}

function hasVisibleBackground(style: CSSStyleDeclaration): boolean {
  if (!isTransparentColor(style.backgroundColor)) {
    return true;
  }
  const bgImg = (style.backgroundImage || '').trim().toLowerCase();
  return bgImg !== '' && bgImg !== 'none';
}

function hasVisibleBorderOrShadow(style: CSSStyleDeclaration): boolean {
  const borderWidth = parseFloat(style.borderTopWidth || '0');
  const borderColor = style.borderTopColor || '';
  if (borderWidth > 0 && !isTransparentColor(borderColor)) {
    return true;
  }
  const shadow = (style.boxShadow || '').trim().toLowerCase();
  return shadow !== '' && shadow !== 'none';
}

function getDirectTextContent(el: Element): string {
  let text = '';
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3 /* Node.TEXT_NODE */) {
      text += node.textContent ?? '';
    }
  }
  return text.replace(/\s+/g, ' ').trim();
}

function truncateText(text: string, max = 48): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function buildHtmlSnippet(el: Element, textPreview?: string): string {
  const tag = el.tagName.toLowerCase();
  const attrs: string[] = [];
  for (const attr of Array.from(el.attributes)) {
    if (attr.name === 'style' && attr.value.length > 120) {
      attrs.push(`style="${attr.value.slice(0, 117)}..."`);
    } else if (attr.value.length > 80) {
      attrs.push(`${attr.name}="${attr.value.slice(0, 77)}..."`);
    } else {
      attrs.push(`${attr.name}="${attr.value}"`);
    }
    if (attrs.length >= 6) break;
  }
  const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
  const body = textPreview ? truncateText(textPreview, 80) : '';
  const raw = body ? `<${tag}${attrStr}>${body}</${tag}>` : `<${tag}${attrStr} />`;
  return raw.slice(0, 300);
}

function pickColorSwatch(style: CSSStyleDeclaration, category: SceneElementCategory): string | undefined {
  if (category === 'text') {
    if (!isTransparentColor(style.color)) return style.color;
    if (!isTransparentColor(style.backgroundColor)) return style.backgroundColor;
    return undefined;
  }
  if (!isTransparentColor(style.backgroundColor)) return style.backgroundColor;
  if (!isTransparentColor(style.color)) return style.color;
  return undefined;
}

function extractCompactStyles(style: CSSStyleDeclaration): Record<string, string> {
  const result: Record<string, string> = {};
  const keys: Array<[string, string]> = [
    ['color', style.color],
    ['backgroundColor', style.backgroundColor],
    ['fontSize', style.fontSize],
    ['fontWeight', style.fontWeight],
    ['borderRadius', style.borderRadius],
    ['opacity', style.opacity],
    ['transform', style.transform],
  ];
  for (const [k, v] of keys) {
    if (v && v !== 'none' && v !== 'normal' && v !== 'rgba(0, 0, 0, 0)') {
      result[k] = v;
    }
  }
  return result;
}

function inferImageLabel(img: Element): string {
  const alt = img.getAttribute('alt')?.trim();
  if (alt) return alt;
  const src = img.getAttribute('src')?.trim() ?? '';
  if (src) {
    const file = src.split('?')[0]?.split('/').pop();
    if (file) return file;
  }
  return 'Image';
}

/**
 * Inspects rendered DOM nodes inside a paused Flowmotion stage and classifies
 * visible visual elements (`background`, `text`, `speech-bubble`, `character`, `image`, `object`).
 */
export function scanSceneElements(
  stageEl: HTMLElement,
  stageWidth: number,
  stageHeight: number,
): ScannedSceneElement[] {
  const stageRect = stageEl.getBoundingClientRect();
  const hasRealLayout = stageRect.width > 0 && stageRect.height > 0;
  const scaleX = hasRealLayout ? stageRect.width / Math.max(1, stageWidth) : 1;
  const scaleY = hasRealLayout ? stageRect.height / Math.max(1, stageHeight) : 1;

  const elements: ScannedSceneElement[] = [];
  const stageArea = Math.max(1, stageWidth * stageHeight);
  let idx = 0;

  const walk = (node: Element, insideSvg: boolean): void => {
    if (node.getAttribute('data-fm-studio-overlay') === 'true') {
      return;
    }
    const tagUpper = node.tagName.toUpperCase();
    if (SKIP_TAGS.has(tagUpper)) {
      return;
    }

    const explicitTypeRaw = node.getAttribute('data-fm-type')?.trim().toLowerCase();
    const explicitType =
      explicitTypeRaw && VALID_CATEGORIES.has(explicitTypeRaw as SceneElementCategory)
        ? (explicitTypeRaw as SceneElementCategory)
        : undefined;
    const explicitLabel = node.getAttribute('data-fm-element')?.trim();

    if (insideSvg && !explicitType && !explicitLabel && SVG_DESCENDANT_TAGS.has(tagUpper)) {
      return;
    }

    const computed = window.getComputedStyle(node);
    if (
      computed.display === 'none' ||
      computed.visibility === 'hidden' ||
      parseFloat(computed.opacity || '1') <= 0.01
    ) {
      return;
    }

    let rect: SceneElementRect;
    if (hasRealLayout) {
      const r = node.getBoundingClientRect();
      rect = {
        x: Math.round((r.left - stageRect.left) / scaleX),
        y: Math.round((r.top - stageRect.top) / scaleY),
        width: Math.round(r.width / scaleX),
        height: Math.round(r.height / scaleY),
      };
      if (rect.width < 2 || rect.height < 2) {
        // Still traverse children in case a wrapper has display:contents or 0-size flex box
        for (const child of Array.from(node.children)) {
          walk(child, insideSvg || tagUpper === 'SVG');
        }
        return;
      }
    } else {
      // Fallback for jsdom environments where getBoundingClientRect returns zeros
      const isRootChild = node.parentElement === stageEl;
      rect = {
        x: 0,
        y: 0,
        width: isRootChild ? stageWidth : 120,
        height: isRootChild ? stageHeight : 40,
      };
    }

    const directText = getDirectTextContent(node);
    const fullText = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    const hintText = `${explicitLabel ?? ''} ${node.getAttribute('class') ?? ''} ${node.getAttribute('aria-label') ?? ''}`.toLowerCase();
    const hasBg = hasVisibleBackground(computed);
    const hasBorderOrShadow = hasVisibleBorderOrShadow(computed);
    const areaRatio = (rect.width * rect.height) / stageArea;
    const isFullBleed =
      areaRatio >= 0.88 ||
      (!hasRealLayout && node.parentElement === stageEl && hasBg);

    let category: SceneElementCategory | null = explicitType ?? null;
    let label = explicitLabel ?? '';
    let textPreview: string | undefined;

    if (!category) {
      if (tagUpper === 'IMG') {
        category = 'image';
        label = label || inferImageLabel(node);
      } else if (tagUpper === 'SVG') {
        category = /(character|stick|person|avatar|hero|mascot)/i.test(hintText)
          ? 'character'
          : 'object';
        label = label || node.getAttribute('aria-label')?.trim() || (category === 'character' ? 'Character SVG' : 'SVG Graphic');
      } else if (
        /(speech|bubble|dialogue|dialog|caption-bubble)/i.test(hintText) &&
        fullText
      ) {
        category = 'speech-bubble';
        textPreview = fullText;
        label = label || truncateText(fullText);
      } else if (
        directText.length > 0 ||
        (TEXT_LEAF_TAGS.has(tagUpper) && fullText.length > 0 && node.children.length === 0)
      ) {
        category = 'text';
        textPreview = directText || fullText;
        label = label || truncateText(textPreview);
      } else if (isFullBleed && (hasBg || hasBorderOrShadow)) {
        category = 'background';
        label = label || 'Background';
      } else if ((hasBg || hasBorderOrShadow) && (node.children.length === 0 || explicitLabel)) {
        category = 'object';
        label = label || `Shape (${rect.width}×${rect.height})`;
      } else if (explicitLabel) {
        category = 'object';
      }
    } else {
      if ((category === 'text' || category === 'speech-bubble') && fullText) {
        textPreview = directText || fullText;
        if (!label) label = truncateText(textPreview);
      } else if (category === 'image' && tagUpper === 'IMG') {
        if (!label) label = inferImageLabel(node);
      } else if (!label) {
        label =
          category === 'background'
            ? 'Background'
            : category === 'character'
              ? 'Character'
              : category === 'speech-bubble'
                ? 'Speech Bubble'
                : `${tagUpper.toLowerCase()} element`;
      }
    }

    if (category) {
      const id = `fm-el-${idx++}-${tagUpper.toLowerCase()}`;
      elements.push({
        id,
        label: label || tagUpper.toLowerCase(),
        category,
        tagName: tagUpper.toLowerCase(),
        textPreview,
        colorSwatch: pickColorSwatch(computed, category),
        rect,
        styles: extractCompactStyles(computed),
        htmlSnippet: buildHtmlSnippet(node, textPreview),
      });
    }

    // Do not descend into atomic SVG or speech-bubble internal text spans unless SVG children are explicitly annotated
    const nextInsideSvg = insideSvg || tagUpper === 'SVG';
    if (category === 'speech-bubble' && !explicitType) {
      return;
    }
    for (const child of Array.from(node.children)) {
      walk(child, nextInsideSvg);
    }
  };

  for (const child of Array.from(stageEl.children)) {
    walk(child, false);
  }

  return elements;
}
