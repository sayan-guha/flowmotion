import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type {
  AiImageInput,
  AiPromptAttachment,
  SavedAttachmentInfo,
} from './types.js';

export const MAX_ATTACHMENTS = 6;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_EXTRACTED_TEXT_CHARS = 40_000;

const RASTER_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.json',
  '.xml',
  '.yaml',
  '.yml',
  '.html',
  '.css',
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.svg',
]);

const TEXT_MIME_TYPES = new Set([
  'application/json',
  'application/xml',
  'text/xml',
  'application/javascript',
  'text/javascript',
  'image/svg+xml',
]);

/**
 * Normalizes an uploaded filename to a safe basename without path traversal characters.
 */
export function sanitizeUploadFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? 'attachment';
  const ext = extname(base).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const stemRaw = ext ? base.slice(0, -extname(base).length) : base;
  const stem = stemRaw
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'file';
  return `${stem}${ext}`;
}

function resolveUniqueUploadTarget(uploadsDir: string, sanitizedName: string): {
  filename: string;
  absPath: string;
} {
  const ext = extname(sanitizedName);
  const stem = ext ? sanitizedName.slice(0, -ext.length) : sanitizedName;
  let candidate = sanitizedName;
  let counter = 2;
  while (existsSync(join(uploadsDir, candidate))) {
    candidate = `${stem}-${counter}${ext}`;
    counter++;
  }
  return {
    filename: candidate,
    absPath: join(uploadsDir, candidate),
  };
}

/**
 * Extracts readable text and page count from a PDF buffer using `unpdf`.
 */
export async function extractPdfText(
  buffer: Buffer,
): Promise<{ text: string; pageCount: number }> {
  const { extractText } = await import('unpdf');
  const result = await extractText(new Uint8Array(buffer), { mergePages: true });
  const text = Array.isArray(result.text) ? result.text.join('\n') : String(result.text ?? '');
  return {
    text: text.trim(),
    pageCount: typeof result.totalPages === 'number' ? result.totalPages : 1,
  };
}

function decodeAttachmentBuffer(dataBase64: string, name: string): Buffer {
  const cleaned = dataBase64.replace(/^data:[^;]+;base64,/i, '').trim();
  if (!cleaned) {
    throw new Error(`Attachment "${name}" is empty.`);
  }
  const buf = Buffer.from(cleaned, 'base64');
  if (buf.byteLength === 0) {
    throw new Error(`Attachment "${name}" could not be decoded.`);
  }
  if (buf.byteLength > MAX_ATTACHMENT_BYTES) {
    throw new Error(
      `Attachment "${name}" exceeds the ${Math.round(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB limit.`,
    );
  }
  return buf;
}

function normalizeImageMime(mimeType: string, ext: string): string {
  const lower = mimeType.toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  if (RASTER_IMAGE_TYPES.has(lower)) return lower;
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return lower;
}

function truncateGuideText(text: string): string {
  if (text.length <= MAX_EXTRACTED_TEXT_CHARS) {
    return text;
  }
  return `${text.slice(0, MAX_EXTRACTED_TEXT_CHARS)}\n\n... [truncated after ${MAX_EXTRACTED_TEXT_CHARS} characters]`;
}

export interface ProcessedAttachmentsResult {
  visionImages: AiImageInput[];
  promptAddition: string;
  savedAssets: SavedAttachmentInfo[];
  writtenAbsPaths: string[];
  extractedTexts: Record<string, string>;
}

/**
 * Validates and processes user-uploaded image, PDF, and text attachments:
 * - Images (including SVG) are saved to `public/uploads/` so compositions can use `staticFile('uploads/...')`
 * - PDF and text/code guides are persisted under `.flowmotion/uploads/` for per-video sessions
 * - Raster images are attached as multimodal vision inputs
 * - SVG, PDF, and text/code files are extracted into structured prompt guide sections
 */
