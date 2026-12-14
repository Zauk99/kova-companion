import { spawn } from 'node:child_process';
import { resolveSafeDownloadPath } from '@/lib/paths';

const FFPROBE_TIMEOUT_MS = 15_000;

/**
 * Obtiene la duración exacta en segundos flotantes de un archivo de audio
 * dentro de `./downloads` ejecutando `ffprobe` mediante `spawn` (`shell: false`).
 * Devuelve `0` únicamente como último recurso si falla la lectura o el binario.
 */
export async function probeAudioDurationSec(
  absolutePath: string
): Promise<number> {
  let safePath: string;
  try {
    safePath = resolveSafeDownloadPath(absolutePath);
  } catch {
    return 0;
  }

  const args = [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    safePath,
  ];

  return new Promise<number>((resolve) => {
    let stdout = '';
    let settled = false;

    const finish = (value: number): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(Number.isFinite(value) && value > 0 ? value : 0);
    };

    let child;
    try {
      child = spawn('ffprobe', args, {
        shell: false,
        windowsHide: true,
      });
    } catch {
      finish(0);
      return;
    }

    const timer = setTimeout(() => {
      child.kill();
      finish(0);
    }, FFPROBE_TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });

    child.on('error', () => {
      finish(0);
    });

    child.on('close', (code) => {
      if (code !== 0) {
        finish(0);
        return;
      }

      const rawLine = stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line.length > 0);

      if (!rawLine) {
        finish(0);
        return;
      }

      const parsed = Number.parseFloat(rawLine);
      finish(Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
    });
  });
}
