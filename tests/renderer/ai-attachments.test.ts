import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  callAiProvider,
  processPromptAttachments,
} from '../../src/renderer/index.js';

function createMinimalPdfBuffer(text: string): Buffer {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT\n/F1 18 Tf\n72 720 Td\n(${escaped}) Tj\nET`;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

describe('AI prompt attachments (images, text, PDF)', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    while (tempDirs.length > 0) {
      await rm(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('saves uploaded images to public/uploads with deduplication and extracts text/PDF guides', async () => {
    const root = await mkdtemp(join(tmpdir(), 'fm-ai-att-'));
    tempDirs.push(root);

    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
    const mdBase64 = Buffer.from('# Brand Guide\nUse indigo #6366f1 and crisp kinetic titles.', 'utf8').toString('base64');
    const pdfBase64 = createMinimalPdfBuffer('Flowmotion PDF Launch Brief').toString('base64');

    const result = await processPromptAttachments(root, [
      { name: '../../hero logo.png', mimeType: 'image/png', dataBase64: pngBase64 },
      { name: 'hero logo.png', mimeType: 'image/png', dataBase64: pngBase64 },
      { name: 'brand-notes.md', mimeType: 'text/markdown', dataBase64: mdBase64 },
      { name: 'brief.pdf', mimeType: 'application/pdf', dataBase64: pdfBase64 },
    ]);

    expect(result.visionImages).toHaveLength(2);
    expect(result.savedAssets.map((a) => a.publicPath)).toEqual([
      'uploads/hero-logo.png',
      'uploads/hero-logo-2.png',
      undefined,
      undefined,
    ]);

    expect(existsSync(join(root, 'public', 'uploads', 'hero-logo.png'))).toBe(true);
    expect(existsSync(join(root, 'public', 'uploads', 'hero-logo-2.png'))).toBe(true);
    const savedBytes = await readFile(join(root, 'public', 'uploads', 'hero-logo.png'));
    expect(savedBytes.subarray(0, 4).toString('hex')).toBe('89504e47');

    expect(result.promptAddition).toContain("staticFile('uploads/hero-logo.png')");
    expect(result.promptAddition).toContain('Use indigo #6366f1');
    expect(result.promptAddition).toContain('Flowmotion PDF Launch Brief');
  });

  it('rejects unsupported binary attachment types', async () => {
    const root = await mkdtemp(join(tmpdir(), 'fm-ai-att-bad-'));
    tempDirs.push(root);

    await expect(
      processPromptAttachments(root, [
        {
          name: 'program.exe',
          mimeType: 'application/octet-stream',
          dataBase64: Buffer.from('MZ').toString('base64'),
        },
      ]),
    ).rejects.toThrow(/Unsupported attachment/i);
  });

  it('formats multimodal image payloads accurately for Gemini, OpenAI, Anthropic, and Ollama', async () => {
    const captured: Array<{ url: string; body: Record<string, unknown> }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        captured.push({ url, body });

        if (url.includes('generativelanguage.googleapis.com')) {
          return new Response(
            JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"explanation":"g","files":[]}' }] } }] }),
            { status: 200 },
          );
        }
        if (url.includes('api.openai.com')) {
          return new Response(
            JSON.stringify({ choices: [{ message: { content: '{"explanation":"o","files":[]}' } }] }),
            { status: 200 },
          );
        }
        if (url.includes('api.anthropic.com')) {
          return new Response(
            JSON.stringify({ content: [{ type: 'text', text: '{"explanation":"a","files":[]}' }] }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({ message: { content: '{"explanation":"l","files":[]}' } }),
          { status: 200 },
        );
      }),
    );

    const messages = [
      {
        role: 'user' as const,
        content: 'Use this image',
        images: [{ mimeType: 'image/png', dataBase64: 'AAAA' }],
      },
    ];

    await callAiProvider({ provider: 'gemini', apiKey: 'k', systemPrompt: 's', messages });
    await callAiProvider({ provider: 'openai', apiKey: 'k', systemPrompt: 's', messages });
    await callAiProvider({ provider: 'anthropic', apiKey: 'k', systemPrompt: 's', messages });
    await callAiProvider({ provider: 'ollama', systemPrompt: 's', messages });

    // Gemini inlineData
    const gemContents = captured[0]!.body.contents as Array<{ parts: Array<Record<string, unknown>> }>;
    expect(gemContents[0]!.parts[1]).toEqual({ inlineData: { mimeType: 'image/png', data: 'AAAA' } });

    // OpenAI image_url
    const oaiMsgs = captured[1]!.body.messages as Array<{ content: unknown }>;
    expect(oaiMsgs[1]!.content).toEqual([
      { type: 'text', text: 'Use this image' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
    ]);

    // Anthropic base64 image block
    const antMsgs = captured[2]!.body.messages as Array<{ content: unknown }>;
    expect(antMsgs[0]!.content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
      { type: 'text', text: 'Use this image' },
    ]);

    // Ollama images array
    const ollMsgs = captured[3]!.body.messages as Array<{ images?: string[] }>;
    expect(ollMsgs[1]!.images).toEqual(['AAAA']);
  });
});
