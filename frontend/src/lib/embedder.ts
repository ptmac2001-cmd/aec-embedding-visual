/**
 * In-browser text embedding with transformers.js, running the fine-tuned
 * AEC bge-small model exported to quantized ONNX (see backend/training/export_onnx.py).
 *
 * The model (~34 MB) is downloaded once on first search and cached by the
 * browser. bge models use CLS pooling + L2 normalization.
 */

import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'

const MODEL_ID = 'aec-bge-small'

let embedderPromise: Promise<FeatureExtractionPipeline> | null = null

export function getEmbedder(): Promise<FeatureExtractionPipeline> {
  if (!embedderPromise) {
    env.allowRemoteModels = false
    env.allowLocalModels = true
    env.localModelPath = `${import.meta.env.BASE_URL}models/`
    embedderPromise = pipeline('feature-extraction', MODEL_ID, {
      dtype: 'q8',
    }) as Promise<FeatureExtractionPipeline>
    embedderPromise.catch(() => {
      embedderPromise = null // allow retry after a failed load
    })
  }
  return embedderPromise
}

export async function embedText(text: string): Promise<Float32Array> {
  const embedder = await getEmbedder()
  const output = await embedder(text, { pooling: 'cls', normalize: true })
  return output.data as Float32Array
}
