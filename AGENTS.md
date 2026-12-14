# AGENTS.md — Kova Companion

## Contexto rápido
Kova Companion es una aplicación web local en Next.js (App Router) que automatiza la descarga de playlists de Exportify (`.csv`) a `.mp3` de 320 kbps sin normalizar, incrusta metadatos ID3v2.3 y carátulas cuadradas 1:1 (sustituyendo a Mp3tag), y transfiere cada playlist junto con su backup `.json` exacto de Kova al móvil mediante código QR en red Wi-Fi local.

## Fuente de verdad
- Lee `ARCHITECTURE.md` antes de crear rutas, endpoints o módulos nuevos.
- Aplica las skills activas según la capa que toques:
  - `yt-dlp`, `ffmpeg`, `ffprobe`, Deezer ISRC y `node-id3` -> `kova-audio-pipeline`
  - Colas asíncronas, pausas anti-bloqueo, SSE y gestión de memoria -> `kova-job-queue`
  - Estética OLED oscura estilo Kova y Tailwind -> `kova-ui-system`
  - Listas largas, transiciones y vista móvil QR -> `mobile-60fps-motion`
  - Auditoría, rendimiento y tipado -> `mentor-arquitectura-codigo`

## Convenciones obligatorias
- **Idioma:** Toda la interfaz, textos visibles, botones y mensajes de error van en **español**. Nombres de archivos, variables, tipos y endpoints van en **inglés**.
- **TypeScript:** Modo `strict: true`. Prohibido usar `any` explícito o `@ts-ignore`.
- **Seguridad en procesos y disco:**
  - Prohibido ejecutar `yt-dlp`, `ffmpeg` o `ffprobe` con `exec()` o `shell: true`. Usa siempre `spawn()` con array de argumentos.
  - Valida siempre las rutas con `path.resolve()` asegurando que nunca salgan de `./downloads` (prevención de Path Traversal).
  - Nunca expongas ni subas `cookies.txt` ni archivos de `./downloads/`.

## Comandos de verificación
Antes de dar cualquier fase por cerrada, ejecuta y corrige todos los errores en:
1. `npx tsc --noEmit`
2. `npm run lint`
3. `npm run build`

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
