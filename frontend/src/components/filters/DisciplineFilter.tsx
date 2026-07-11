import { DISCIPLINE_COLORS, DISCIPLINE_LABELS } from '../../utils/colors'
import type { Discipline } from '../../types'

const ALL_DISCIPLINES: Discipline[] = [
  'structural',
  'architectural',
  'mep_mechanical',
  'mep_electrical',
  'mep_plumbing',
  'civil',
  'construction_mgmt',
  'bim_digital',
  'general',
]

interface DisciplineFilterProps {
  visible: Set<string>
  onToggle: (discipline: string) => void
  onSelectAll: () => void
  onClear: () => void
}

export default function DisciplineFilter({
  visible,
  onToggle,
  onSelectAll,
  onClear,
}: DisciplineFilterProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="text-slate-500 text-[10px] uppercase tracking-[0.18em]">Disciplines</div>
        <div className="flex gap-1">
          <button
            onClick={onSelectAll}
            className="text-[10px] uppercase tracking-wider text-slate-500 hover:text-white px-1.5 py-0.5 rounded border border-white/8 hover:border-white/20 transition-colors cursor-pointer"
          >
            All
          </button>
          <button
            onClick={onClear}
            className="text-[10px] uppercase tracking-wider text-slate-500 hover:text-white px-1.5 py-0.5 rounded border border-white/8 hover:border-white/20 transition-colors cursor-pointer"
          >
            None
          </button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ALL_DISCIPLINES.map((d) => {
          const active = visible.has(d)
          const color = DISCIPLINE_COLORS[d]
          return (
            <button
              key={d}
              onClick={() => onToggle(d)}
              className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all cursor-pointer"
              style={
                active
                  ? {
                      borderColor: `${color}66`,
                      background: `${color}1f`,
                      color: '#f0f3fa',
                      boxShadow: `0 0 12px ${color}33`,
                    }
                  : {
                      borderColor: 'rgba(255,255,255,0.08)',
                      background: 'transparent',
                      color: '#5a6478',
                    }
              }
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: active ? color : '#3a4152',
                  boxShadow: active ? `0 0 6px ${color}` : 'none',
                }}
              />
              {DISCIPLINE_LABELS[d]}
            </button>
          )
        })}
      </div>
    </div>
  )
}
