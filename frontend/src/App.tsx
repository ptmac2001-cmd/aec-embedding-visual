import { useState, useCallback, useMemo, useEffect } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import ScatterPlot3D from './components/viz/ScatterPlot3D'
import { OVERVIEW_DISTANCE } from './components/viz/scene'
import type { CameraGoal, ColorMode, LabelMode } from './components/viz/scene'
import ScatterPlot2D from './components/viz/ScatterPlot2D'
import ViewToggle from './components/viz/ViewToggle'
import SearchBar from './components/search/SearchBar'
import NeighborPanel from './components/search/NeighborPanel'
import DisciplineFilter from './components/filters/DisciplineFilter'
import Sidebar from './components/layout/Sidebar'
import { useEmbeddingData } from './hooks/useEmbeddingData'
import { useSearch } from './hooks/useSearch'
import { getEmbeddingIndex, loadEdges, neighborsOfTerm } from './lib/staticData'
import type { ScoredPoint } from './lib/staticData'
import StoryOverlay from './story/StoryOverlay'
import { AHU_ID, STEP, TOUR, TOUR_MAX_NEIGHBORS, TOUR_MIN_SIMILARITY } from './story/steps'
import type { VizPoint } from './types'
import { DISCIPLINES } from './utils/colors'

const queryClient = new QueryClient()

const ALL_DISCIPLINES = new Set<string>(DISCIPLINES)
const storyNeighborCache = new Map<string, Promise<ScoredPoint[]>>()
const OVERVIEW: CameraGoal = { target: [0, 0, 0], distance: OVERVIEW_DISTANCE }
/** Story steps where the cloud sits behind a 2D explainer and is hidden. */
const CLOUD_HIDDEN_STEPS: number[] = [STEP.numbers, STEP.similar]
/** Width below which the story text becomes a bottom sheet (matches index.css). */
const NARROW = 860

