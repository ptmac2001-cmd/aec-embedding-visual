/**
 * Data access layer — fully static, no backend.
 *
 * Viz data comes from pre-computed JSON in /public/data, nearest-neighbor
 * lookups run against an int8-quantized embedding matrix in the browser,
 * and free-text search embeds the query locally with transformers.js.
 */

import { embedText } from '../lib/embedder'
import {
  loadClusters,
  loadGaps,
  loadPoints,
  neighborsOfTerm,
  neighborsOfVector,
} from '../lib/staticData'
import type { VizPoint, ClusterInfo, GapRegion, VizSearchResponse } from '../types'

export function fetchPoints(dim: 2 | 3): Promise<VizPoint[]> {
  return loadPoints(dim)
}

export function fetchClusters(): Promise<ClusterInfo[]> {
  return loadClusters()
}

export function fetchGaps(): Promise<GapRegion[]> {
  return loadGaps()
}

export async function fetchNeighbors(termId: string, k = 10) {
  const scored = await neighborsOfTerm(termId, k)
  return scored.map(({ point, similarity }) => ({
    id: point.id,
    text: point.text,
    similarity,
    discipline: point.discipline,
  }))
}

export async function searchViz(query: string, k = 10): Promise<VizSearchResponse> {
  const vector = await embedText(query)
  const scored = await neighborsOfVector(vector, k)
  const neighbors = scored.map((s) => s.point)

  // Position the query point at the centroid of its neighbors (the app
  // re-centers it against the display coordinates anyway).
  const n = Math.max(neighbors.length, 1)
  const point: VizPoint = {
    id: '__query__',
    text: query,
    x: neighbors.reduce((s, p) => s + p.x, 0) / n,
    y: neighbors.reduce((s, p) => s + p.y, 0) / n,
    z: neighbors.reduce((s, p) => s + (p.z ?? 0), 0) / n,
    discipline: 'query',
    cluster: -1,
    source: 'user_query',
  }
  return { point, neighbors }
}

export async function computeSimilarity(textA: string, textB: string): Promise<number> {
  const [a, b] = await Promise.all([embedText(textA), embedText(textB)])
  let dot = 0
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i]
  return dot
}
