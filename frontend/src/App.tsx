import { useState, useCallback, useMemo } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import ScatterPlot3D from './components/viz/ScatterPlot3D'
import ScatterPlot2D from './components/viz/ScatterPlot2D'
import ViewToggle from './components/viz/ViewToggle'
import SearchBar from './components/search/SearchBar'
import NeighborPanel from './components/search/NeighborPanel'
import DisciplineFilter from './components/filters/DisciplineFilter'
import Sidebar from './components/layout/Sidebar'
import { useEmbeddingData } from './hooks/useEmbeddingData'
import { useSearch } from './hooks/useSearch'
import { loadEdges, neighborsOfTerm } from './lib/staticData'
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
  const [showEdges, setShowEdges] = useState(true)
  const [driftEnabled, setDriftEnabled] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [visibleDisciplines, setVisibleDisciplines] = useState<Set<string>>(new Set(ALL_DISCIPLINES))
  const [selectedPoint, setSelectedPoint] = useState<VizPoint | null>(null)
  const [neighborPoints, setNeighborPoints] = useState<VizPoint[]>([])
  const [cameraTarget, setCameraTarget] = useState<[number, number, number] | null>(null)

  const dim = is3D ? 3 : 2
  const { points, clusters, gaps, buffers, isLoading, error } = useEmbeddingData(dim as 2 | 3)
  const search = useSearch()

  const edgesQuery = useQuery({
    queryKey: ['edges'],
    queryFn: loadEdges,
    staleTime: Infinity,
  })
  const edges = edgesQuery.data ?? null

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

  const handleSelectAllDisciplines = useCallback(() => {
    setVisibleDisciplines(new Set(ALL_DISCIPLINES))
  }, [])

  const handleClearDisciplines = useCallback(() => {
    setVisibleDisciplines(new Set())
  }, [])

  const handlePointClick = useCallback(
    (point: VizPoint | null) => {
      if (!point) return
      setSelectedPoint(point)
      setCameraTarget([point.x, point.y, point.z ?? 0])
      // True embedding-space nearest neighbors (cosine similarity), mapped
      // back to the centered display coordinates
      neighborsOfTerm(point.id, 10).then((scored) => {
        const neighbors = scored
          .map((s) => pointsById.get(s.point.id))
          .filter((p): p is VizPoint => p !== undefined)
        setNeighborPoints(neighbors)
      })
    },
    [pointsById],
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
            The static data files are missing — run export_static.py to generate them.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full h-full">
      {/* Full-bleed canvas */}
      <main className="absolute inset-0">
        {buffers && is3D && (
          <ScatterPlot3D
            positions={buffers.positions}
            colors={buffers.colors}
            points={points}
            clusters={clusters}
            edges={edges}
            showEdges={showEdges}
            driftEnabled={driftEnabled}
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

        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <div className="font-display text-slate-300 text-sm tracking-[0.3em] uppercase animate-pulse">
                Charting the constellation…
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating sidebar */}
      <Sidebar open={sidebarOpen} onToggle={() => setSidebarOpen(!sidebarOpen)}>
        <SearchBar onSearch={handleSearch} isLoading={search.isPending} />
        <DisciplineFilter
          visible={visibleDisciplines}
          onToggle={handleToggleDiscipline}
          onSelectAll={handleSelectAllDisciplines}
          onClear={handleClearDisciplines}
        />
        <NeighborPanel
          selectedPoint={selectedPoint}
          neighbors={neighborPoints}
          onClickNeighbor={handleClickNeighbor}
          onClose={handleClosePanel}
        />
        {points.length > 0 && (
          <p className="text-slate-600 text-[10px] tracking-wide mt-auto">
            {points.length.toLocaleString()} terms · {clusters.length} clusters
            {edges ? ` · ${(edges.length / 2).toLocaleString()} ontology links` : ''}
          </p>
        )}
      </Sidebar>

      {/* Top-right controls */}
      <div className="absolute top-4 right-4 z-10 flex gap-2">
        {is3D && (
          <button
            onClick={() => setDriftEnabled(!driftEnabled)}
            className={`glass-chip ${driftEnabled ? 'glass-chip--active' : ''}`}
            title="Slow galaxy rotation while idle"
          >
            Drift
          </button>
        )}
        <button
          onClick={() => setShowEdges(!showEdges)}
          className={`glass-chip ${showEdges ? 'glass-chip--active' : ''}`}
        >
          Constellations
        </button>
        <ViewToggle is3D={is3D} onToggle={() => setIs3D(!is3D)} />
      </div>

      {/* Controls help */}
      <div className="absolute bottom-4 right-4 z-10 glass-panel px-3 py-2 text-slate-500 text-[11px] space-y-0.5">
        <div>Scroll — zoom</div>
        <div>Left drag — rotate</div>
        <div>Right drag — pan</div>
        <div>Click — show neighbors</div>
        <div>Double-click — zoom to point</div>
      </div>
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
