import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Command } from 'commander';
import pc from 'picocolors';
import {
  bundle,
  getCompositions,
  renderMedia,
  renderStill,
  selectComposition,
  startStudioServer,
} from '../renderer/index.js';
import type { RenderCodec, StillImageFormat } from '../renderer/index.js';

function parsePropsOption(raw?: string): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('--props JSON must be an object.');
    }
    return parsed as Record<string, unknown>;
  }
  const abs = resolve(trimmed);
  const fileText = readFileSync(abs, 'utf8');
  const parsed = JSON.parse(fileText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Props file "${abs}" must contain a JSON object.`);
  }
  return parsed as Record<string, unknown>;
}

function parseFrameRange(raw?: string): [number, number] | undefined {
  if (!raw) return undefined;
  const match = raw.trim().match(/^(\d+)-(\d+)$/);
  if (!match) {
    throw new Error(`Invalid --frames "${raw}". Expected "<start>-<end>" (e.g. "0-59").`);
  }
  return [Number(match[1]), Number(match[2])];
}

const program = new Command();

program
  .name('flowmotion')
  .description('Programmatic React video animation framework, Studio, and headless renderer')
  .version('0.1.0');

program
  .command('studio')
  .description('Start the local Flowmotion Studio preview server')
  .argument('[entry]', 'Path to Flowmotion entry file (defaults to src/index.tsx or src/Root.tsx)')
  .option('-p, --port <port>', 'Port to listen on', (v) => Number(v))
  .option('--host <host>', 'Host to bind to', '127.0.0.1')
  .option('--open', 'Open Studio automatically in the default browser', false)
  .option('-c, --config <path>', 'Path to flowmotion.config.*')
  .option('--no-auth', 'Disable user authentication and login gate')
  .action(async (entry: string | undefined, opts: { port?: number; host?: string; open?: boolean; config?: string; auth?: boolean }) => {
    const server = await startStudioServer({
      entryPoint: entry,
      port: opts.port,
      host: opts.host,
      open: opts.open,
      configPath: opts.config,
      auth: opts.auth,
    });

    console.log(pc.bold(pc.cyan('\n  Flowmotion Studio')));
    console.log(`  Entry: ${pc.dim(server.entryPoint)}`);
    console.log(`  URL:   ${pc.green(server.url)}\n`);

    const shutdown = async () => {
      await server.close();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  });

program
  .command('compositions')
  .description('List available compositions in a Flowmotion project')
  .argument('[entry]', 'Path to Flowmotion entry file')
  .option('--props <json-or-file>', 'Input props JSON string or path to .json file')
  .option('--json', 'Output machine-readable JSON', false)
  .option('-c, --config <path>', 'Path to flowmotion.config.*')
  .action(async (entry: string | undefined, opts: { props?: string; json?: boolean; config?: string }) => {
    const inputProps = parsePropsOption(opts.props);
    const b = await bundle({ entryPoint: entry, configPath: opts.config });
    try {
      const comps = await getCompositions(b.bundleDir, { inputProps });
      if (opts.json) {
        console.log(JSON.stringify(comps, null, 2));
        return;
      }
      if (comps.length === 0) {
        console.log(pc.yellow('No compositions found.'));
        return;
      }
      console.log(pc.bold(`\nFound ${comps.length} composition(s):\n`));
      for (const comp of comps) {
        const folder = comp.folderPath.length ? pc.dim(`[${comp.folderPath.join('/')}] `) : '';
        console.log(
          `  ${folder}${pc.cyan(comp.id)}  ${comp.width}x${comp.height}  ${comp.fps}fps  ${comp.durationInFrames} frames`,
        );
      }
      console.log('');
    } finally {
      await b.cleanup();
    }
  });

program
  .command('still')
  .description('Render a single frame of a composition to PNG or JPEG')
  .argument('[entry]', 'Path to Flowmotion entry file (omit to auto-discover)')
  .argument('<compositionOrOutput>', 'Composition ID (or output path if entry was omitted)')
  .argument('[output]', 'Output image path')
  .option('-f, --frame <number>', 'Frame number to capture', (v) => Number(v), 0)
  .option('--props <json-or-file>', 'Input props JSON string or path to .json file')
  .option('--scale <number>', 'Scale factor', (v) => Number(v), 1)
  .option('--image-format <format>', 'png or jpeg', 'png')
  .option('--quality <number>', 'JPEG quality (1-100)', (v) => Number(v), 90)
  .option('-c, --config <path>', 'Path to flowmotion.config.*')
  .action(
    async (
      arg1: string,
      arg2: string,
      arg3: string | undefined,
      opts: {
        frame: number;
        props?: string;
        scale: number;
        imageFormat: StillImageFormat;
        quality: number;
        config?: string;
      },
    ) => {
      const hasExplicitEntry = arg3 !== undefined;
      const entry = hasExplicitEntry ? arg1 : undefined;
      const compositionId = hasExplicitEntry ? arg2 : arg1;
      const output = hasExplicitEntry ? arg3 : arg2;

      const inputProps = parsePropsOption(opts.props);
      const b = await bundle({ entryPoint: entry, configPath: opts.config });
      try {
        const comp = await selectComposition({
          serveUrl: b.bundleDir,
          id: compositionId,
          inputProps,
        });
        const res = await renderStill({
          serveUrl: b.bundleDir,
          composition: comp,
          output,
          frame: opts.frame,
          imageFormat: opts.imageFormat,
          jpegQuality: opts.quality,
          scale: opts.scale,
          inputProps,
        });
        console.log(
          pc.green(`Rendered still frame ${res.frame} (${res.width}x${res.height}) -> ${res.output}`),
        );
      } finally {
        await b.cleanup();
      }
    },
  );

program
  .command('render')
  .description('Render a composition to MP4 or animated GIF')
  .argument('[entry]', 'Path to Flowmotion entry file (omit to auto-discover)')
  .argument('<compositionOrOutput>', 'Composition ID (or output path if entry was omitted)')
  .argument('[output]', 'Output media file path')
  .option('--props <json-or-file>', 'Input props JSON string or path to .json file')
  .option('--codec <codec>', 'h264 or gif')
  .option('--crf <number>', 'H.264 Constant Rate Factor (lower = higher quality)', (v) => Number(v), 18)
  .option('--concurrency <number>', 'Number of parallel browser tabs', (v) => Number(v))
  .option('--frames <start-end>', 'Inclusive frame range, e.g. 0-59')
  .option('--scale <number>', 'Scale factor', (v) => Number(v), 1)
  .option('--image-format <format>', 'png or jpeg intermediate frames', 'png')
  .option('--quality <number>', 'JPEG quality (1-100)', (v) => Number(v), 90)
  .option('--overwrite', 'Overwrite existing output file', true)
  .option('-c, --config <path>', 'Path to flowmotion.config.*')
  .action(
    async (
      arg1: string,
      arg2: string,
      arg3: string | undefined,
      opts: {
        props?: string;
        codec?: RenderCodec;
        crf: number;
        concurrency?: number;
        frames?: string;
        scale: number;
        imageFormat: StillImageFormat;
        quality: number;
        overwrite: boolean;
        config?: string;
      },
    ) => {
      const hasExplicitEntry = arg3 !== undefined;
      const entry = hasExplicitEntry ? arg1 : undefined;
      const compositionId = hasExplicitEntry ? arg2 : arg1;
      const output = hasExplicitEntry ? arg3 : arg2;

      const inputProps = parsePropsOption(opts.props);
      const frameRange = parseFrameRange(opts.frames);

      console.log(pc.cyan(`Bundling ${entry ?? 'project'}...`));
      const b = await bundle({ entryPoint: entry, configPath: opts.config });
      try {
        const comp = await selectComposition({
          serveUrl: b.bundleDir,
          id: compositionId,
          inputProps,
        });

        console.log(
          pc.dim(
            `Rendering ${comp.id} (${comp.width}x${comp.height} @ ${comp.fps}fps, ${comp.durationInFrames} frames)...`,
          ),
        );

        let lastLoggedPct = -1;
        const result = await renderMedia({
          serveUrl: b.bundleDir,
          composition: comp,
          output,
          codec: opts.codec,
          crf: opts.crf,
          concurrency: opts.concurrency,
          frameRange,
          scale: opts.scale,
          imageFormat: opts.imageFormat,
          jpegQuality: opts.quality,
          overwrite: opts.overwrite,
          inputProps,
          onProgress: (p) => {
            const pct = Math.floor(p.progress * 100);
            if (pct >= lastLoggedPct + 20 || p.stage === 'done') {
              lastLoggedPct = pct;
              console.log(
                pc.dim(
                  `  [${p.stage}] ${pct}% (rendered ${p.renderedFrames}/${p.totalFrames}, encoded ${p.encodedFrames}/${p.totalFrames})`,
                ),
              );
            }
          },
        });

        console.log(
          pc.green(`Rendered ${result.renderedFrames} frames (${result.codec}) -> ${result.output}`),
        );
      } finally {
        await b.cleanup();
      }
    },
  );

program.parseAsync(process.argv).catch((err) => {
  console.error(pc.red(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
