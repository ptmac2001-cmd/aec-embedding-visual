import { useMemo, useState, useCallback, useRef, useEffect } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Html, Billboard, Stars } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import type { OrbitControls as OrbitControlsType } from 'three-stdlib'
import * as THREE from 'three'
import type { VizPoint, ClusterInfo } from '../../types'
import { getDisciplineColor, getDisciplineLabel, hexToRgb } from '../../utils/colors'
import { glowTexture } from '../../lib/glowTexture'
import { GUIDE_STAR_IDS } from '../../lib/guideStars'

const BG_COLOR = '#05060e'
// Close enough that the whole cloud fills the view
const START_CAMERA: [number, number, number] = [11, 8, 5.5]

/**
 * Of the points under the cursor, the one nearest the cursor ray — not the
 * first one along it, which in a dense cloud is usually a neighbor in front.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function closestToRay(e: any): number | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hits = (e.intersections as any[]).filter((h) => h.object === e.object && h.index !== undefined)
  if (hits.length === 0) return e.index
  return hits.reduce((a, b) => (b.distanceToRay < a.distanceToRay ? b : a)).index
}

interface PointCloudProps {
  positions: Float32Array
  colors: Float32Array
  points: VizPoint[]
  visibleDisciplines: Set<string>
  onHover: (point: VizPoint | null) => void
  onClick: (point: VizPoint | null) => void
  onDoubleClick?: (point: VizPoint) => void
  highlightedIds: Set<string>
}

function PointCloud({
  positions,
  colors,
  points,
  visibleDisciplines,
  onHover,
  onClick,
  onDoubleClick,
  highlightedIds,
}: PointCloudProps) {
  const matRef = useRef<THREE.PointsMaterial>(null)
  const hasFocus = highlightedIds.size > 0

  const filteredColors = useMemo(() => {
    const c = new Float32Array(colors.length)
    for (let i = 0; i < points.length; i++) {
      const visible = visibleDisciplines.has(points[i].discipline)
      const highlighted = highlightedIds.has(points[i].id)
      // Additive blending: color intensity IS visibility
      let k = visible ? 0.75 : 0.02
      if (hasFocus) k = highlighted ? 1.5 : k * 0.22
      c[i * 3] = colors[i * 3] * k
      c[i * 3 + 1] = colors[i * 3 + 1] * k
      c[i * 3 + 2] = colors[i * 3 + 2] * k
    }
    return c
  }, [colors, points, visibleDisciplines, highlightedIds, hasFocus])

  // Fade + swell in on first load
  useFrame(({ clock }) => {
    if (!matRef.current) return
    const t = Math.min(clock.elapsedTime / 1.8, 1)
    const ease = 1 - Math.pow(1 - t, 3)
    matRef.current.opacity = 0.95 * ease
    matRef.current.size = 0.095 * (0.25 + 0.75 * ease)
  })

  return (
    <points
      onPointerMove={(e: any) => {
        const i = closestToRay(e)
        if (i !== undefined) onHover(points[i])
      }}
      onPointerOut={() => onHover(null)}
      onClick={(e: any) => {
        const i = closestToRay(e)
        if (i !== undefined) onClick(points[i])
      }}
      onDoubleClick={(e: any) => {
        if (e.index !== undefined && onDoubleClick) {
          e.stopPropagation()
          onDoubleClick(points[e.index])
        }
      }}
    >
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[filteredColors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={matRef}
        size={0.11}
        vertexColors
        sizeAttenuation
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        map={glowTexture}
      />
    </points>
  )
}

/**
 * The constellation lines: real ontology parent-child edges (Uniclass / IFC)
 * drawn as faint luminous filaments between terms.
 */
function ConstellationEdges({
  edges,
  positions,
  points,
  visibleDisciplines,
  hasFocus,
}: {
  edges: Uint32Array
  positions: Float32Array
  points: VizPoint[]
  visibleDisciplines: Set<string>
  hasFocus: boolean
}) {
  const geometry = useMemo(() => {
    const n = edges.length / 2
    const pos = new Float32Array(n * 6)
    const col = new Float32Array(n * 6)
    for (let e = 0; e < n; e++) {
      const child = edges[e * 2]
      const parent = edges[e * 2 + 1]
      pos[e * 6] = positions[child * 3]
      pos[e * 6 + 1] = positions[child * 3 + 1]
      pos[e * 6 + 2] = positions[child * 3 + 2]
      pos[e * 6 + 3] = positions[parent * 3]
      pos[e * 6 + 4] = positions[parent * 3 + 1]
      pos[e * 6 + 5] = positions[parent * 3 + 2]

      const visible =
        visibleDisciplines.has(points[child].discipline) &&
        visibleDisciplines.has(points[parent].discipline)
      let k = visible ? 0.065 : 0.005
      if (hasFocus) k *= 0.3
      const [r, g, b] = hexToRgb(getDisciplineColor(points[child].discipline))
      // Slightly brighter at the child end for a sense of flow toward parents
      col[e * 6] = r * k
      col[e * 6 + 1] = g * k
      col[e * 6 + 2] = b * k
      col[e * 6 + 3] = r * k * 0.5
      col[e * 6 + 4] = g * k * 0.5
      col[e * 6 + 5] = b * k * 0.5
    }
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return geom
  }, [edges, positions, points, visibleDisciplines, hasFocus])

  return (
    <lineSegments geometry={geometry} raycast={() => null}>
      <lineBasicMaterial
        vertexColors
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </lineSegments>
  )
}

