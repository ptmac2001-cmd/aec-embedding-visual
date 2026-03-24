import { useState, useCallback, useMemo } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import ScatterPlot3D from './components/viz/ScatterPlot3D'
import ScatterPlot2D from './components/viz/ScatterPlot2D'
import ViewToggle from './components/viz/ViewToggle'
import SearchBar from './components/search/SearchBar'
import NeighborPanel from './components/search/NeighborPanel'
import DisciplineFilter from './components/filters/DisciplineFilter'
import Sidebar from './components/layout/Sidebar'
import { useEmbeddingData } from './hooks/useEmbeddingData'
import { useSearch } from './hooks/useSearch'
import type { VizPoint } from './types'

const queryClient = new QueryClient()

const ALL_DISCIPLINES = new Set([
  'structural',
  'architectural',
  'mep_mechanical',
  'mep_electrical',
  'mep_plumbing',
  'civil',
  'construction_mgmt',
  'bim_digital',
  'general',
])

function EmbeddingExplorer() {
  const [is3D, setIs3D] = useState(true)
  const [visibleDisciplines, setVisibleDisciplines] = useState<Set<string>>(new Set(ALL_DISCIPLINES))
  const [selectedPoint, setSelectedPoint] = useState<VizPoint | null>(null)
  const [neighborPoints, setNeighborPoints] = useState<VizPoint[]>([])
  const [cameraTarget, setCameraTarget] = useState<[number, number, number] | null>(null)

  const dim = is3D ? 3 : 2
  const { points, clusters, gaps, buffers, isLoading, error } = useEmbeddingData(dim as 2 | 3)
  const search = useSearch()

  const highlightedIds = useMemo(() => {
    const ids = new Set<string>()
    if (selectedPoint) ids.add(selectedPoint.id)
    neighborPoints.forEach((n) => ids.add(n.id))
    return ids
  }, [selectedPoint, neighborPoints])

  // Build a lookup of centered points by ID for search
  const pointsById = useMemo(() => {
    const map = new Map<string, VizPoint>()
    points.forEach((p) => map.set(p.id, p))
    return map
  }, [points])

  const handleToggleDiscipline = useCallback((discipline: string) => {
    setVisibleDisciplines((prev) => {
      const next = new Set(prev)
      if (next.has(discipline)) next.delete(discipline)
      else next.add(discipline)
      return next
    })
  }, [])

  const handlePointClick = useCallback(
    (point: VizPoint | null) => {
      if (!point) return
      setSelectedPoint(point)
      setCameraTarget([point.x, point.y, point.z ?? 0])
      // Find neighbors from loaded points by proximity in viz space
      const distances = points
        .filter((p) => p.id !== point.id)
        .map((p) => ({
          point: p,
          dist: Math.sqrt(
            (p.x - point.x) ** 2 + (p.y - point.y) ** 2 + ((p.z ?? 0) - (point.z ?? 0)) ** 2,
          ),
        }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 10)
      setNeighborPoints(distances.map((d) => d.point))
    },
    [points],
  )

  const handleSearch = useCallback(
    (query: string) => {
      search.mutate(
        { query, k: 10 },
        {
          onSuccess: (data) => {
            // Look up neighbors from the already-centered points data
            const centeredNeighbors = data.neighbors
              .map((n: VizPoint) => pointsById.get(n.id))
              .filter((p): p is VizPoint => p !== undefined)

            if (centeredNeighbors.length > 0) {
              // Position query point at centroid of centered neighbors
              const cx = centeredNeighbors.reduce((s, n) => s + n.x, 0) / centeredNeighbors.length
              const cy = centeredNeighbors.reduce((s, n) => s + n.y, 0) / centeredNeighbors.length
              const cz = centeredNeighbors.reduce((s, n) => s + (n.z ?? 0), 0) / centeredNeighbors.length
              const queryPoint = { ...data.point, x: cx, y: cy, z: cz }
              setSelectedPoint(queryPoint)
              setNeighborPoints(centeredNeighbors)
              setCameraTarget([cx, cy, cz])
            } else {
              setSelectedPoint(data.point)
              setNeighborPoints([])
              setCameraTarget(null)
            }
          },
        },
      )
    },
    [search, pointsById],
  )

  const handleClickNeighbor = useCallback(
    (point: VizPoint) => {
      handlePointClick(point)
    },
    [handlePointClick],
  )

  const handleClosePanel = useCallback(() => {
    setSelectedPoint(null)
    setNeighborPoints([])
    setCameraTarget(null)
  }, [])

  if (error) {
    return (
      <div className="w-full h-full flex items-center justify-center text-gray-400">
        <div className="text-center">
          <p className="text-lg mb-2">Could not load embedding data</p>
          <p className="text-sm text-gray-500">
            Make sure the backend is running and the model has been trained.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-full h-full">
      <Sidebar>
        <SearchBar onSearch={handleSearch} isLoading={search.isPending} />
        <DisciplineFilter visible={visibleDisciplines} onToggle={handleToggleDiscipline} />
        <NeighborPanel
          selectedPoint={selectedPoint}
          neighbors={neighborPoints}
          onClickNeighbor={handleClickNeighbor}
          onClose={handleClosePanel}
        />
        {isLoading && <p className="text-gray-500 text-sm">Loading embeddings...</p>}
        {points.length > 0 && (
          <p className="text-gray-600 text-xs mt-auto">{points.length.toLocaleString()} terms</p>
        )}
      </Sidebar>

      <main className="flex-1 relative">
        {/* View toggle */}
        <div className="absolute top-4 right-4 z-10">
          <ViewToggle is3D={is3D} onToggle={() => setIs3D(!is3D)} />
        </div>

        {/* Controls help */}
        <div className="absolute bottom-4 right-4 z-10 text-gray-500 text-xs space-y-0.5 bg-gray-900/60 backdrop-blur rounded-lg px-3 py-2">
          <div>Scroll — zoom</div>
          <div>Left drag — rotate</div>
          <div>Right drag — pan</div>
          <div>Click — show neighbors</div>
          <div>Double-click — zoom to point</div>
        </div>

        {buffers && is3D && (
          <ScatterPlot3D
            positions={buffers.positions}
            colors={buffers.colors}
            points={points}
            clusters={clusters}
            gaps={gaps}
            visibleDisciplines={visibleDisciplines}
            selectedPoint={selectedPoint}
            neighborPoints={neighborPoints}
            highlightedIds={highlightedIds}
            cameraTarget={cameraTarget}
            onHover={() => {}}
            onClick={handlePointClick}
          />
        )}

        {buffers && !is3D && (
          <ScatterPlot2D
            positions={buffers.positions}
            colors={buffers.colors}
            points={points}
            clusters={clusters}
            gaps={gaps}
            visibleDisciplines={visibleDisciplines}
            highlightedIds={highlightedIds}
            onHover={() => {}}
            onClick={handlePointClick}
          />
        )}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <EmbeddingExplorer />
    </QueryClientProvider>
  )
}
