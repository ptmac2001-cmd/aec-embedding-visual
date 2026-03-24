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
  | 'structural'
  | 'architectural'
  | 'mep_mechanical'
  | 'mep_electrical'
  | 'mep_plumbing'
  | 'civil'
  | 'construction_mgmt'
  | 'bim_digital'
  | 'general'
  | 'query'