/** Walks the selected point's ancestor chain and lights it up. */
function LineageTrace({
  selectedPoint,
  points,
  positions,
  edges,
}: {
  selectedPoint: VizPoint | null
  points: VizPoint[]
  positions: Float32Array
  edges: Uint32Array
}) {
  const geometry = useMemo(() => {
    if (!selectedPoint) return null
    const rowById = new Map<string, number>()
    points.forEach((p, i) => rowById.set(p.id, i))
    const parentOf = new Map<number, number>()
    for (let e = 0; e < edges.length / 2; e++) {
      parentOf.set(edges[e * 2], edges[e * 2 + 1])
    }

    let row = rowById.get(selectedPoint.id)
    if (row === undefined) return null
    const chain: number[] = [row]
    while (parentOf.has(row) && chain.length < 12) {
      row = parentOf.get(row)!
      chain.push(row)
    }
    if (chain.length < 2) return null

    const pos = new Float32Array((chain.length - 1) * 6)
    for (let i = 0; i < chain.length - 1; i++) {
      const a = chain[i]
      const b = chain[i + 1]
      pos[i * 6] = positions[a * 3]
      pos[i * 6 + 1] = positions[a * 3 + 1]
      pos[i * 6 + 2] = positions[a * 3 + 2]
      pos[i * 6 + 3] = positions[b * 3]
      pos[i * 6 + 4] = positions[b * 3 + 1]
      pos[i * 6 + 5] = positions[b * 3 + 2]
    }
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return geom
  }, [selectedPoint, points, positions, edges])

  if (!geometry) return null
  return (
    <lineSegments geometry={geometry} raycast={() => null}>
      <lineBasicMaterial
        color="#7ee8ff"
        transparent
        opacity={0.85}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </lineSegments>
  )
}

/**
 * Screen-space cluster labels with zoom-progressive disclosure: constant
 * pixel size like a map app, fading by camera distance, with collision
 * decluttering (larger clusters win overlapping screen space). Each label's
 * visible range scales with cluster size, so zoomed out you see the major
 * neighborhoods and flying closer surfaces the small local clusters.
 */
