import { useRef, useMemo, useState, useCallback } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { MapControls, Html, Text } from '@react-three/drei'
import * as THREE from 'three'
import type { VizPoint, ClusterInfo, GapRegion } from '../../types'
import { getDisciplineColor } from '../../utils/colors'

interface PointCloud2DProps {
  positions: Float32Array
  colors: Float32Array
  points: VizPoint[]
  visibleDisciplines: Set<string>
  onHover: (point: VizPoint | null) => void
  onClick: (point: VizPoint | null) => void
  highlightedIds: Set<string>
}

function PointCloud2D({
  positions,
  colors,
  points,
  visibleDisciplines,
  onHover,
  onClick,
  highlightedIds,
}: PointCloud2DProps) {
  const [hoveredPoint, setHoveredPoint] = useState<VizPoint | null>(null)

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
      const alpha = visible ? 1.0 : 0.05
      const boost = highlighted ? 1.5 : 1.0
      c[i * 3] = colors[i * 3] * alpha * boost
      c[i * 3 + 1] = colors[i * 3 + 1] * alpha * boost
      c[i * 3 + 2] = colors[i * 3 + 2] * alpha * boost
    }
    return c
  }, [colors, points, visibleDisciplines, highlightedIds])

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
          <bufferAttribute
            attach="attributes-position"
            array={positions2D}
            count={positions2D.length / 3}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-color"
            array={filteredColors}
            count={filteredColors.length / 3}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial size={4} vertexColors sizeAttenuation={false} transparent opacity={0.9} />
      </points>

      {hoveredPoint && (
        <Html position={[hoveredPoint.x, hoveredPoint.y, 0.5]}>
          <div className="bg-gray-900/95 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white pointer-events-none whitespace-nowrap shadow-xl">
            <div className="font-semibold">{hoveredPoint.text}</div>
            <div className="text-gray-400 text-xs mt-0.5">
              <span
                className="inline-block w-2 h-2 rounded-full mr-1"
                style={{ backgroundColor: getDisciplineColor(hoveredPoint.discipline) }}
              />
              {hoveredPoint.discipline}
            </div>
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
  return (
    <Canvas
      orthographic
      camera={{ zoom: 15, position: [0, 0, 100], near: 0.1, far: 1000 }}
      style={{ background: '#0a0a0f' }}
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
      />

      {/* Cluster labels */}
      {clusters.map((c) => (
        <Text
          key={c.cluster_id}
          position={[c.centroid_x, c.centroid_y, 1]}
          fontSize={0.8}
          color="#ffffff88"
          anchorX="center"
          anchorY="middle"
        >
          {c.label}
        </Text>
      ))}

      {/* Gap regions */}
      {gaps.map((g, i) => (
        <mesh key={i} position={[g.x, g.y, -0.5]}>
          <circleGeometry args={[g.radius, 32]} />
          <meshBasicMaterial color="#ff4444" transparent opacity={0.06} />
        </mesh>
      ))}
    </Canvas>
  )
}
