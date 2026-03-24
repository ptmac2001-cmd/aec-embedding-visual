import type { VizPoint } from '../../types'
import { getDisciplineColor } from '../../utils/colors'

interface NeighborPanelProps {
  selectedPoint: VizPoint | null
  neighbors: VizPoint[]
  onClickNeighbor: (point: VizPoint) => void
  onClose: () => void
}

export default function NeighborPanel({
  selectedPoint,
  neighbors,
  onClickNeighbor,
  onClose,
}: NeighborPanelProps) {
  if (!selectedPoint) return null

  return (
    <div className="bg-gray-900/95 backdrop-blur border border-gray-700 rounded-xl p-4 w-72 max-h-[60vh] overflow-y-auto shadow-2xl">
      <div className="flex items-start justify-between mb-3">
        <div>
          <h3 className="text-white font-semibold text-base">{selectedPoint.text}</h3>
          <div className="flex items-center gap-1.5 mt-1">
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: getDisciplineColor(selectedPoint.discipline) }}
            />
            <span className="text-gray-400 text-xs">{selectedPoint.discipline}</span>
            <span className="text-gray-600 text-xs">|</span>
            <span className="text-gray-400 text-xs">{selectedPoint.source}</span>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-gray-500 hover:text-white text-lg leading-none cursor-pointer"
        >
          x
        </button>
      </div>

      {neighbors.length > 0 && (
        <>
          <div className="text-gray-500 text-xs uppercase tracking-wider mb-2">
            Nearest Neighbors
          </div>
          <div className="space-y-1">
            {neighbors.map((n) => (
              <button
                key={n.id}
                onClick={() => onClickNeighbor(n)}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-800/80 transition-colors group cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: getDisciplineColor(n.discipline) }}
                  />
                  <span className="text-gray-300 text-sm group-hover:text-white truncate">
                    {n.text}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