function ClusterLabels({ clusters, visibleDisciplines }: { clusters: ClusterInfo[]; visibleDisciplines: Set<string> }) {
  // Only clusters whose main discipline is switched on, sorted by size so
  // iteration order = declutter priority
  const sorted = useMemo(
    () => clusters.filter((c) => visibleDisciplines.has(c.discipline)).sort((a, b) => b.size - a.size),
    [clusters, visibleDisciplines],
  )

  const refs = useRef<(HTMLDivElement | null)[]>([])
  const worldPositions = useMemo(
    () => sorted.map((c) => new THREE.Vector3(c.centroid_x, c.centroid_y, c.centroid_z ?? 0)),
    [sorted],
  )
  // Big clusters stay labeled from afar; small ones appear as you approach
  const visibleRanges = useMemo(() => sorted.map((c) => 8 + Math.sqrt(c.size) * 1.1), [sorted])
  // Approximate screen half-width of each label (10-11px mono + tracking)
  const halfWidths = useMemo(() => sorted.map((c) => c.label.length * 3.6 + 14), [sorted])

  const projected = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ camera, size }) => {
    // Hard cap on simultaneous labels, loosening as you zoom in. Iteration
    // is priority order, so the cap always keeps the largest clusters.
    const zoom = camera.position.length()
    const maxLabels = zoom > 22 ? 7 : zoom > 12 ? 10 : zoom > 6 ? 14 : 18

    const placed: { x: number; y: number; hw: number }[] = []
    for (let i = 0; i < sorted.length; i++) {
      const el = refs.current[i]
      if (!el) continue

      const d = camera.position.distanceTo(worldPositions[i])
      const range = visibleRanges[i]
      let opacity = 1
      if (d < 4) opacity = Math.max(0, (d - 1.8) / 2.2)
      else if (d > range) opacity = Math.max(0, 1 - (d - range) / 8)

      if (opacity > 0 && placed.length >= maxLabels) opacity = 0

      if (opacity > 0) {
        projected.copy(worldPositions[i]).project(camera)
        if (projected.z > 1) {
          opacity = 0 // behind the camera
        } else {
          const x = (projected.x * 0.5 + 0.5) * size.width
          const y = (-projected.y * 0.5 + 0.5) * size.height
          const hw = halfWidths[i]
          for (const p of placed) {
            if (Math.abs(p.x - x) < p.hw + hw && Math.abs(p.y - y) < 32) {
              opacity = 0
              break
            }
          }
          if (opacity > 0.05) placed.push({ x, y, hw })
        }
      }
      el.style.opacity = String(0.9 * opacity)
    }
  })

  return (
    <>
      {sorted.map((c, i) => (
        <Html
          key={c.cluster_id}
          position={worldPositions[i]}
          center
          zIndexRange={[5, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div
            ref={(el) => {
              refs.current[i] = el
            }}
            className="cluster-label"
            style={{ fontSize: c.size > 150 ? 11 : c.size > 80 ? 10 : 9, opacity: 0 }}
          >
            {c.label}
          </div>
        </Html>
      ))}
    </>
  )
}

/**
 * A handful of familiar terms labeled at their own position, so the overview
 * has a few readable anchors instead of 141 cluster names. Only guide stars in
 * a discipline that is switched on are shown. Labels keep a
 * constant pixel size, hide behind the camera, and give way to the
 * higher-priority guide star when two would overlap on screen.
 */
function GuideStarLabels({ points, visibleDisciplines }: { points: VizPoint[]; visibleDisciplines: Set<string> }) {
  const guideStars = useMemo(() => {
    const byId = new Map(points.map((p) => [p.id, p]))
    return GUIDE_STAR_IDS.map((id) => byId.get(id)).filter(
      (p): p is VizPoint => p !== undefined && visibleDisciplines.has(p.discipline),
    )
  }, [points, visibleDisciplines])
  const worldPositions = useMemo(
    () => guideStars.map((p) => new THREE.Vector3(p.x, p.y, p.z ?? 0)),
    [guideStars],
  )
  const halfWidths = useMemo(() => guideStars.map((p) => p.text.length * 3.4 + 16), [guideStars])
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const projected = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ camera, size }) => {
    const placed: { x: number; y: number; hw: number }[] = []
    for (let i = 0; i < guideStars.length; i++) {
      const el = refs.current[i]
      if (!el) continue
      const d = camera.position.distanceTo(worldPositions[i])
      let opacity = d < 3 ? Math.max(0, (d - 1.2) / 1.8) : 1
      if (opacity > 0) {
        projected.copy(worldPositions[i]).project(camera)
        if (projected.z > 1) {
          opacity = 0
        } else {
          const x = (projected.x * 0.5 + 0.5) * size.width
          const y = (-projected.y * 0.5 + 0.5) * size.height
          const hw = halfWidths[i]
          if (placed.some((p) => Math.abs(p.x - x) < p.hw + hw && Math.abs(p.y - y) < 26)) opacity = 0
          else placed.push({ x, y, hw })
        }
      }
      el.style.opacity = String(opacity)
    }
  })

  return (
    <>
      {guideStars.map((p, i) => {
        const color = getDisciplineColor(p.discipline)
        return (
          <Html key={p.id} position={worldPositions[i]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div
              ref={(el) => {
                refs.current[i] = el
              }}
              className="guide-star-label"
              style={{ opacity: 0 }}
            >
              <span className="guide-star-dot" style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }} />
              {p.text}
            </div>
          </Html>
        )
      })}
    </>
  )
}

/**
 * Neighbor lines longer than this (world units) are not drawn. Squashing 384
 * dimensions into 3 keeps most nearest neighbors close (half within 0.1) but
 * flings about 1 in 8 across the map; those stay in the neighbor list only.
 */
const MAX_NEIGHBOR_LINE = 1.0

