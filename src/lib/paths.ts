import path from 'node:path';

export const PROJECT_ROOT = path.resolve(/* turbopackIgnore: true */ process.cwd());
export const DOWNLOADS_ROOT = path.resolve(/* turbopackIgnore: true */ PROJECT_ROOT, 'downloads');
export const DATA_ROOT = path.resolve(/* turbopackIgnore: true */ PROJECT_ROOT, 'data');
export const SETTINGS_FILE_PATH = path.resolve(/* turbopackIgnore: true */ DATA_ROOT, 'settings.json');
export const LIBRARY_INDEX_FILE_PATH = path.resolve(
  /* turbopackIgnore: true */ DATA_ROOT,
  'library-index.json'
);
export const COOKIES_FILE_PATH = path.resolve(/* turbopackIgnore: true */ PROJECT_ROOT, 'cookies.txt');

const WINDOWS_RESERVED_NAMES = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9',
]);

const MAX_SEGMENT_LENGTH = 180;

/**
 * Sanea un nombre de archivo o carpeta para que sea seguro en Windows y POSIX.
 * Elimina caracteres inválidos, puntos/espacios finales y nombres reservados de dispositivo.
 */
export function sanitizeWindowsName(
  input: string,
  fallback = 'sin-nombre'
): string {
  const cleaned = input
    .replace(/[\x00-\x1f]/g, '')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '')
    .slice(0, MAX_SEGMENT_LENGTH)
    .trim();

  if (!cleaned) {
    return fallback;
  }

  const baseName = cleaned.split('.')[0]?.toUpperCase() ?? '';
  if (WINDOWS_RESERVED_NAMES.has(baseName)) {
    return `_${cleaned}`;
  }

  return cleaned;
}

/**
 * Resuelve una ruta dentro de `./downloads` garantizando que nunca escape
 * del directorio raíz de descargas (prevención de Path Traversal).
 */
export function resolveSafeDownloadPath(...segments: string[]): string {
  const resolvedTarget = path.resolve(DOWNLOADS_ROOT, ...segments);
  const relative = path.relative(DOWNLOADS_ROOT, resolvedTarget);

  const escapesRoot =
    relative.startsWith('..') ||
    path.isAbsolute(relative) ||
    relative === '..';

  if (escapesRoot) {
    throw new Error(
      'Ruta no permitida: el acceso está restringido al directorio ./downloads.'
    );
  }

  return resolvedTarget;
}

/**
 * Convierte una ruta absoluta dentro de `./downloads` a formato relativo POSIX.
 */
export function toRelativeDownloadPath(absolutePath: string): string {
  const safePath = resolveSafeDownloadPath(absolutePath);
  return path.relative(DOWNLOADS_ROOT, safePath).split(path.sep).join('/');
}
