# Kova Companion

[![Next.js](https://img.shields.io/badge/Next.js-16-0B0A0B?style=flat-square&logo=nextdotjs&logoColor=F5F3F0)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-0B0A0B?style=flat-square&logo=typescript&logoColor=F5F3F0)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-0B0A0B?style=flat-square&logo=tailwindcss&logoColor=F5F3F0)](https://tailwindcss.com/)
[![yt-dlp](https://img.shields.io/badge/yt--dlp-Audio_320k-E85D4A?style=flat-square)](https://github.com/yt-dlp/yt-dlp)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-ID3v2.3_%26_ffprobe-0B0A0B?style=flat-square&logo=ffmpeg&logoColor=F5F3F0)](https://ffmpeg.org/)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-E85D4A?style=flat-square)](./LICENSE)

Tu estudio local para pasar playlists de Spotify a archivos **MP3 impecables** y llevarlos directos al móvil en cuestión de minutos.

**Kova Companion** nace para quienes coleccionan su propia música sin depender de suscripciones ni pasos manuales eternos. Le entregas un archivo `.csv` de **Exportify** y la aplicación se encarga de todo el trabajo pesado en tu propio ordenador:

- **Audio limpio a 320 kbps sin normalizar:** descarga cada canción en formato MP3 a máxima calidad constante, respetando la dinámica original y priorizando la velocidad en listas largas.
- **Adiós a Mp3tag:** incrusta automáticamente etiquetas **ID3v2.3** (título, artistas bien separados, álbum, año, número de pista y género) junto con carátulas cuadradas oficiales de **1000×1000 px**.
- **Editor integrado en el navegador:** revisa tus carpetas locales, cambia un vídeo si prefieres otra versión o ajusta etiquetas y portadas de forma individual o en lote.
- **Transferencia sin cables por QR Wi-Fi:** escanea un código QR desde el teléfono en tu misma red local y descarga tus MP3 junto con el archivo `.json` exacto de la playlist listo para importar en **[Kova](https://kovaplayer.vercel.app)**.

---

## Capturas de pantalla

| Cola de descarga | Editor ID3 integrado | Transferencia por QR Wi-Fi |
| :---: | :---: | :---: |
| ![Cola de descarga](./docs/screenshots/queue.png) | ![Editor ID3 integrado](./docs/screenshots/editor.png) | ![Transferencia por QR Wi-Fi](./docs/screenshots/qr-share.png) |
| *Importación de CSV de Exportify y progreso en tiempo real* | *Edición rápida de metadatos ID3v2.3 y carátulas 1:1* | *Envío directo al móvil con respaldo JSON para Kova* |

---

## Requisitos previos

Antes de empezar, asegúrate de tener instaladas estas herramientas y disponibles en el `PATH` de tu sistema (puedes comprobarlo desde la pestaña **Ajustes** dentro de la propia app):

- **Node.js 20+**
- **yt-dlp**
- **FFmpeg** (incluye **ffprobe**)

En Windows puedes instalar `yt-dlp` y `FFmpeg` fácilmente con `winget`:

```powershell
winget install yt-dlp.yt-dlp
winget install Gyan.FFmpeg
```

---

## Instalación local

1. Clona el repositorio en tu equipo:

```bash
git clone https://github.com/Zauk99/kova-companion.git
cd kova-companion
```

2. Instala las dependencias:

```bash
npm install
```

3. Arranca el servidor en modo desarrollo en el puerto `3001`:

```bash
npm run dev -- -p 3001
```

Abre [http://localhost:3001](http://localhost:3001) en tu navegador y entra en **Ajustes** para confirmar que `yt-dlp`, `ffmpeg` y `ffprobe` aparecen en verde.

---

## Uso diario en Windows

Para no tener que abrir la terminal cada vez que quieras preparar una playlist, haz doble clic en:

```text
abrir-kova-companion.bat
```

- La primera vez compilará la versión de producción automáticamente y abrirá [http://localhost:3001](http://localhost:3001).
- El servidor se inicia escuchando en tu red Wi-Fi local (`0.0.0.0:3001`) para que el móvil pueda escanear el código QR y bajar tus playlists sin cables.
- **Importante la primera vez:** cuando aparezca el aviso del firewall de **Windows Defender**, marca la casilla **Redes privadas** y pulsa **Permitir acceso** para que el teléfono pueda conectarse a tu PC por Wi-Fi.

---

## Flujo recomendado con Kova

1. Exporta tu playlist desde **Exportify** en formato `.csv`.
2. Cárgalo en la pestaña **Cola** de Kova Companion y deja que descargue y etiquete todas las pistas en `./downloads/`.
3. Si quieres retocar algún título, género o portada, hazlo desde **Biblioteca**.
4. Genera el **código QR**, escanéalo desde el móvil y abre los archivos junto con el JSON de la playlist en **[Kova](https://kovaplayer.vercel.app)**.

---

## Licencia

Este proyecto se distribuye bajo la **Licencia MIT**. Eres libre de usarlo, adaptarlo y mejorarlo para tu propia colección musical.
