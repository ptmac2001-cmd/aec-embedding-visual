import { useMemo, useState, useCallback, useRef, useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls, Html, Billboard, Text } from '@react-three/drei'
import type { OrbitControls as OrbitControlsType } from 'three-stdlib'
import * as THREE from 'three'
import type { VizPoint, ClusterInfo, GapRegion } from '../../types'
import { getDisciplineColor } from '../../utils/colors'

// Create a circular point sprite texture
const circleTexture = (() => {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
})()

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

  return (
    <points
      onPointerMove={(e: any) => e.index !== undefined && onHover(points[e.index])}
      onPointerOut={() => onHover(null)}
      onClick={(e: any) => e.index !== undefined && onClick(points[e.index])}
      onDoubleClick={(e: any) => {
        if (e.index !== undefined && onDoubleClick) {
          e.stopPropagation()
          onDoubleClick(points[e.index])
        }
      }}
    >
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          array={positions}
          count={positions.length / 3}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-color"
          array={filteredColors}
          count={filteredColors.length / 3}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.08}
        vertexColors
        sizeAttenuation
        transparent
        opacity={0.9}
        depthWrite={false}
        map={circleTexture}
        alphaMap={circleTexture}
        alphaTest={0.5}
      />
    </points>
  )
}

function ClusterLabels({ clusters }: { clusters: ClusterInfo[] }) {
  return (
    <>
      {clusters.map((c) => (
        <Billboard key={c.cluster_id} position={[c.centroid_x, c.centroid_y, c.centroid_z ?? 0]}>
          <Text
            fontSize={0.15}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.01}
            outlineColor="#000000"
            fillOpacity={0.6}
          >
            {c.label}
          </Text>
        </Billboard>
      ))}
    </>
  )
}

function GapMarkers({ gaps }: { gaps: GapRegion[] }) {
  return (
    <>
      {gaps.map((g, i) => (
        <mesh key={i} position={[g.x, g.y, g.z ?? 0]}>
          <sphereGeometry args={[g.radius * 0.15, 16, 16]} />
          <meshBasicMaterial color="#ff4444" transparent opacity={0.06} wireframe />
        </mesh>
      ))}
    </>
  )
}

function NeighborLines({ from, neighbors }: { from: VizPoint | null; neighbors: VizPoint[] }) {
  const geometry = useMemo(() => {
    if (!from || neighbors.length === 0) return null
    const pts: THREE.Vector3[] = []
    for (const n of neighbors) {
      pts.push(new THREE.Vector3(from.x, from.y, from.z ?? 0))
      pts.push(new THREE.Vector3(n.x, n.y, n.z ?? 0))
    }
    return new THREE.BufferGeometry().setFromPoints(pts)
  }, [from, neighbors])

  if (!geometry) return null

  return (
    <>
      <lineSegments geometry={geometry}>
        <lineBasicMaterial color="#a78bfa" transparent opacity={0.4} />
      </lineSegments>
      {from && (
        <mesh position={[from.x, from.y, from.z ?? 0]}>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.9} />
        </mesh>
      )}
    </>
  )
}

interface ScatterPlot3DProps {
  positions: Float32Array
  colors: Float32Array
  points: VizPoint[]
  clusters: ClusterInfo[]
  gaps: GapRegion[]
  visibleDisciplines: Set<string>
  selectedPoint: VizPoint | null
  neighborPoints: VizPoint[]
  highlightedIds: Set<string>
  cameraTarget: [number, number, number] | null
  onHover: (point: VizPoint | null) => void
  onClick: (point: VizPoint | null) => void
}

// Moves the camera and orbit target to a selected point
function CameraTargetUpdater({
  controlsRef,
  target,
}: {
  controlsRef: React.RefObject<OrbitControlsType | null>
  target: [number, number, number] | null
}) {
  const prevTarget = useRef<string | null>(null)
  useEffect(() => {
    if (!target || !controlsRef.current) return
    // Only move camera if target actually changed
    const key = target.join(',')
    if (key === prevTarget.current) return
    prevTarget.current = key

    const controls = controlsRef.current
    const cam = controls.object
    // Move orbit target to the point
    controls.target.set(target[0], target[1], target[2])
    // Position camera offset from target, preserving view direction
    const offset = new THREE.Vector3()
      .subVectors(cam.position, controls.target)
      .normalize()
      .multiplyScalar(8)
    cam.position.set(target[0] + offset.x, target[1] + offset.y, target[2] + offset.z)
    controls.update()
  }, [target, controlsRef])
  return null
}

export default function ScatterPlot3D({
  positions,
  colors,
  points,
  clusters,
  gaps,
  visibleDisciplines,
  selectedPoint,
  neighborPoints,
  highlightedIds,
  cameraTarget,
  onHover,
  onClick,
}: ScatterPlot3DProps) {
  const [hoveredPoint, setHoveredPoint] = useState<VizPoint | null>(null)
  const controlsRef = useRef<OrbitControlsType>(null)

  const handleHover = useCallback(
    (p: VizPoint | null) => {
      setHoveredPoint(p)
      onHover(p)
    },
    [onHover],
  )

  const handleResetView = useCallback(() => {
    if (!controlsRef.current) return
    const controls = controlsRef.current
    controls.target.set(0, 0, 0)
    controls.object.position.set(20, 15, 10)
    controls.update()
  }, [])

  return (
    <div className="w-full h-full relative">
      <button
        onClick={handleResetView}
        className="absolute top-4 left-4 z-10 bg-gray-800/80 hover:bg-gray-700 text-gray-300 text-xs px-3 py-1.5 rounded-lg border border-gray-600 backdrop-blur cursor-pointer"
      >
        Reset View
      </button>
      <Canvas
        camera={{ position: [20, 15, 10], fov: 50, near: 0.01, far: 500 }}
        style={{ background: '#0a0a0f', width: '100%', height: '100%' }}
        raycaster={{ params: { Points: { threshold: 0.05 } } } as any}
      >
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
        />

        <CameraTargetUpdater controlsRef={controlsRef} target={cameraTarget} />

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

        <ClusterLabels clusters={clusters} />
        <GapMarkers gaps={gaps} />
        <NeighborLines from={selectedPoint} neighbors={neighborPoints} />

        {hoveredPoint && (
          <Html position={[hoveredPoint.x, hoveredPoint.y, (hoveredPoint.z ?? 0) + 0.3]}>
            <div className="bg-gray-900/95 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white pointer-events-none whitespace-nowrap shadow-xl">
              <div className="font-semibold">{hoveredPoint.text}</div>
              <div className="text-gray-400 text-xs mt-0.5">
                <span
                  className="inline-block w-2 h-2 rounded-full mr-1"
                  style={{ backgroundColor: getDisciplineColor(hoveredPoint.discipline) }}
                />
                {hoveredPoint.discipline} | {hoveredPoint.source}
              </div>
            </div>
          </Html>
        )}
      </Canvas>
    </div>
  )
}