function useWindowWidth() {
  const [w, setW] = useState(() => window.innerWidth)
  useEffect(() => {
    const onResize = () => setW(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return w
}

function EmbeddingExplorer() {
  const [is3D, setIs3D] = useState(true)
  const [showEdges, setShowEdges] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [visibleDisciplines, setVisibleDisciplines] = useState<Set<string>>(new Set(ALL_DISCIPLINES))
  const [selectedPoint, setSelectedPoint] = useState<VizPoint | null>(null)
  const [neighborPoints, setNeighborPoints] = useState<VizPoint[]>([])
  const [cameraGoal, setCameraGoal] = useState<CameraGoal | null>(null)
  // The story runs first; #explore in the URL starts straight in the explorer
  const [storyStep, setStoryStep] = useState<number>(() =>
    window.location.hash === '#explore' ? STEP.explore : STEP.numbers,
  )
  const [tourStop, setTourStop] = useState(0)
  // The landing screen shows before step 1
  const [storyIntro, setStoryIntro] = useState(true)
  const [storyNeighbors, setStoryNeighbors] = useState<ScoredPoint[]>([])
  const storyActive = storyStep !== STEP.explore
  const windowWidth = useWindowWidth()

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
      setCameraGoal({ target: [point.x, point.y, point.z ?? 0] })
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
              setCameraGoal({ target: [cx, cy, cz] })
            } else {
              setSelectedPoint(data.point)
              setNeighborPoints([])
              setCameraGoal(null)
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
    setCameraGoal(null)
  }, [])

  // ---------- Story ----------
  // Start loading the embedding matrix right away, so the story's numbers and
  // neighbors are ready before the reader scrolls to them
  useEffect(() => {
    if (storyActive) getEmbeddingIndex()
  }, [storyActive])

  const storyFocusId =
    storyStep === STEP.place ? AHU_ID : storyStep === STEP.tour ? TOUR[tourStop].id : null

  useEffect(() => {
    if (!storyFocusId) return
    let cancelled = false
    // Each focus is scored once (a full pass over the embedding matrix), then cached
    let pending = storyNeighborCache.get(storyFocusId)
    if (!pending) {
      pending = neighborsOfTerm(storyFocusId, 12)
      storyNeighborCache.set(storyFocusId, pending)
    }
    pending.then((scored) => {
      if (cancelled) return
      const kept =
        storyFocusId === AHU_ID
          ? scored.slice(0, 6)
          : scored.filter((n) => n.similarity >= TOUR_MIN_SIMILARITY).slice(0, TOUR_MAX_NEIGHBORS)
      setStoryNeighbors(kept)
    })
    return () => {
      cancelled = true
    }
  }, [storyFocusId])

  const storyFocus = storyFocusId ? (pointsById.get(storyFocusId) ?? null) : null
  const storyNeighborPoints = useMemo(
    () =>
      storyFocusId
        ? storyNeighbors
            .map((n) => pointsById.get(n.point.id))
            .filter((p): p is VizPoint => p !== undefined)
        : [],
    [storyFocusId, storyNeighbors, pointsById],
  )
  const storyHighlighted = useMemo(() => {
    const ids = new Set<string>()
    if (storyFocus) ids.add(storyFocus.id)
    storyNeighborPoints.forEach((n) => ids.add(n.id))
    return ids
  }, [storyFocus, storyNeighborPoints])

  const storyGoal: CameraGoal = storyFocus
    ? {
        target: [storyFocus.x, storyFocus.y, storyFocus.z ?? 0],
        distance: storyStep === STEP.place ? 1.3 : 1.6,
      }
    : OVERVIEW
  const storyColorMode: ColorMode = storyIntro
    ? 'discipline'
    : storyStep === STEP.clusters ? 'cluster' : storyStep <= STEP.zoomOut ? 'white' : 'discipline'
  const storyLabelMode: LabelMode = storyIntro
    ? 'none'
    : storyStep === STEP.color
      ? 'guideStars'
      : storyStep === STEP.clusters
        ? 'clusters'
        : storyFocus
          ? 'points'
          : 'none'

  // Push the cloud clear of the story text: right of the column on wide
  // screens, above the bottom sheet on narrow ones. When zoomed in on a term
  // (its labels spread around it), also drop it below the card in the top
  // right, and pull it a little left on mid-size windows so labels fit.
  const storyZoomedIn = storyStep === STEP.place || storyStep === STEP.tour
  const storyShift = useMemo<[number, number]>(() => {
    if (!storyActive) return [0, 0]
    if (windowWidth <= NARROW) return [0, Math.round(window.innerHeight * 0.18)]
    if (!storyZoomedIn) return [260, 0]
    const x = Math.round(260 - Math.max(0, 1300 - windowWidth) * 0.4)
    return [x, -180]
  }, [storyActive, windowWidth, storyZoomedIn])

  const enterExplorer = useCallback(() => {
    setStoryStep(STEP.explore)
    setTourStop(0)
    setCameraGoal(OVERVIEW)
  }, [])

  const handleStorySlot = useCallback((step: number, stop: number) => {
    setStoryIntro(false)
    setStoryStep(step)
    setTourStop(stop)
  }, [])

  const replayStory = useCallback(() => {
    setSelectedPoint(null)
    setNeighborPoints([])
    setShowEdges(false)
    setVisibleDisciplines(new Set(ALL_DISCIPLINES))
    setIs3D(true)
    setStoryStep(STEP.numbers)
    setStoryIntro(true)
    setTourStop(0)
  }, [])

  const showStoryIntro = useCallback(() => {
    setStoryIntro(true)
    setStoryStep(STEP.numbers)
    setTourStop(0)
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
      <main
        className="absolute inset-0 transition-opacity duration-1000"
        style={{ opacity: storyActive && !storyIntro && CLOUD_HIDDEN_STEPS.includes(storyStep) ? 0 : 1 }}
      >
        {buffers && is3D && (
          <ScatterPlot3D
            positions={buffers.positions}
            colors={buffers.colors}
            points={points}
            clusters={clusters}
            edges={edges}
            showEdges={showEdges && !storyActive}
            driftEnabled={false}
            visibleDisciplines={storyActive ? ALL_DISCIPLINES : visibleDisciplines}
            selectedPoint={storyActive ? storyFocus : selectedPoint}
            neighborPoints={storyActive ? storyNeighborPoints : neighborPoints}
            highlightedIds={storyActive ? storyHighlighted : highlightedIds}
            cameraGoal={storyActive ? storyGoal : cameraGoal}
            onHover={() => {}}
            onClick={storyActive ? () => {} : handlePointClick}
            colorMode={storyActive ? storyColorMode : 'discipline'}
            labelMode={storyActive ? storyLabelMode : undefined}
            storyMode={storyActive}
            viewShift={storyShift}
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

      {/* The story text needs no 3D data, so it shows while the cloud is still loading */}
      {storyActive && (
        <StoryOverlay
          step={storyStep}
          stop={tourStop}
          intro={storyIntro}
          onIntro={showStoryIntro}
          onSlot={handleStorySlot}
          onSkipToExplorer={enterExplorer}
          pointsById={pointsById}
          neighbors={storyNeighbors}
          termCount={points.length}
          clusterCount={clusters.length}
        />
      )}

      {!storyActive && (
      <>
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
            {points.length.toLocaleString()} terms
          </p>
        )}
        <button
          onClick={replayStory}
          className="text-left text-[12px] text-slate-400 hover:text-white cursor-pointer transition-colors border-t border-white/10 pt-3"
        >
          ↺ Replay the story: how embeddings work
        </button>
      </Sidebar>

      {/* Top-right controls */}
      <div className="absolute top-4 right-4 z-10 flex gap-2">
        <button
          onClick={() => setShowEdges(!showEdges)}
          className={`glass-chip ${showEdges ? 'glass-chip--active' : ''}`}
          title="Show Uniclass / IFC parent-child lines and cluster names"
        >
          Hierarchy &amp; clusters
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
      </>
      )}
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
