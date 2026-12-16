import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

export interface StaticBundleServer {
  serveUrl: string;
  resolveAssetPath: (urlPath: string) => string | null;
  close: () => Promise<void>;
}

/**
 * Starts a local HTTP server on 127.0.0.1 serving a bundled Flowmotion app directory.
 */
export async function serveStaticBundle(bundleDir: string): Promise<StaticBundleServer> {
  const root = resolve(bundleDir);

  const resolveAssetPath = (rawUrlPath: string): string | null => {
    if (rawUrlPath.length > 4096) {
      return null;
    }
    let cleanPath: string;
    try {
      cleanPath = decodeURIComponent(rawUrlPath.split('?')[0] ?? '/');
    } catch {
      return null;
    }
    const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
    const full = normalize(join(root, rel));
    if (!full.startsWith(root)) {
      return null;
    }
    if (existsSync(full)) {
      return full;
    }
    return null;
  };

  const server = createServer(async (req, res) => {
    try {
      const reqUrl = req.url ?? '/';
      let filePath = resolveAssetPath(reqUrl);
      if (!filePath) {
        const fallback = join(root, 'index.html');
        if (existsSync(fallback)) {
          filePath = fallback;
        } else {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
      }

      const fileStat = await stat(filePath);
      if (fileStat.isDirectory()) {
        filePath = join(filePath, 'index.html');
      }

      const content = await readFile(filePath);
      const ext = extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.statusCode = 200;
      res.end(content);
    } catch (err) {
      res.statusCode = 500;
      res.end(err instanceof Error ? err.message : 'Internal server error');
    }
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', rejectListen);
      resolveListen();
    });
  });

  const addr = server.address() as AddressInfo;
  const serveUrl = `http://127.0.0.1:${addr.port}`;

  return {
    serveUrl,
    resolveAssetPath,
    close: () =>
      new Promise<void>((resolveClose, rejectClose) => {
        server.close((err) => (err ? rejectClose(err) : resolveClose()));
      }),
  };
}
