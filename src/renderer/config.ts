import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PluginOption } from 'vite';

export interface FlowmotionConfig {
  entryPoint?: string;
  publicDir?: string;
  vitePlugins?: PluginOption[];
  concurrency?: number;
  crf?: number;
  port?: number;
}

export function defineConfig(config: FlowmotionConfig): FlowmotionConfig {
  return config;
}

const ENTRY_CANDIDATES = [
  'src/index.tsx',
  'src/index.ts',
  'src/Root.tsx',
  'src/Root.ts',
  'index.tsx',
  'index.ts',
];

const CONFIG_CANDIDATES = [
  'flowmotion.config.mjs',
  'flowmotion.config.js',
  'flowmotion.config.ts',
];

/**
 * Loads `flowmotion.config.*` from `cwd` or an explicit `configPath` if present.
 */
export async function loadFlowmotionConfig(
  cwd = process.cwd(),
  configPath?: string,
): Promise<FlowmotionConfig> {
  const candidates = configPath ? [resolve(cwd, configPath)] : CONFIG_CANDIDATES.map((f) => resolve(cwd, f));

  for (const candidate of candidates) {
    if (!existsSync(candidate)) {
      if (configPath) {
        throw new Error(`Flowmotion config file not found: ${candidate}`);
      }
      continue;
    }

    if (candidate.endsWith('.ts')) {
      // Lightweight Vite SSR load isn't needed for simple configs unless required; use dynamic import if Node handles it or fallback
      try {
        const mod = (await import(pathToFileURL(candidate).href)) as { default?: FlowmotionConfig };
        return mod.default ?? {};
      } catch {
        // Node may not strip TS types in .config.ts unless type-stripping succeeds; try Vite's ssrLoadModule if needed
        const { createServer } = await import('vite');
        const server = await createServer({
          configFile: false,
          server: { middlewareMode: true },
          appType: 'custom',
          logLevel: 'silent',
        });
        try {
          const mod = (await server.ssrLoadModule(candidate)) as { default?: FlowmotionConfig };
          return mod.default ?? {};
        } finally {
          await server.close();
        }
      }
    }

    const mod = (await import(pathToFileURL(candidate).href)) as { default?: FlowmotionConfig };
    return mod.default ?? {};
  }

  return {};
}

/**
 * Resolves the user's Flowmotion entry file path.
 */
export function resolveEntryPoint(
  explicitEntry?: string,
  config?: FlowmotionConfig,
  cwd = process.cwd(),
): string {
  const chosen = explicitEntry ?? config?.entryPoint;
  if (chosen) {
    const abs = resolve(cwd, chosen);
    if (!existsSync(abs)) {
      throw new Error(`Flowmotion entry point not found: ${abs}`);
    }
    return abs;
  }

  for (const rel of ENTRY_CANDIDATES) {
    const abs = resolve(cwd, rel);
    if (existsSync(abs)) {
      return abs;
    }
  }

  throw new Error(
    `Could not find a Flowmotion entry file in "${cwd}". Expected one of: ${ENTRY_CANDIDATES.join(', ')}.`,
  );
}
