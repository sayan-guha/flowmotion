import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer as createNetServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { build as viteBuild, createServer } from 'vite';
import { loadFlowmotionConfig, resolveEntryPoint } from './config.js';
import type { AiProviderHandler, AiTtsHandler } from './ai/types.js';
import { UserAuthStore } from './auth/store.js';
import type { StudioExportHandler } from './export-jobs.js';
import { flowmotionVitePlugin } from './vite-plugin.js';

export interface BundleOptions {
  entryPoint?: string;
  outDir?: string;
  cwd?: string;
  configPath?: string;
  publicDir?: string;
}

export interface BundleResult {
  bundleDir: string;
  entryPoint: string;
  publicDir: string | null;
  cleanup: () => Promise<void>;
}

function allocateEphemeralPort(host: string): Promise<number> {
  return new Promise((resolvePort, rejectPort) => {
    const probe = createNetServer();
    probe.unref();
    probe.on('error', rejectPort);
    probe.listen(0, host, () => {
      const addr = probe.address() as AddressInfo | null;
      const freePort = addr?.port;
      probe.close((closeErr) => {
        if (closeErr) {
          rejectPort(closeErr);
          return;
        }
        if (!freePort) {
          rejectPort(new Error('Failed to allocate an ephemeral port'));
          return;
        }
        resolvePort(freePort);
      });
    });
  });
}

function inferProjectRoot(entryPoint: string, cwd: string): string {
  const dir = dirname(entryPoint);
  if (dir.endsWith(`${join('src')}`) || dir.endsWith('/src') || dir.endsWith('\\src')) {
    return dirname(dir);
  }
  return cwd;
}

function resolvePublicDir(explicit: string | undefined, projectRoot: string): string | false {
  if (explicit) {
    const abs = resolve(projectRoot, explicit);
    return existsSync(abs) ? abs : false;
  }
  const candidate = resolve(projectRoot, 'public');
  return existsSync(candidate) ? candidate : false;
}

/**
 * Bundles a Flowmotion entry point and its static `public/` assets into a production
 * directory ready for headless Playwright rendering.
 */
export async function bundle(options: BundleOptions = {}): Promise<BundleResult> {
  const cwd = options.cwd ?? process.cwd();
  const config = await loadFlowmotionConfig(cwd, options.configPath);
  const entryPoint = resolveEntryPoint(options.entryPoint, config, cwd);
  const projectRoot = inferProjectRoot(entryPoint, cwd);
  const publicDir = resolvePublicDir(options.publicDir ?? config.publicDir, projectRoot);

  const isTemp = !options.outDir;
  const outDir = options.outDir
    ? resolve(cwd, options.outDir)
    : await mkdtemp(join(tmpdir(), 'flowmotion-bundle-'));

  await viteBuild({
    configFile: false,
    root: projectRoot,
    publicDir,
    logLevel: 'silent',
    plugins: [
      flowmotionVitePlugin({ mode: 'render', userEntryPath: entryPoint, projectRoot }),
      react(),
      ...(config.vitePlugins ?? []),
    ],
    build: {
      outDir,
      emptyOutDir: true,
      sourcemap: false,
      rollupOptions: {
        input: resolve(projectRoot, 'index.html'),
      },
    },
  });

  return {
    bundleDir: outDir,
    entryPoint,
    publicDir: publicDir || null,
    cleanup: async () => {
      if (isTemp) {
        await rm(outDir, { recursive: true, force: true });
      }
    },
  };
}

export interface StudioServerOptions {
  entryPoint?: string;
  cwd?: string;
  configPath?: string;
  port?: number;
  host?: string;
  open?: boolean;
  auth?: boolean;
  aiProviderOverride?: AiProviderHandler;
  aiTtsOverride?: AiTtsHandler;
  exportOverride?: StudioExportHandler;
}

export interface StudioServerHandle {
  url: string;
  entryPoint: string;
  close: () => Promise<void>;
}

/**
 * Starts the local Vite dev server hosting Flowmotion Studio with React Fast Refresh.
 */
export async function startStudioServer(
  options: StudioServerOptions = {},
): Promise<StudioServerHandle> {
  const cwd = options.cwd ?? process.cwd();
  const config = await loadFlowmotionConfig(cwd, options.configPath);
  const entryPoint = resolveEntryPoint(options.entryPoint, config, cwd);
  const projectRoot = inferProjectRoot(entryPoint, cwd);
  const publicDir = resolvePublicDir(config.publicDir, projectRoot);
  const authEnabled =
    options.auth ?? (process.env.FLOWMOTION_NO_AUTH === '1' ? false : !process.env.VITEST);
  const authStore = authEnabled ? new UserAuthStore(projectRoot) : undefined;

  const host = options.host ?? '127.0.0.1';
  const requestedPort = options.port ?? config.port ?? 3300;
  const port = requestedPort === 0 ? await allocateEphemeralPort(host) : requestedPort;

  const cacheKey = createHash('sha1').update(projectRoot).digest('hex').slice(0, 16);
  const server = await createServer({
    configFile: false,
    root: projectRoot,
    cacheDir: join(tmpdir(), 'flowmotion-vite', cacheKey),
    publicDir,
    plugins: [
      flowmotionVitePlugin({
        mode: 'studio',
        userEntryPath: entryPoint,
        projectRoot,
        authEnabled,
        authStore,
        aiProviderOverride: options.aiProviderOverride,
        aiTtsOverride: options.aiTtsOverride,
        exportOverride: options.exportOverride,
      }),
      react(),
      ...(config.vitePlugins ?? []),
    ],
    server: {
      port,
      host,
      open: options.open ?? false,
    },
  });

  if (server.httpServer && 'keepAliveTimeout' in server.httpServer) {
    // Prevent Node's 5s default keep-alive timeout from resetting pooled poll sockets during heavy bundling
    server.httpServer.keepAliveTimeout = 65_000;
    server.httpServer.headersTimeout = 66_000;
  }

  try {
    await server.listen();
  } catch (err) {
    authStore?.close();
    throw err;
  }
  const resolvedUrl =
    server.resolvedUrls?.local[0] ??
    `http://${host}:${port}/`;

  return {
    url: resolvedUrl,
    entryPoint,
    close: async () => {
      try {
        await server.close();
      } finally {
        authStore?.close();
      }
    },
  };
}
