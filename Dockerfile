FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Pre-download the background-removal model at build time so the runtime
# container needs no egress to huggingface.co.
# NOTE: base image is bookworm-slim (glibc), not alpine: the onnxruntime-node
# prebuilt binaries used by @huggingface/transformers require glibc.
ENV MODEL_CACHE_DIR=/app/model-cache
RUN node --input-type=module -e "import { pipeline, env } from '@huggingface/transformers'; env.cacheDir = process.env.MODEL_CACHE_DIR; await pipeline('image-segmentation', 'onnx-community/ISNet-ONNX', { device: 'cpu', dtype: 'fp32' }); console.log('background-removal model cached');"

FROM node:22-bookworm-slim AS runner

WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/model-cache ./model-cache
COPY --from=builder /app/package.json ./

ENV HOST=0.0.0.0
ENV PORT=4321
ENV MODEL_CACHE_DIR=/app/model-cache
EXPOSE 4321
CMD ["node", "./dist/server/entry.mjs"]