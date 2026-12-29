# 🔄 File Conversor

A private, server-side file conversion web application. Upload images, archives, or documents — they get converted directly on the server and returned as a download. Files are never stored, logs are never kept.

🌐 **Live site:** [conversor.miixzify.es](https://conversor.miixzify.es)

## ✨ Features

- **Image conversion** — JPG, PNG, WebP, AVIF, GIF, TIFF, BMP, HEIF/HEIC
- **Archive extraction** — ZIP, TAR.GZ, TAR, TGZ, TBZ2, TAR.BZ2
- **Document conversion** — DOCX → PDF (via mammoth)
- **Background removal** — cut the background out of JPG/PNG/WebP/… with an AI segmentation model
- **PDF tools** — add or remove a password (owner password) from PDFs
- **Drag & drop** with batch support (convert all files at once)
- **Private** — all conversions happen on the server in memory. No files are written to permanent storage.
- **Up to 50 MB** per file

## 🛠️ Tech Stack

| Layer         | Technology                                       |
| ------------- | ------------------------------------------------ |
| Framework     | [Astro 5](https://astro.build) (SSR)             |
| UI            | [React 19](https://react.dev) (Server Islands)   |
| Styling       | [Tailwind CSS 4](https://tailwindcss.com)        |
| Language      | [TypeScript](https://www.typescriptlang.org/)    |
| Image lib     | [sharp](https://sharp.pixelplumbing.com/)        |
| Background removal | [ISNet](https://github.com/xuebinqin/ISNet) (AGPL-3.0) via [@huggingface/transformers](https://github.com/huggingface/transformers.js) + onnxruntime-node |
| PDF lib       | [mupdf](https://mupdf.com/) + [pdfkit](http://pdfkit.org/) |
| DOCX lib      | [mammoth.js](https://github.com/mwilliamson/mammoth.js) |
| Archive lib   | [jszip](https://github.com/Stuk/jszip) + [tar](https://github.com/npm/node-tar) |
| Container     | [Docker](https://www.docker.com/) (multi-stage build) |
| Deploy        | [Compose](https://docs.docker.com/compose/) / [Komodo](https://komo.do/) |

## 🚀 Getting Started

### Prerequisites

- [Node.js 22+](https://nodejs.org/)
- [Docker](https://www.docker.com/) *(optional, for containerised deployment)*

### Local Development

```bash
# Install dependencies
npm install

# Start the dev server (hot reload)
npm run dev
```

Open [http://localhost:4321](http://localhost:4321) in your browser.

### Build for Production

```bash
npm run build
npm run preview
```

## 📦 Project Structure

```
src/
├── layouts/
│   └── Layout.astro          # Base HTML layout (head, meta, styles)
├── pages/
│   ├── index.astro            # Main page — mounts React islands
│   └── api/
│       ├── convert.ts         # File conversion endpoint
│       ├── remove-background.ts # Background removal endpoint
│       ├── pdf.ts             # PDF password endpoint
│       └── visits.ts          # Visit counter endpoint
├── components/
│   ├── FileConverter.tsx      # Drag & drop converter (React island)
│   ├── BackgroundRemover.tsx  # Background removal UI (React island)
│   ├── PdfTools.tsx           # PDF password tools (React island)
│   ├── SupportedFormats.astro # Formats grid (Astro Server Island)
│   └── VisitCounter.tsx       # Live visit counter (React island)
├── lib/
│   ├── converters/
│   │   ├── image.ts           # sharp-based image conversion
│   │   ├── archive.ts         # JSZip + tar extraction
│   │   └── document.ts        # mammoth DOCX → PDF
│   ├── remove-background.ts   # ISNet background removal
│   ├── formats.ts             # Supported format definitions
│   └── visits.ts              # In-memory visit counter
├── styles/
│   └── global.css             # Tailwind base + CSS custom properties
└── env.d.ts                   # Type declarations
```

## 🔑 Server Islands

This app uses [Astro Server Islands](https://docs.astro.build/en/guides/server-islands/) to progressively enhance a static page:

1. **`index.astro`** — renders the initial HTML (header + footer + fallback content).
2. **`<SupportedFormats server:defer />`** — an Astro island that loads *after* the main page renders, fetching format data from the server.
3. **`<FileConverter client:load />`** — a React island that hydrates on the client for interactive drag & drop.
4. **`<PdfTools client:load />`** — a React island for PDF password add/remove.

## 🪄 Background Removal

Upload an image and the app runs [ISNet](https://github.com/xuebinqin/ISNet) (general-use salient object detection — the model the rembg ecosystem ships as `isnet-general-use`) on the server to segment the foreground, returning a transparent PNG. Everything happens in server memory — no file is written to disk.

- **Model:** [`onnx-community/ISNet-ONNX`](https://huggingface.co/onnx-community/ISNet-ONNX) — ONNX export licensed **AGPL-3.0**, ~176 MB in fp32.
- **License note:** the model is AGPL-3.0 (copyleft). The app itself stays MIT; the model is a separately-downloaded runtime artifact, not linked into this codebase. If AGPL is a concern for your use, swap `MODEL_ID` in `src/lib/remove-background.ts` for a permissively-licensed alternative.
- **Runtime:** `@huggingface/transformers` (transformers.js) on CPU via `onnxruntime-node`; the session is created lazily on first use and reused. Peak memory ~1 GB, a few seconds per image.
- **Model cache:** weights are downloaded once and cached under `MODEL_CACHE_DIR` (default: transformers.js cache). The Docker image pre-downloads them at build time into `/app/model-cache`, so the running container needs no outbound access.
- **Limits:** same as other converters — up to 50 MB per image. Input formats: JPG, PNG, WebP, AVIF, GIF, TIFF, BMP, HEIF/HEIC.
- **Note:** the first request after a container start pays a one-time session load (a few seconds), subsequent requests are faster.

## 🔄 Supported Conversions

### Images (via sharp)

| Input | Output formats |
|-------|---------------|
| JPG, PNG, WebP, AVIF, GIF, TIFF, BMP, HEIF, HEIC | PNG, JPEG, WebP, AVIF |

> HEIF/HEIC output depends on libheif availability. Animated GIFs are converted from the first frame only.

### Archives

| Input | Extracted files |
|-------|----------------|
| ZIP | All contained files |
| TAR, .TAR, .TAR.GZ, .TGZ, .TBZ2, .TAR.BZ2 | All contained files |

> Extracted files are returned as a ZIP archive for convenience.

### Documents

| Input | Output |
|-------|--------|
| DOCX | PDF (via mammoth → HTML → pdfkit) |

### PDF Tools

| Action | Input | Output |
|--------|-------|--------|
| Remove password | PDF with owner password | Unlocked PDF |
| Add password | PDF | PDF with owner password |

## 🔒 Privacy

- All conversions happen **on the server in memory**.
- **No files** are written to permanent storage.
- Converted files are streamed directly to the browser as a download.
- Visit count is kept **in memory only** and resets on container restart.

## 🐳 Docker

Multi-stage build:

```dockerfile
# Stage 1 — build
FROM node:22-bookworm-slim AS builder
...
RUN npm ci && npm run build
RUN <pre-download ISNet model into /app/model-cache>

# Stage 2 — runtime
FROM node:22-bookworm-slim AS runner
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/model-cache ./model-cache
```

```bash
docker build -t file-conversor .
docker run -p 4321:4321 file-conversor
```

## ⚙️ Environment

No environment variables are required. The app listens on `0.0.0.0:4321` by default.

Optional overrides (useful outside Docker):

| Variable | Default | Description |
|----------|---------|-------------|
| `HOST` | `0.0.0.0` | Bind address |
| `PORT` | `4321` | Listen port |
| `MODEL_CACHE_DIR` | transformers.js cache | Where background-removal weights are cached |

## 📄 License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.