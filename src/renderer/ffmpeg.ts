import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/**
 * Resolves the FFmpeg binary path in priority order:
 * explicit option -> FLOWMOTION_FFMPEG_PATH env -> bundled ffmpeg-static -> 'ffmpeg' on PATH.
 */
export function resolveFfmpegPath(explicitPath?: string): string {
  if (explicitPath && existsSync(explicitPath)) {
    return explicitPath;
  }

  const envPath = process.env.FLOWMOTION_FFMPEG_PATH;
  if (envPath && existsSync(envPath)) {
    return envPath;
  }

  try {
    const staticMod = require('ffmpeg-static') as string | { default?: string } | null;
    const candidate = typeof staticMod === 'string' ? staticMod : staticMod?.default;
    if (candidate && existsSync(candidate)) {
      return candidate;
    }
  } catch {
    // Fall back to system ffmpeg if ffmpeg-static is unavailable
  }

  return 'ffmpeg';
}

export interface RunFfmpegResult {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Runs an FFmpeg command and resolves with exit code and captured output,
 * or throws if the process fails to spawn or exits non-zero (unless allowNonZero is true).
 */
export function runFfmpeg(
  ffmpegPath: string,
  args: string[],
  options: { allowNonZero?: boolean; signal?: AbortSignal } = {},
): Promise<RunFfmpegResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    const onAbort = () => {
      child.kill('SIGTERM');
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    child.on('error', (err) => {
      options.signal?.removeEventListener('abort', onAbort);
      reject(new Error(`Failed to start FFmpeg (${ffmpegPath}): ${err.message}`));
    });

    child.on('close', (code) => {
      options.signal?.removeEventListener('abort', onAbort);
      const exitCode = code ?? 1;
      if (exitCode !== 0 && !options.allowNonZero) {
        reject(new Error(`FFmpeg exited with code ${exitCode}:\n${stderr.slice(-2000)}`));
        return;
      }
      resolve({ code: exitCode, stdout, stderr });
    });
  });
}
