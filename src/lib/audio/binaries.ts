import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import type { SystemBinaryStatus, SystemHealthResponse } from '@/types/kova';
import { COOKIES_FILE_PATH } from '@/lib/paths';

type BinaryName = SystemBinaryStatus['name'];

const BINARY_VERSION_ARGS: Record<BinaryName, string[]> = {
  'yt-dlp': ['--version'],
  ffmpeg: ['-version'],
  ffprobe: ['-version'],
};

const BINARY_CHECK_TIMEOUT_MS = 5000;

function extractFirstLine(output: string): string | undefined {
  const firstLine = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  return firstLine;
}

/**
 * Comprueba la disponibilidad de un binario del sistema usando `spawn` con `shell: false`.
 */
export function checkBinary(name: BinaryName): Promise<SystemBinaryStatus> {
  return new Promise((resolve) => {
    const args = BINARY_VERSION_ARGS[name];
    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (status: SystemBinaryStatus): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(status);
    };

    const child = spawn(name, args, {
      shell: false,
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      child.kill();
      finish({
        name,
        available: false,
        error: `Tiempo de espera agotado al comprobar ${name}.`,
      });
    }, BINARY_CHECK_TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });

    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });

    child.on('error', (err: NodeJS.ErrnoException) => {
      const errorMessage =
        err.code === 'ENOENT'
          ? `No se encontró "${name}" en el PATH del sistema.`
          : `Error al ejecutar "${name}": ${err.message}`;

      finish({
        name,
        available: false,
        error: errorMessage,
      });
    });

    child.on('close', (code) => {
      if (code === 0) {
        const version = extractFirstLine(stdout) ?? extractFirstLine(stderr);
        finish({
          name,
          available: true,
          version: version ?? 'Disponible',
        });
        return;
      }

      const detail = extractFirstLine(stderr) ?? extractFirstLine(stdout);
      finish({
        name,
        available: false,
        error: detail
          ? `Código de salida ${String(code)}: ${detail}`
          : `El binario "${name}" finalizó con código ${String(code)}.`,
      });
    });
  });
}

export async function checkCookiesFileExists(): Promise<boolean> {
  try {
    const stat = await fs.stat(COOKIES_FILE_PATH);
    return stat.isFile();
  } catch {
    return false;
  }
}

export async function checkAllBinaries(): Promise<SystemBinaryStatus[]> {
  return Promise.all([
    checkBinary('yt-dlp'),
    checkBinary('ffmpeg'),
    checkBinary('ffprobe'),
  ]);
}

export async function getSystemHealth(): Promise<SystemHealthResponse> {
  const [binaries, cookiesFileExists] = await Promise.all([
    checkAllBinaries(),
    checkCookiesFileExists(),
  ]);

  return {
    binaries,
    cookiesFileExists,
    allAvailable: binaries.every((item) => item.available),
    checkedAt: new Date().toISOString(),
  };
}
