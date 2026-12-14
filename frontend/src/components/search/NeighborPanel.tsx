import type { VizPoint } from '../../types'
import { getDisciplineColor, getDisciplineLabel } from '../../utils/colors'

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

  const color = getDisciplineColor(selectedPoint.discipline)

  return (
    <div className="border-t border-white/8 pt-3">
      <div className="flex items-start justify-between mb-3">
        <div>
          <h3
            className="font-display text-white font-medium text-[15px] leading-snug"
            style={{ textShadow: `0 0 18px ${color}88` }}
          >
            {selectedPoint.text}
          </h3>
          <div className="flex items-center gap-1.5 mt-1">
            <span
              className="w-2 h-2 rounded-full inline-block"
              style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}` }}
            />
            <span className="text-slate-400 text-[11px]">{getDisciplineLabel(selectedPoint.discipline)}</span>
            <span className="text-slate-600 text-[11px]">·</span>
            <span className="text-slate-400 text-[11px]">{selectedPoint.source}</span>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-slate-500 hover:text-white text-base leading-none cursor-pointer transition-colors"
          aria-label="Close"
        >
          ✕
        </button>
      </div>

      {neighbors.length > 0 && (
        <>
          <div className="text-slate-500 text-[10px] uppercase tracking-[0.18em] mb-1.5">
            Nearest Neighbors
          </div>
          <div className="space-y-0.5">
            {neighbors.map((n) => {
              const nc = getDisciplineColor(n.discipline)
              return (
                <button
                  key={n.id}
                  onClick={() => onClickNeighbor(n)}
                  className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-white/6 transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: nc, boxShadow: `0 0 5px ${nc}` }}
                    />
                    <span className="text-slate-300 text-[13px] group-hover:text-white truncate">
                      {n.text}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
