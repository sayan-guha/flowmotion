import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import type { Plugin } from 'vite';
import { createStudioAiMiddleware } from './ai/middleware.js';
import type { AiProviderHandler, AiTtsHandler } from './ai/types.js';
import { deleteCompositionsForUser } from './ai/workspace.js';
import { createStudioAuthMiddleware } from './auth/middleware.js';
import { UserAuthStore } from './auth/store.js';
import { createStudioExportMiddleware } from './export-jobs.js';
import type { StudioExportHandler } from './export-jobs.js';

const VIRTUAL_STUDIO_ID = 'virtual:flowmotion-studio-entry';
const RESOLVED_VIRTUAL_STUDIO_ID = '\0' + VIRTUAL_STUDIO_ID;

const VIRTUAL_RENDER_ID = 'virtual:flowmotion-render-entry';
const RESOLVED_VIRTUAL_RENDER_ID = '\0' + VIRTUAL_RENDER_ID;

function getFlowmotionPackageRoot(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // Works from both src/renderer/ (dev/vitest) and dist/renderer/ (built)
  return resolve(here, '..', '..');
}

function getDocsMimeType(filePath: string): string {
  switch (extname(filePath).toLowerCase()) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.svg':
      return 'image/svg+xml';
    case '.pdf':
      return 'application/pdf';
    case '.css':
      return 'text/css; charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

function getImportTargets(packageRoot: string): {
  core: string;
  player: string;
  studio: string;
  themes: string;
  themesStick: string;
  themesConversation: string;
  themesTextImage: string;
  themesCharts: string;
} {
  const distCore = resolve(packageRoot, 'dist/core/index.js');
  const distPlayer = resolve(packageRoot, 'dist/player/index.js');
  const distStudio = resolve(packageRoot, 'dist/studio/index.js');
  const distThemes = resolve(packageRoot, 'dist/themes/index.js');
  const distStick = resolve(packageRoot, 'dist/themes/stick/index.js');
  const distConversation = resolve(packageRoot, 'dist/themes/conversation/index.js');
  const distTextImage = resolve(packageRoot, 'dist/themes/text-image/index.js');
  const distCharts = resolve(packageRoot, 'dist/themes/charts/index.js');

  const srcCore = resolve(packageRoot, 'src/core/index.ts');
  const srcPlayer = resolve(packageRoot, 'src/player/index.ts');
  const srcStudio = resolve(packageRoot, 'src/studio/index.ts');
  const srcThemes = resolve(packageRoot, 'src/themes/index.ts');
  const srcStick = resolve(packageRoot, 'src/themes/stick/index.tsx');
  const srcConversation = resolve(packageRoot, 'src/themes/conversation/index.tsx');
  const srcTextImage = resolve(packageRoot, 'src/themes/text-image/index.tsx');
  const srcCharts = resolve(packageRoot, 'src/themes/charts/index.tsx');

  if (
    existsSync(distCore) &&
    existsSync(distPlayer) &&
    existsSync(distStudio) &&
    existsSync(distThemes) &&
    existsSync(distStick) &&
    existsSync(distConversation) &&
    existsSync(distTextImage) &&
    existsSync(distCharts)
  ) {
    return {
      core: distCore,
      player: distPlayer,
      studio: distStudio,
      themes: distThemes,
      themesStick: distStick,
      themesConversation: distConversation,
      themesTextImage: distTextImage,
      themesCharts: distCharts,
    };
  }
  return {
    core: srcCore,
    player: srcPlayer,
    studio: srcStudio,
    themes: srcThemes,
    themesStick: srcStick,
    themesConversation: srcConversation,
    themesTextImage: srcTextImage,
    themesCharts: srcCharts,
  };
}

function toPosixPath(p: string): string {
  return p.replace(/\\/g, '/');
}

function buildStudioEntryCode(userEntryPath: string): string {
  const entry = toPosixPath(userEntryPath);
  return `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { getRegisteredRoot } from 'flowmotion';
import { StudioApp } from 'flowmotion/studio';
import * as UserEntry from ${JSON.stringify(entry)};

const container = document.getElementById('root');
if (!container) {
  throw new Error('Flowmotion Studio mount container #root not found.');
}

const rootKey = '__FLOWMOTION_STUDIO_REACT_ROOT__';
const reactRoot = globalThis[rootKey] ?? (globalThis[rootKey] = createRoot(container));

function renderStudio(mod) {
  const RootComponent = getRegisteredRoot() ?? mod?.default ?? null;
  reactRoot.render(React.createElement(StudioApp, { rootComponent: RootComponent }));
}

renderStudio(UserEntry);

if (import.meta.hot) {
  import.meta.hot.accept(${JSON.stringify(entry)}, (nextMod) => {
    renderStudio(nextMod ?? UserEntry);
  });
}
`;
}

function buildRenderEntryCode(userEntryPath: string): string {
  const entry = toPosixPath(userEntryPath);
  return `
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  CompositionCollector,
  FlowmotionProvider,
  getRegisteredRoot,
  resetDelays,
  resolveCompositionMetadata,
  waitForAllDelays,
} from 'flowmotion';
import * as UserEntry from ${JSON.stringify(entry)};

const RootComponent = getRegisteredRoot() ?? UserEntry.default ?? null;

function collectCompositionsSync(Root) {
  return new Promise((resolve) => {
    if (!Root) {
      resolve([]);
      return;
    }
    const container = document.createElement('div');
    container.style.display = 'none';
    document.body.appendChild(container);
    const list = [];
    const root = createRoot(container);
    root.render(
      React.createElement(
        CompositionCollector,
        {
          onRegister: (def) => {
            if (!list.some((item) => item.id === def.id)) {
              list.push(def);
            }
          },
        },
        React.createElement(Root)
      )
    );
    queueMicrotask(() => {
      setTimeout(() => {
        root.unmount();
        container.remove();
        resolve(list);
      }, 20);
    });
  });
}

function RenderHarness() {
  const [active, setActive] = useState(null);
  const [renderState, setRenderState] = useState({ frame: 0, seq: 0 });
  const samplesRef = useRef([]);
  const commitResolveRef = useRef(null);

  useEffect(() => {
    if (commitResolveRef.current) {
      const fn = commitResolveRef.current;
      commitResolveRef.current = null;
      fn();
    }
  });

  useEffect(() => {
    const waitForPaint = () =>
      Promise.race([
        new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        new Promise((r) => setTimeout(r, 34)),
      ]);

    window.__FLOWMOTION__ = {
      async getCompositions(inputProps) {
        const defs = await collectCompositionsSync(RootComponent);
        const results = [];
        for (const def of defs) {
          const meta = await resolveCompositionMetadata(def, inputProps);
          results.push(meta);
        }
        return results;
      },

      async selectComposition(id, inputProps) {
        const defs = await collectCompositionsSync(RootComponent);
        const def = defs.find((d) => d.id === id);
        if (!def) {
          throw new Error('Composition "' + id + '" not found. Available: ' + defs.map((d) => d.id).join(', '));
        }
        const meta = await resolveCompositionMetadata(def, inputProps);
        resetDelays();
        await new Promise((resolve) => {
          commitResolveRef.current = resolve;
          setActive({ def, meta });
          setRenderState((prev) => ({ frame: 0, seq: prev.seq + 1 }));
        });
        await document.fonts.ready;
        await waitForAllDelays(30000);
        await waitForPaint();
        return meta;
      },

      async seekToFrame(targetFrame) {
        samplesRef.current = [];
        await new Promise((resolve) => {
          commitResolveRef.current = resolve;
          setRenderState((prev) => ({ frame: targetFrame, seq: prev.seq + 1 }));
        });
        await document.fonts.ready;
        await waitForAllDelays(30000);
        await waitForPaint();
        return samplesRef.current;
      },
    };

    window.__FLOWMOTION_READY__ = true;
  }, []);

  if (!active) {
    return null;
  }

  const { def, meta } = active;
  const Comp = def.component;
  const videoConfig = {
    id: meta.id,
    width: meta.width,
    height: meta.height,
    fps: meta.fps,
    durationInFrames: meta.durationInFrames,
    defaultProps: meta.defaultProps,
  };
  const timelineState = {
    frame: renderState.frame,
    playing: false,
    playbackRate: 1,
    isRendering: true,
    muted: false,
    volume: 1,
  };

  return React.createElement(
    'div',
    {
      id: 'flowmotion-stage',
      style: {
        width: meta.width,
        height: meta.height,
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#000000',
      },
    },
    React.createElement(
      FlowmotionProvider,
      {
        videoConfig,
        timelineState,
        onCollectAudioSample: (sample) => {
          samplesRef.current.push(sample);
        },
      },
      React.createElement(Comp, meta.props)
    )
  );
}

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Flowmotion RenderHarness mount container #root not found.');
}
createRoot(rootEl).render(React.createElement(RenderHarness));
`;
}

function buildHtml(mode: 'studio' | 'render'): string {
  const scriptSrc =
    mode === 'studio' ? `/@id/${VIRTUAL_STUDIO_ID}` : VIRTUAL_RENDER_ID;
  const title = mode === 'studio' ? 'Flowmotion Studio' : 'Flowmotion Renderer';
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <style>
      html, body, #root {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: ${mode === 'studio' ? '#0b0d12' : 'transparent'};
      }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="${scriptSrc}"></script>
  </body>
</html>`;
}

/**
 * Vite plugin providing virtual HTML/entry modules for Flowmotion Studio and headless render bundles.
 */
export function flowmotionVitePlugin({
  mode,
  userEntryPath,
  projectRoot,
  aiProviderOverride,
  aiTtsOverride,
  exportOverride,
  authEnabled = true,
  authStore: providedAuthStore,
}: {
  mode: 'studio' | 'render';
  userEntryPath: string;
  projectRoot?: string;
  aiProviderOverride?: AiProviderHandler;
  aiTtsOverride?: AiTtsHandler;
  exportOverride?: StudioExportHandler;
  authEnabled?: boolean;
  authStore?: UserAuthStore;
}): Plugin {
  const packageRoot = getFlowmotionPackageRoot();
  const targets = getImportTargets(packageRoot);
  const virtualHtmlPath = projectRoot
    ? toPosixPath(resolve(projectRoot, 'index.html'))
    : null;

  return {
    name: 'flowmotion-vite-plugin',
    enforce: 'pre',

    config() {
      return {
        optimizeDeps:
          mode === 'studio'
            ? {
                include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'],
              }
            : undefined,
        resolve: {
          dedupe: ['react', 'react-dom'],
          alias: [
            { find: /^flowmotion\/themes\/stick$/, replacement: targets.themesStick },
            { find: /^flowmotion\/themes\/conversation$/, replacement: targets.themesConversation },
            { find: /^flowmotion\/themes\/text-image$/, replacement: targets.themesTextImage },
            { find: /^flowmotion\/themes\/charts$/, replacement: targets.themesCharts },
            { find: /^flowmotion\/themes$/, replacement: targets.themes },
            { find: /^flowmotion\/player$/, replacement: targets.player },
            { find: /^flowmotion\/studio$/, replacement: targets.studio },
            { find: /^flowmotion$/, replacement: targets.core },
          ],
        },
      };
    },

    resolveId(id) {
      if (id === VIRTUAL_STUDIO_ID || id === `/@id/${VIRTUAL_STUDIO_ID}`) {
        return RESOLVED_VIRTUAL_STUDIO_ID;
      }
      if (
        id === VIRTUAL_RENDER_ID ||
        id === `/${VIRTUAL_RENDER_ID}` ||
        id === `/@id/${VIRTUAL_RENDER_ID}`
      ) {
        return RESOLVED_VIRTUAL_RENDER_ID;
      }
      if (mode === 'render') {
        const normalized = toPosixPath(id);
        if (
          id === 'index.html' ||
          (virtualHtmlPath && normalized === virtualHtmlPath)
        ) {
          return virtualHtmlPath ?? resolve('index.html');
        }
      }
      return null;
    },

    load(id) {
      if (id === RESOLVED_VIRTUAL_STUDIO_ID) {
        return buildStudioEntryCode(userEntryPath);
      }
      if (id === RESOLVED_VIRTUAL_RENDER_ID) {
        return buildRenderEntryCode(userEntryPath);
      }
      if (mode === 'render') {
        const normalized = toPosixPath(id);
        if (
          id === 'index.html' ||
          (virtualHtmlPath && normalized === virtualHtmlPath)
        ) {
          return buildHtml('render');
        }
      }
      return null;
    },

    configureServer(server) {
      if (mode !== 'studio') return;
      const rootDir = projectRoot ?? server.config.root ?? process.cwd();
      const loadedEnv = loadEnv('development', rootDir, '');
      const mergedEnv: Record<string, string | undefined> = {
        ...loadedEnv,
        ...process.env,
      };
      const notifyFilesChanged = (absPaths: string[]) => {
        const rootTsx = resolve(rootDir, 'src/Root.tsx');
        const rootTs = resolve(rootDir, 'src/Root.ts');
        const candidates = new Set<string>([
          ...absPaths,
          rootTsx,
          rootTs,
          userEntryPath,
        ]);
        for (const p of candidates) {
          const mod = server.moduleGraph.getModuleById(toPosixPath(p));
          if (mod) {
            server.moduleGraph.invalidateModule(mod);
          }
        }
        for (const p of absPaths) {
          server.watcher.emit(existsSync(p) ? 'change' : 'unlink', p);
        }
        if (existsSync(rootTsx)) {
          server.watcher.emit('change', rootTsx);
        } else if (existsSync(rootTs)) {
          server.watcher.emit('change', rootTs);
        }
      };

      const ownedAuthStore = authEnabled && !providedAuthStore ? new UserAuthStore(rootDir) : undefined;
      const authStore = authEnabled ? (providedAuthStore ?? ownedAuthStore) : undefined;
      if (ownedAuthStore) {
        server.httpServer?.once('close', () => ownedAuthStore.close());
      }

      const authMiddleware = createStudioAuthMiddleware({
        projectRoot: rootDir,
        authStore,
        authEnabled,
        onDeleteUserVideos: async (compositionIds) => {
          const changed = await deleteCompositionsForUser(rootDir, compositionIds);
          if (changed.length > 0) {
            notifyFilesChanged(changed);
          }
        },
      });

      const aiMiddleware = createStudioAiMiddleware({
        projectRoot: rootDir,
        env: mergedEnv,
        providerOverride: aiProviderOverride,
        ttsOverride: aiTtsOverride,
        authStore,
        authEnabled,
        onFilesChanged: notifyFilesChanged,
      });

      const exportMiddleware = createStudioExportMiddleware({
        projectRoot: rootDir,
        userEntryPath,
        exportOverride,
        authStore,
        authEnabled,
      });

      const docsRoot = resolve(packageRoot, 'docs');
      server.middlewares.use('/__flowmotion/docs', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        const rawPath = (req.url?.split('?')[0] ?? '/').trim();
        let decodedPath: string;
        try {
          decodedPath = decodeURIComponent(rawPath);
        } catch {
          res.statusCode = 400;
          res.end('Bad docs path');
          return;
        }
        const relTrimmed = decodedPath.replace(/^\/+/, '');
        const segments = relTrimmed.split('/').filter(Boolean);
        if (segments.some((s) => s === '..')) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        const relTarget = relTrimmed === '' ? 'Flowmotion_Help_Manual.html' : relTrimmed;
        const absTarget = resolve(docsRoot, relTarget);
        const relFromDocs = relative(docsRoot, absTarget);
        if (!relFromDocs || relFromDocs.startsWith('..') || isAbsolute(relFromDocs)) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        if (!existsSync(absTarget)) {
          res.statusCode = 404;
          res.end('Documentation file not found');
          return;
        }
        const info = statSync(absTarget);
        if (!info.isFile()) {
          res.statusCode = 404;
          res.end('Documentation file not found');
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', getDocsMimeType(absTarget));
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        createReadStream(absTarget).pipe(res);
      });

      server.middlewares.use(authMiddleware);
      server.middlewares.use(aiMiddleware);
      server.middlewares.use(exportMiddleware);
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0];
        if (url === '/' || url === '/index.html') {
          try {
            const transformed = await server.transformIndexHtml(url, buildHtml('studio'));
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.statusCode = 200;
            res.end(transformed);
            return;
          } catch (err) {
            next(err);
            return;
          }
        }
        next();
      });
    },
  };
}
