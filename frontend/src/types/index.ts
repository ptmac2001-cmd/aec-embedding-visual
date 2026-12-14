export interface VizPoint {
  id: string
  text: string
  x: number
  y: number
  z?: number
  discipline: string
  cluster: number
  source: string
}

export interface ClusterInfo {
  cluster_id: number
  label: string
  centroid_x: number
  centroid_y: number
  centroid_z?: number
  size: number
  top_terms: string[]
  /** Most common discipline among the cluster's terms */
  discipline: string
}

export interface GapRegion {
  x: number
  y: number
  z?: number
  radius: number
  density: number
}

export interface SearchResult {
  id: string
  text: string
  description: string
  discipline: string
  source: string
  similarity: number
}

export interface VizSearchResponse {
  point: VizPoint
  neighbors: VizPoint[]
}

export type Discipline =
  | 'architectural'
  | 'interiors'
  | 'structural'
  | 'mechanical'
  | 'electrical'
  | 'plumbing'
  | 'civil'
  | 'construction'
  | 'bim_digital'
  | 'general'
  | 'query'