function NeighborLines({ from, neighbors: allNeighbors }: { from: VizPoint | null; neighbors: VizPoint[] }) {
  const geometry = useMemo(() => {
    if (!from) return null
    const neighbors = allNeighbors.filter(
      (n) => Math.hypot(n.x - from.x, n.y - from.y, (n.z ?? 0) - (from.z ?? 0)) <= MAX_NEIGHBOR_LINE,
    )
    if (neighbors.length === 0) return null
    const pos = new Float32Array(neighbors.length * 6)
    const col = new Float32Array(neighbors.length * 6)
    for (let i = 0; i < neighbors.length; i++) {
      const n = neighbors[i]
      pos[i * 6] = from.x
      pos[i * 6 + 1] = from.y
      pos[i * 6 + 2] = from.z ?? 0
      pos[i * 6 + 3] = n.x
      pos[i * 6 + 4] = n.y
      pos[i * 6 + 5] = n.z ?? 0
      // White-hot at the selection, neighbor's color at the far end
      col[i * 6] = 1
      col[i * 6 + 1] = 1
      col[i * 6 + 2] = 1
      const [r, g, b] = hexToRgb(getDisciplineColor(n.discipline))
      col[i * 6 + 3] = r
      col[i * 6 + 4] = g
      col[i * 6 + 5] = b
    }
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return geom
  }, [from, allNeighbors])

  if (!geometry) return null

  return (
    <lineSegments geometry={geometry} raycast={() => null}>
      <lineBasicMaterial
        vertexColors
        transparent
        opacity={0.55}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </lineSegments>
  )
}

/** Pulsing halo around the selected point. */
function SelectionPulse({ point }: { point: VizPoint | null }) {
  const ringRef = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!ringRef.current) return
    const t = clock.elapsedTime
    const s = 1 + 0.3 * Math.sin(t * 2.4)
    ringRef.current.scale.setScalar(s)
    const mat = ringRef.current.material as THREE.MeshBasicMaterial
    mat.opacity = 0.55 + 0.3 * Math.sin(t * 2.4 + 1.2)
  })

  if (!point) return null
  return (
    <Billboard position={[point.x, point.y, point.z ?? 0]}>
      <mesh ref={ringRef} raycast={() => null}>
        <ringGeometry args={[0.13, 0.16, 48]} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.7}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>
    </Billboard>
  )
}

/** Eased camera flight: smoothly moves the orbit target (and camera) to a destination. */
function CameraRig({
  controlsRef,
  target,
}: {
  controlsRef: React.RefObject<OrbitControlsType | null>
  target: [number, number, number] | null
}) {
  const desired = useRef<THREE.Vector3 | null>(null)
  const lastKey = useRef<string | null>(null)

  useEffect(() => {
    if (!target) {
      desired.current = null
      lastKey.current = null
      return
    }
    const key = target.join(',')
    if (key !== lastKey.current) {
      lastKey.current = key
      desired.current = new THREE.Vector3(target[0], target[1], target[2])
    }
  }, [target])

  useFrame((_, delta) => {
    const controls = controlsRef.current
    const dest = desired.current
    if (!controls || !dest) return

    const cam = controls.object
    // Exponential ease toward the destination
    const alpha = 1 - Math.pow(0.002, delta)
    controls.target.lerp(dest, alpha)

    // Glide the camera to a comfortable viewing distance along its current direction
    const dir = new THREE.Vector3().subVectors(cam.position, controls.target)
    const dist = dir.length()
    dir.normalize()
    const targetPos = new THREE.Vector3()
      .copy(dest)
      .addScaledVector(dir, THREE.MathUtils.clamp(dist, 4, 8))
    cam.position.lerp(targetPos, alpha * 0.9)

    if (controls.target.distanceTo(dest) < 0.02) desired.current = null
    controls.update()
  })
  return null
}

interface ScatterPlot3DProps {
  positions: Float32Array
  colors: Float32Array
  points: VizPoint[]
  clusters: ClusterInfo[]
  edges: Uint32Array | null
  showEdges: boolean
  driftEnabled: boolean
  visibleDisciplines: Set<string>
  selectedPoint: VizPoint | null
  neighborPoints: VizPoint[]
  highlightedIds: Set<string>
  cameraTarget: [number, number, number] | null
  onHover: (point: VizPoint | null) => void
  onClick: (point: VizPoint | null) => void
}

