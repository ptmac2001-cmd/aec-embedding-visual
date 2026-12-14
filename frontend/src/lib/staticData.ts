/**
 * Static data layer — loads pre-computed viz data and the int8-quantized
 * embedding matrix from /data/, and runs cosine-similarity search entirely
 * in the browser. No backend required.
 *
 * Row i of the embedding matrix corresponds to umap_3d.json[i].
 */

import type { VizPoint, ClusterInfo, GapRegion } from '../types'

interface EmbeddingIndex {
  quantized: Int8Array
  scales: Float32Array
  count: number
  dim: number
  /** term id -> row index */
  rowById: Map<string, number>
  points3d: VizPoint[]
}

let indexPromise: Promise<EmbeddingIndex> | null = null

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`)
  return res.json()
}

async function fetchBuffer(path: string): Promise<ArrayBuffer> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`)
  return res.arrayBuffer()
}

const pointsPromises = new Map<number, Promise<VizPoint[]>>()

/** Points for the 2D or 3D map, fetched and parsed once (the view and the embedding index share them). */
export function loadPoints(dim: 2 | 3): Promise<VizPoint[]> {
  let p = pointsPromises.get(dim)
  if (!p) {
    p = fetchJson<VizPoint[]>(`${import.meta.env.BASE_URL}data/umap_${dim}d.json`)
    p.catch(() => pointsPromises.delete(dim))
    pointsPromises.set(dim, p)
  }
  return p
}

export function loadClusters(): Promise<ClusterInfo[]> {
  return fetchJson<ClusterInfo[]>(`${import.meta.env.BASE_URL}data/clusters.json`)
}

export function loadGaps(): Promise<GapRegion[]> {
  return fetchJson<GapRegion[]>(`${import.meta.env.BASE_URL}data/gaps.json`)
}

/** Ontology parent-child edges as flat [child, parent, child, parent, ...] row indices. */
export async function loadEdges(): Promise<Uint32Array> {
  const buf = await fetchBuffer(`${import.meta.env.BASE_URL}data/edges.bin`)
  return new Uint32Array(buf)
}

export function getEmbeddingIndex(): Promise<EmbeddingIndex> {
  if (!indexPromise) {
    const base = import.meta.env.BASE_URL
    indexPromise = Promise.all([
      fetchJson<{ count: number; dim: number }>(`${base}data/meta.json`),
      fetchBuffer(`${base}data/embeddings.bin`),
      fetchBuffer(`${base}data/scales.bin`),
      loadPoints(3),
    ]).then(([meta, embBuf, scaleBuf, points3d]) => {
      const rowById = new Map<string, number>()
      points3d.forEach((p, i) => rowById.set(p.id, i))
      return {
        quantized: new Int8Array(embBuf),
        scales: new Float32Array(scaleBuf),
        count: meta.count,
        dim: meta.dim,
        rowById,
        points3d,
      }
    })
    indexPromise.catch(() => {
      indexPromise = null // allow retry after a failed load
    })
  }
  return indexPromise
}

/** Cosine similarity of a float query vector against every row. */
function scoreAll(index: EmbeddingIndex, query: Float32Array): Float32Array {
  const { quantized, scales, count, dim } = index
  const scores = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    let dot = 0
    const offset = i * dim
    for (let j = 0; j < dim; j++) {
      dot += quantized[offset + j] * query[j]
    }
    scores[i] = dot * scales[i]
  }
  return scores
}

/** Dequantize row i into a float vector. */
function rowVector(index: EmbeddingIndex, i: number): Float32Array {
  const { quantized, scales, dim } = index
  const v = new Float32Array(dim)
  const offset = i * dim
  for (let j = 0; j < dim; j++) v[j] = quantized[offset + j] * scales[i]
  return v
}

function topK(scores: Float32Array, k: number, excludeRow = -1): number[] {
  const rows: number[] = []
  const taken = new Set<number>([excludeRow])
  for (let n = 0; n < k; n++) {
    let best = -1
    let bestScore = -Infinity
    for (let i = 0; i < scores.length; i++) {
      if (!taken.has(i) && scores[i] > bestScore) {
        best = i
        bestScore = scores[i]
      }
    }
    if (best === -1) break
    taken.add(best)
    rows.push(best)
  }
  return rows
}

export interface ScoredPoint {
  point: VizPoint
  similarity: number
}

/** True embedding-space nearest neighbors of an existing term. */
export async function neighborsOfTerm(termId: string, k = 10): Promise<ScoredPoint[]> {
  const index = await getEmbeddingIndex()
  const row = index.rowById.get(termId)
  if (row === undefined) return []
  const scores = scoreAll(index, rowVector(index, row))
  return topK(scores, k, row).map((i) => ({
    point: index.points3d[i],
    similarity: scores[i],
  }))
}

/** Nearest neighbors of an arbitrary (already-embedded) query vector. */
export async function neighborsOfVector(vector: Float32Array, k = 10): Promise<ScoredPoint[]> {
  const index = await getEmbeddingIndex()
  const scores = scoreAll(index, vector)
  return topK(scores, k).map((i) => ({
    point: index.points3d[i],
    similarity: scores[i],
  }))
}

/** The full (dequantized) embedding of an existing term, or null if unknown. */
export async function vectorOfTerm(termId: string): Promise<Float32Array | null> {
  const index = await getEmbeddingIndex()
  const row = index.rowById.get(termId)
  return row === undefined ? null : rowVector(index, row)
}

/** Cosine similarity between two existing terms (rows are unit-normalized). */
export async function similarityOfTerms(a: string, b: string): Promise<number | null> {
  const [va, vb] = await Promise.all([vectorOfTerm(a), vectorOfTerm(b)])
  if (!va || !vb) return null
  let dot = 0
  let na = 0
  let nb = 0
  for (let j = 0; j < va.length; j++) {
    dot += va[j] * vb[j]
    na += va[j] * va[j]
    nb += vb[j] * vb[j]
  }
  return dot / Math.sqrt(na * nb)
}
