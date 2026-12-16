const BASE_GLOBAL_KEY = '__FLOWMOTION_STATIC_BASE__';

export function setStaticBasePath(basePath: string): void {
  (globalThis as Record<string, unknown>)[BASE_GLOBAL_KEY] = basePath;
}

/**
 * Resolves a file path inside the project's `public/` directory for use in `<Img>` and `<Audio>`.
 */
export function staticFile(path: string): string {
  if (/^(https?:|data:|blob:)/i.test(path)) {
    return path;
  }
  const base = ((globalThis as Record<string, unknown>)[BASE_GLOBAL_KEY] as string | undefined) ?? '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = path.replace(/^\/+/, '');
  return `${normalizedBase}${normalizedPath}`;
}