export async function processPromptAttachments(
  projectRoot: string,
  attachments: readonly AiPromptAttachment[],
  userId?: string,
): Promise<ProcessedAttachmentsResult> {
  if (attachments.length === 0) {
    return {
      visionImages: [],
      promptAddition: '',
      savedAssets: [],
      writtenAbsPaths: [],
      extractedTexts: {},
    };
  }

  if (attachments.length > MAX_ATTACHMENTS) {
    throw new Error(`Too many attachments (${attachments.length}). Maximum allowed is ${MAX_ATTACHMENTS}.`);
  }

  const safeUser = userId?.trim() ? userId.trim().replace(/[^a-zA-Z0-9._-]+/g, '_') : undefined;
  const uploadsDir = join(projectRoot, 'public', 'uploads');
  const sessionUploadsDir = safeUser
    ? join(projectRoot, '.flowmotion', 'uploads', safeUser)
    : join(projectRoot, '.flowmotion', 'uploads');
  const sessionUploadsRelPrefix = safeUser ? `.flowmotion/uploads/${safeUser}` : '.flowmotion/uploads';
  const visionImages: AiImageInput[] = [];
  const savedAssets: SavedAttachmentInfo[] = [];
  const writtenAbsPaths: string[] = [];
  const extractedTexts: Record<string, string> = {};
  const guideLines: string[] = [];

  for (const att of attachments) {
    const safeName = sanitizeUploadFilename(att.name || 'file');
    const ext = extname(safeName).toLowerCase();
    const mime = (att.mimeType || '').toLowerCase().trim();
    const buffer = decodeAttachmentBuffer(att.dataBase64, safeName);

    const isSvg = mime === 'image/svg+xml' || ext === '.svg';
    const isRasterImage =
      !isSvg &&
      (RASTER_IMAGE_TYPES.has(mime) ||
        ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext));
    const isPdf = mime === 'application/pdf' || ext === '.pdf';
    const isText =
      !isSvg &&
      (mime.startsWith('text/') || TEXT_MIME_TYPES.has(mime) || TEXT_EXTENSIONS.has(ext));

    if (isRasterImage) {
      await mkdir(uploadsDir, { recursive: true });
      const target = resolveUniqueUploadTarget(uploadsDir, safeName);
      await writeFile(target.absPath, buffer);
      writtenAbsPaths.push(target.absPath);

      const publicPath = `uploads/${target.filename}`;
      const normalizedMime = normalizeImageMime(mime, ext);

      visionImages.push({
        name: target.filename,
        mimeType: normalizedMime,
        dataBase64: buffer.toString('base64'),
      });
      savedAssets.push({
        name: target.filename,
        kind: 'image',
        mimeType: normalizedMime,
        size: buffer.byteLength,
        publicPath,
      });
      guideLines.push(
        `- Image "${target.filename}" (${normalizedMime}) saved at \`public/${publicPath}\`. Use it in JSX with \`<Img src={staticFile('${publicPath}')} />\`, and also inspect it visually as a design/material reference.`,
      );
      continue;
    }

    if (isSvg) {
      await mkdir(uploadsDir, { recursive: true });
      const target = resolveUniqueUploadTarget(uploadsDir, safeName);
      await writeFile(target.absPath, buffer);
      writtenAbsPaths.push(target.absPath);

      const publicPath = `uploads/${target.filename}`;
      const svgText = truncateGuideText(buffer.toString('utf8'));
      extractedTexts[publicPath] = svgText;
      savedAssets.push({
        name: target.filename,
        kind: 'image',
        mimeType: 'image/svg+xml',
        size: buffer.byteLength,
        publicPath,
        extractedPreview: svgText.slice(0, 500),
      });
      guideLines.push(
        `- SVG Image "${target.filename}" saved at \`public/${publicPath}\` (embed via \`<Img src={staticFile('${publicPath}')} />\` or inline SVG):\n\`\`\`xml\n${svgText}\n\`\`\``,
      );
      continue;
    }

    if (isPdf) {
      await mkdir(sessionUploadsDir, { recursive: true });
      const target = resolveUniqueUploadTarget(sessionUploadsDir, safeName);
      await writeFile(target.absPath, buffer);
      const storedRelPath = `${sessionUploadsRelPrefix}/${target.filename}`;

      const { text, pageCount } = await extractPdfText(buffer);
      const truncated = truncateGuideText(text || '(No selectable text found in PDF.)');
      extractedTexts[storedRelPath] = truncated;
      savedAssets.push({
        name: target.filename,
        kind: 'pdf',
        mimeType: 'application/pdf',
        size: buffer.byteLength,
        storedRelPath,
        extractedPreview: truncated.slice(0, 500),
        pageCount,
      });
      guideLines.push(
        `- PDF Guide "${target.filename}" (${pageCount} page(s)):\n\`\`\`\n${truncated}\n\`\`\``,
      );
      continue;
    }

    if (isText) {
      await mkdir(sessionUploadsDir, { recursive: true });
      const target = resolveUniqueUploadTarget(sessionUploadsDir, safeName);
      await writeFile(target.absPath, buffer);
      const storedRelPath = `${sessionUploadsRelPrefix}/${target.filename}`;

      const textContent = truncateGuideText(buffer.toString('utf8'));
      extractedTexts[storedRelPath] = textContent;
      savedAssets.push({
        name: target.filename,
        kind: 'text',
        mimeType: mime || 'text/plain',
        size: buffer.byteLength,
        storedRelPath,
        extractedPreview: textContent.slice(0, 500),
      });
      guideLines.push(
        `- Text Guide "${target.filename}":\n\`\`\`\n${textContent}\n\`\`\``,
      );
      continue;
    }

    throw new Error(
      `Unsupported attachment "${safeName}" (${mime || ext || 'unknown type'}). Supported types: images (PNG, JPG, WebP, GIF, SVG), PDF, and text/markdown/JSON/CSV/code files.`,
    );
  }

  const promptAddition =
    guideLines.length > 0
      ? `\n\n## Attached Guides & Material\n${guideLines.join('\n\n')}`
      : '';

  return {
    visionImages,
    promptAddition,
    savedAssets,
    writtenAbsPaths,
    extractedTexts,
  };
}
