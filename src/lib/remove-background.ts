import sharp from 'sharp';
import { env, pipeline, RawImage } from '@huggingface/transformers';

/**
 * Server-side background removal.
 *
 * Model: `onnx-community/ISNet-ONNX` — the ONNX export of ISNet (general-use
 * salient object detection, the same model the rembg ecosystem ships as
 * `isnet-general-use`). Licensed AGPL-3.0 (see README). Runs on CPU through
 * onnxruntime-node; peak memory ~1 GB, a few seconds per image.
 *
 * The inference session is created lazily on the first request and reused
 * afterwards. Model weights are cached under `MODEL_CACHE_DIR` (the Dockerfile
 * pre-downloads them at build time so the running container needs no egress).
 */

const MODEL_ID = 'onnx-community/ISNet-ONNX';

/** Thrown when the model weights/session cannot be loaded (e.g. no egress). */
export class ModelUnavailableError extends Error {
  constructor(cause?: unknown) {
    super(
      'Background removal model could not be loaded. The server may lack connectivity to huggingface.co.',
    );
    this.name = 'ModelUnavailableError';
    if (cause instanceof Error) this.cause = cause;
  }
}

type SegmentationPipeline = Awaited<ReturnType<typeof createPipeline>>;

function createPipeline() {
  return pipeline('image-segmentation', MODEL_ID, {
    device: 'cpu',
    dtype: 'fp32',
  });
}

let pipelinePromise: Promise<SegmentationPipeline> | null = null;

function getPipeline(): Promise<SegmentationPipeline> {
  if (!pipelinePromise) {
    if (process.env.MODEL_CACHE_DIR) {
      env.cacheDir = process.env.MODEL_CACHE_DIR;
    }
    pipelinePromise = createPipeline().catch((err: unknown) => {
      // Do not cache a failed load — the next request may succeed.
      pipelinePromise = null;
      throw new ModelUnavailableError(err);
    });
  }
  return pipelinePromise;
}

/**
 * Removes the background of an image and returns a PNG with an alpha channel.
 *
 * The original alpha (if the input had one) is preserved and multiplied with
 * the predicted foreground mask. EXIF orientation is applied before processing
 * so the output matches what the user sees in an editor.
 */
export async function removeBackground(input: Buffer): Promise<Buffer> {
  const segment = await getPipeline();

  // Decode to raw pixels + apply EXIF orientation. The result may have 3 or 4
  // channels depending on whether the source had an alpha channel.
  const base = await sharp(input)
    .rotate()
    .raw()
    .toColorspace('srgb')
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = base.info;

  // The model expects RGB; strip any source alpha for the model input and
  // keep the original alpha around for the final composite.
  const rgb =
    channels === 3
      ? base.data
      : await sharp(base.data, { raw: { width, height, channels } })
          .removeAlpha()
          .raw()
          .toBuffer();

  const modelImage = new RawImage(new Uint8ClampedArray(rgb), width, height, 3);

  const result = await segment(modelImage);
  const mask = result[0]?.mask;
  if (!mask) {
    throw new Error('The model did not return a segmentation mask for this image.');
  }

  // Resize the model-resolution mask back to the original image size.
  const maskGray = await sharp(Buffer.from(mask.data), {
    raw: { width: mask.width, height: mask.height, channels: mask.channels },
  })
    .resize(width, height, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();

  // Composite: original pixels + (original alpha × foreground mask).
  const rgba = Buffer.alloc(width * height * 4);
  const pixelCount = width * height;
  for (let i = 0; i < pixelCount; i++) {
    const originalAlpha = channels === 4 ? base.data[i * 4 + 3] : 255;
    rgba[i * 4] = rgb[i * 3];
    rgba[i * 4 + 1] = rgb[i * 3 + 1];
    rgba[i * 4 + 2] = rgb[i * 3 + 2];
    rgba[i * 4 + 3] = Math.round((originalAlpha * maskGray[i]) / 255);
  }

  return sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
}