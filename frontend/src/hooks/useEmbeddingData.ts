import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { fetchPoints, fetchClusters, fetchGaps } from '../api/embeddings'
import { getDisciplineColor, hexToRgb } from '../utils/colors'
import type { VizPoint, ClusterInfo, GapRegion } from '../types'

export function useEmbeddingData(dim: 2 | 3) {
  const pointsQuery = useQuery({
    queryKey: ['points', dim],
    queryFn: () => fetchPoints(dim),
    staleTime: Infinity,
  })

  const clustersQuery = useQuery({
    queryKey: ['clusters'],
    queryFn: fetchClusters,
    staleTime: Infinity,
  })

  const gapsQuery = useQuery({
    queryKey: ['gaps'],
    queryFn: fetchGaps,
    staleTime: Infinity,
  })

  // Center all data at origin for easier camera setup
  const centered = useMemo(() => {
    if (!pointsQuery.data) return null
    return centerData(pointsQuery.data, clustersQuery.data ?? [], gapsQuery.data ?? [])
  }, [pointsQuery.data, clustersQuery.data, gapsQuery.data])

  const buffers = useMemo(() => {
    if (!centered) return null
    return buildBuffers(centered.points)
  }, [centered])

  return {
    points: centered?.points ?? [],
    clusters: centered?.clusters ?? [],
    gaps: centered?.gaps ?? [],
    buffers,
    isLoading: pointsQuery.isLoading,
    error: pointsQuery.error,
  }
}

function centerData(points: VizPoint[], clusters: ClusterInfo[], gaps: GapRegion[]) {
  if (points.length === 0) return { points, clusters, gaps }

  // Find center
  let cx = 0, cy = 0, cz = 0
  for (const p of points) {
    cx += p.x
    cy += p.y
    cz += (p.z ?? 0)
  }
  cx /= points.length
  cy /= points.length
  cz /= points.length

  // Center points
  const centeredPoints = points.map(p => ({
    ...p,
    x: p.x - cx,
    y: p.y - cy,
    z: (p.z ?? 0) - cz,
  }))

  // Center clusters
  const centeredClusters = clusters.map(c => ({
    ...c,
    centroid_x: c.centroid_x - cx,
    centroid_y: c.centroid_y - cy,
    centroid_z: (c.centroid_z ?? 0) - cz,
  }))

  // Center gaps
  const centeredGaps = gaps.map(g => ({
    ...g,
    x: g.x - cx,
    y: g.y - cy,
    z: (g.z ?? 0) - cz,
  }))

  return { points: centeredPoints, clusters: centeredClusters, gaps: centeredGaps }
}

function buildBuffers(points: VizPoint[]) {
  const positions = new Float32Array(points.length * 3)
  const colors = new Float32Array(points.length * 3)

  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    positions[i * 3] = p.x
    positions[i * 3 + 1] = p.y
    positions[i * 3 + 2] = p.z ?? 0

    const hex = getDisciplineColor(p.discipline)
    const [r, g, b] = hexToRgb(hex)
    colors[i * 3] = r
    colors[i * 3 + 1] = g
    colors[i * 3 + 2] = b
  }

  return { positions, colors }
}
