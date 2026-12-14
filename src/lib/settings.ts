import fs from 'node:fs/promises';
import path from 'node:path';
import type { CompanionSettings } from '@/types/kova';
import { DATA_ROOT, SETTINGS_FILE_PATH } from '@/lib/paths';

export const DEFAULT_SETTINGS: CompanionSettings = {
  maxConcurrency: 2,
  delayMinMs: 1500,
  delayMaxMs: 3500,
  useCookiesFile: false,
  durationToleranceSec: 15,
};

export type SettingsValidationResult =
  | { ok: true; data: CompanionSettings }
  | { ok: false; error: string };

function isFiniteInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value);
}

/**
 * Valida los ajustes recibidos desde el cliente o disco aplicando límites seguros.
 */
export function validateCompanionSettings(
  input: unknown
): SettingsValidationResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return {
      ok: false,
      error: 'El formato de los ajustes no es válido.',
    };
  }

  const record = input as Record<string, unknown>;
  const {
    maxConcurrency,
    delayMinMs,
    delayMaxMs,
    useCookiesFile,
    durationToleranceSec,
  } = record;

  if (!isFiniteInteger(maxConcurrency) || maxConcurrency < 1 || maxConcurrency > 3) {
    return {
      ok: false,
      error: 'La concurrencia máxima debe ser un número entero entre 1 y 3.',
    };
  }

  if (!isFiniteInteger(delayMinMs) || delayMinMs < 0 || delayMinMs > 60_000) {
    return {
      ok: false,
      error: 'La pausa mínima debe estar entre 0 y 60000 ms.',
    };
  }

  if (!isFiniteInteger(delayMaxMs) || delayMaxMs < delayMinMs || delayMaxMs > 120_000) {
    return {
      ok: false,
      error: 'La pausa máxima debe ser mayor o igual a la mínima y no superar 120000 ms.',
    };
  }

  if (typeof useCookiesFile !== 'boolean') {
    return {
      ok: false,
      error: 'El ajuste de cookies.txt debe ser verdadero o falso.',
    };
  }

  if (
    !isFiniteInteger(durationToleranceSec) ||
    durationToleranceSec < 1 ||
    durationToleranceSec > 120
  ) {
    return {
      ok: false,
      error: 'La tolerancia de duración debe estar entre 1 y 120 segundos.',
    };
  }

  return {
    ok: true,
    data: {
      maxConcurrency,
      delayMinMs,
      delayMaxMs,
      useCookiesFile,
      durationToleranceSec,
    },
  };
}

/**
 * Lee `./data/settings.json`. Si no existe o está dañado, devuelve los valores por defecto.
 */
export async function readSettings(): Promise<CompanionSettings> {
  try {
    const raw = await fs.readFile(SETTINGS_FILE_PATH, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    const validated = validateCompanionSettings(parsed);
    if (validated.ok) {
      return validated.data;
    }
    return { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Guarda los ajustes de forma atómica en `./data/settings.json`.
 */
export async function writeSettings(
  settings: CompanionSettings
): Promise<CompanionSettings> {
  const validated = validateCompanionSettings(settings);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  await fs.mkdir(DATA_ROOT, { recursive: true });
  const tempPath = path.join(DATA_ROOT, `settings.${process.pid}.${Date.now()}.tmp`);
  const payload = `${JSON.stringify(validated.data, null, 2)}\n`;

  await fs.writeFile(tempPath, payload, 'utf8');
  await fs.rename(tempPath, SETTINGS_FILE_PATH);

  return validated.data;
}
