import { useMemo, useState, useCallback } from 'react'
import { Canvas } from '@react-three/fiber'
import { MapControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { VizPoint, ClusterInfo, GapRegion } from '../../types'
import { getDisciplineColor, getDisciplineLabel } from '../../utils/colors'
import { glowTexture } from '../../lib/glowTexture'

const BG_COLOR = '#05060e'

interface PointCloud2DProps {
  positions: Float32Array
  colors: Float32Array
  points: VizPoint[]
  visibleDisciplines: Set<string>
  onHover: (point: VizPoint | null) => void
  onClick: (point: VizPoint | null) => void
  highlightedIds: Set<string>
  clusterNames: Map<number, string>
}

function PointCloud2D({
  positions,
  colors,
  points,
  visibleDisciplines,
  onHover,
  onClick,
  highlightedIds,
  clusterNames,
}: PointCloud2DProps) {
  const [hoveredPoint, setHoveredPoint] = useState<VizPoint | null>(null)
  const hasFocus = highlightedIds.size > 0

  // Flatten Z to 0 for 2D view
  const positions2D = useMemo(() => {
    const p = new Float32Array(positions.length)
    for (let i = 0; i < positions.length; i += 3) {
      p[i] = positions[i]
      p[i + 1] = positions[i + 1]
      p[i + 2] = 0
    }
    return p
  }, [positions])

  const filteredColors = useMemo(() => {
    const c = new Float32Array(colors.length)
    for (let i = 0; i < points.length; i++) {
      const visible = visibleDisciplines.has(points[i].discipline)
      const highlighted = highlightedIds.has(points[i].id)
      let k = visible ? 0.75 : 0.03
      if (hasFocus) k = highlighted ? 1.5 : k * 0.25
      c[i * 3] = colors[i * 3] * k
      c[i * 3 + 1] = colors[i * 3 + 1] * k
      c[i * 3 + 2] = colors[i * 3 + 2] * k
    }
    return c
  }, [colors, points, visibleDisciplines, highlightedIds, hasFocus])

  const handlePointerMove = useCallback(
    (e: any) => {
      if (e.index !== undefined) {
        setHoveredPoint(points[e.index])
        onHover(points[e.index])
      }
    },
    [points, onHover],
  )

  return (
    <>
      <points
        onPointerMove={handlePointerMove}
        onPointerOut={() => { setHoveredPoint(null); onHover(null) }}
        onClick={(e: any) => e.index !== undefined && onClick(points[e.index])}
      >
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions2D, 3]} />
          <bufferAttribute attach="attributes-color" args={[filteredColors, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={5}
          vertexColors
          sizeAttenuation={false}
          transparent
          opacity={0.9}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          map={glowTexture}
        />
      </points>

      {hoveredPoint && (
        <Html position={[hoveredPoint.x, hoveredPoint.y, 0.5]}>
          <div className="glass-tooltip">
            <div className="font-semibold">{hoveredPoint.text}</div>
            <div className="text-gray-400 text-xs mt-0.5">
              <span
                className="inline-block w-2 h-2 rounded-full mr-1"
                style={{ backgroundColor: getDisciplineColor(hoveredPoint.discipline) }}
              />
              {getDisciplineLabel(hoveredPoint.discipline)}
            </div>
            {hoveredPoint.cluster >= 0 && clusterNames.has(hoveredPoint.cluster) && (
              <div className="text-slate-500 text-[11px] mt-0.5">
                in {clusterNames.get(hoveredPoint.cluster)}
              </div>
            )}
          </div>
        </Html>
      )}
    </>
  )
}

interface ScatterPlot2DProps {
  positions: Float32Array
  colors: Float32Array
  points: VizPoint[]
  clusters: ClusterInfo[]
  gaps: GapRegion[]
  visibleDisciplines: Set<string>
  highlightedIds: Set<string>
  onHover: (point: VizPoint | null) => void
  onClick: (point: VizPoint | null) => void
}

export default function ScatterPlot2D({
  positions,
  colors,
  points,
  clusters,
  gaps,
  visibleDisciplines,
  highlightedIds,
  onHover,
  onClick,
}: ScatterPlot2DProps) {
  const clusterNames = useMemo(
    () => new Map(clusters.map((c) => [c.cluster_id, c.label])),
    [clusters],
  )

  // Cluster centroids computed from the 2D projection itself (the stored
  // centroid_x/y refer to the 3D layout, which is a different projection)
  const labels2d = useMemo(() => {
    const bySize = [...clusters].sort((a, b) => b.size - a.size).slice(0, 14)
    const wanted = new Set(bySize.map((c) => c.cluster_id))
    const sums = new Map<number, { x: number; y: number; n: number }>()
    for (const p of points) {
      if (!wanted.has(p.cluster)) continue
      const s = sums.get(p.cluster) ?? { x: 0, y: 0, n: 0 }
      s.x += p.x
      s.y += p.y
      s.n += 1
      sums.set(p.cluster, s)
    }
    return bySize
      .filter((c) => sums.has(c.cluster_id))
      .map((c) => {
        const s = sums.get(c.cluster_id)!
        return { ...c, x: s.x / s.n, y: s.y / s.n }
      })
  }, [clusters, points])

  return (
    <Canvas
      orthographic
      camera={{ zoom: 15, position: [0, 0, 100], near: 0.1, far: 1000 }}
      style={{ background: BG_COLOR }}
    >
      <MapControls enableRotate={false} />

      <PointCloud2D
        positions={positions}
        colors={colors}
        points={points}
        visibleDisciplines={visibleDisciplines}
        onHover={onHover}
        onClick={onClick}
        highlightedIds={highlightedIds}
        clusterNames={clusterNames}
      />

      {/* Cluster labels at true 2D centroids — constant screen size */}
      {labels2d.map((c) => (
        <Html
          key={c.cluster_id}
          position={[c.x, c.y, 1]}
          center
          zIndexRange={[5, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="cluster-label">{c.label}</div>
        </Html>
      ))}

      {/* Sparse regions — gaps in the model's vocabulary coverage */}
      {gaps.map((g, i) => (
        <mesh key={i} position={[g.x, g.y, -0.5]}>
          <ringGeometry args={[g.radius * 0.85, g.radius, 48]} />
          <meshBasicMaterial color="#ff6b81" transparent opacity={0.18} />
        </mesh>
      ))}
    </Canvas>
  )
}
