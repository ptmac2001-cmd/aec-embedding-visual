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
}

export default function DisciplineFilter({ visible, onToggle }: DisciplineFilterProps) {
  return (
    <div>
      <div className="text-slate-500 text-[10px] uppercase tracking-[0.18em] mb-2">
        Disciplines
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