export default function ScatterPlot3D({
  positions,
  colors,
  points,
  clusters,
  edges,
  showEdges,
  driftEnabled,
  visibleDisciplines,
  selectedPoint,
  neighborPoints,
  highlightedIds,
  cameraTarget,
  onHover,
  onClick,
}: ScatterPlot3DProps) {
  const [hoveredPoint, setHoveredPoint] = useState<VizPoint | null>(null)
  const [idle, setIdle] = useState(true)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const controlsRef = useRef<OrbitControlsType>(null)

  const clusterNames = useMemo(
    () => new Map(clusters.map((c) => [c.cluster_id, c.label])),
    [clusters],
  )

  const handleHover = useCallback(
    (p: VizPoint | null) => {
      setHoveredPoint(p)
      onHover(p)
    },
    [onHover],
  )

  // Pause the galaxy drift while the user interacts; resume after 10s of quiet
  const handleInteractionStart = useCallback(() => {
    setIdle(false)
    if (idleTimer.current) clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(() => setIdle(true), 10000)
  }, [])

  useEffect(() => () => {
    if (idleTimer.current) clearTimeout(idleTimer.current)
  }, [])

  const handleResetView = useCallback(() => {
    if (!controlsRef.current) return
    const controls = controlsRef.current
    controls.target.set(0, 0, 0)
    controls.object.position.set(...START_CAMERA)
    controls.update()
  }, [])

  const drifting = driftEnabled && idle && !selectedPoint

  return (
    <div className="w-full h-full relative">
      <button
        onClick={handleResetView}
        className="absolute top-14 right-4 z-10 glass-chip"
      >
        Reset View
      </button>
      <Canvas
        camera={{ position: START_CAMERA, fov: 50, near: 0.01, far: 500 }}
        style={{ background: BG_COLOR, width: '100%', height: '100%' }}
        raycaster={{ params: { Points: { threshold: 0.05 } } } as any}
        gl={{ antialias: false }}
        dpr={[1, 2]}
      >
        <fog attach="fog" args={[BG_COLOR, 20, 75]} />
        <Stars radius={90} depth={40} count={1200} factor={2.2} saturation={0} fade speed={0} />

        <OrbitControls
          ref={controlsRef}
          enableDamping
          dampingFactor={0.08}
          zoomSpeed={2.5}
          panSpeed={1.2}
          rotateSpeed={0.8}
          minDistance={0.5}
          maxDistance={150}
          screenSpacePanning
          autoRotate={drifting}
          autoRotateSpeed={0.35}
          onStart={handleInteractionStart}
        />

        <CameraRig controlsRef={controlsRef} target={cameraTarget} />

        {edges && showEdges && (
          <ConstellationEdges
            edges={edges}
            positions={positions}
            points={points}
            visibleDisciplines={visibleDisciplines}
            hasFocus={highlightedIds.size > 0}
          />
        )}

        <PointCloud
          positions={positions}
          colors={colors}
          points={points}
          visibleDisciplines={visibleDisciplines}
          onHover={handleHover}
          onClick={onClick}
          onDoubleClick={(point: VizPoint) => {
            if (!controlsRef.current) return
            const controls = controlsRef.current
            controls.target.set(point.x, point.y, point.z ?? 0)
            const cam = controls.object
            const dir = new THREE.Vector3()
              .subVectors(cam.position, controls.target)
              .normalize()
              .multiplyScalar(5)
            cam.position.copy(controls.target).add(dir)
            controls.update()
          }}
          highlightedIds={highlightedIds}
        />

        {edges && showEdges && (
          <LineageTrace
            selectedPoint={selectedPoint}
            points={points}
            positions={positions}
            edges={edges}
          />
        )}
        {showEdges ? <ClusterLabels clusters={clusters} visibleDisciplines={visibleDisciplines} /> : <GuideStarLabels points={points} visibleDisciplines={visibleDisciplines} />}
        <NeighborLines from={selectedPoint} neighbors={neighborPoints} />
        <SelectionPulse point={selectedPoint} />

        <EffectComposer>
          <Bloom
            intensity={0.3}
            luminanceThreshold={0.55}
            luminanceSmoothing={0.25}
            mipmapBlur
            radius={0.45}
          />
        </EffectComposer>

        {hoveredPoint && (
          <Html position={[hoveredPoint.x, hoveredPoint.y, (hoveredPoint.z ?? 0) + 0.3]}>
            <div className="glass-tooltip">
              <div className="font-semibold">{hoveredPoint.text}</div>
              <div className="text-gray-400 text-xs mt-0.5">
                <span
                  className="inline-block w-2 h-2 rounded-full mr-1"
                  style={{ backgroundColor: getDisciplineColor(hoveredPoint.discipline) }}
                />
                {getDisciplineLabel(hoveredPoint.discipline)} | {hoveredPoint.source}
              </div>
              {showEdges && hoveredPoint.cluster >= 0 && clusterNames.has(hoveredPoint.cluster) && (
                <div className="text-slate-500 text-[11px] mt-0.5">
                  in {clusterNames.get(hoveredPoint.cluster)}
                </div>
              )}
            </div>
          </Html>
        )}
      </Canvas>
    </div>
  )
}
