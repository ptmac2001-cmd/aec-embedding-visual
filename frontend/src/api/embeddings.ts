import client from './client'
import type { VizPoint, ClusterInfo, GapRegion, VizSearchResponse } from '../types'

export async function fetchPoints(dim: 2 | 3): Promise<VizPoint[]> {
  const { data } = await client.get(`/viz/points?dim=${dim}`)
  return data
}

export async function fetchClusters(): Promise<ClusterInfo[]> {
  const { data } = await client.get('/viz/clusters')
  return data
}

export async function fetchGaps(): Promise<GapRegion[]> {
  const { data } = await client.get('/viz/gaps')
  return data
}

export async function fetchNeighbors(termId: string, k = 10) {
  const { data } = await client.get(`/viz/neighbors/${termId}?k=${k}`)
  return data
}

export async function searchViz(query: string, k = 10): Promise<VizSearchResponse> {
  const { data } = await client.post('/viz/search', { query, k })
  return data
}

export async function computeSimilarity(textA: string, textB: string): Promise<number> {
  const { data } = await client.post('/similarity', { text_a: textA, text_b: textB })
  return data.similarity
}
