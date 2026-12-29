import type { APIRoute } from 'astro';
import { removeBackground, ModelUnavailableError } from '../../lib/remove-background';

const IMAGE_EXTENSIONS = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'tiff', 'bmp', 'heif', 'heic',
]);
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

function sanitizeFilename(name: string): string {
  return name.replace(/[^\w.\-]/g, '_').replace(/\.{2,}/g, '.');
}

function baseNameWithout(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(0, dot) : filename;
}

export const POST: APIRoute = async ({ request }) => {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid multipart form data.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const fileEntry = formData.get('file');
  if (!(fileEntry instanceof File)) {
    return new Response(JSON.stringify({ error: 'No file provided.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (fileEntry.size > MAX_FILE_SIZE) {
    return new Response(JSON.stringify({ error: 'File exceeds the 50 MB size limit.' }), {
      status: 413,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const originalName = sanitizeFilename(fileEntry.name);
  const sourceExt = originalName.split('.').pop()?.toLowerCase() ?? '';
  const looksLikeImage = fileEntry.type.startsWith('image/');
  if (!IMAGE_EXTENSIONS.has(sourceExt) && !looksLikeImage) {
    return new Response(
      JSON.stringify({ error: 'Unsupported file type. Please provide an image (JPG, PNG, WebP, …).' }),
      { status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const inputBuffer = Buffer.from(await fileEntry.arrayBuffer());

  try {
    const outBuffer = await removeBackground(inputBuffer);
    const baseName = baseNameWithout(originalName);
    return new Response(outBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="${baseName}-no-bg.png"`,
        'Content-Length': String(outBuffer.length),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[remove-background] error:', message);

    if (err instanceof ModelUnavailableError) {
      return new Response(JSON.stringify({ error: message }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: `Background removal failed: ${message}` }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};