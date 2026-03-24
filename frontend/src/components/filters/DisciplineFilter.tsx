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
    <div className="space-y-1">
      <div className="text-gray-500 text-xs uppercase tracking-wider mb-2">Disciplines</div>
      {ALL_DISCIPLINES.map((d) => (
        <label
          key={d}
          className="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-800/50 cursor-pointer transition-colors"
        >
          <input
            type="checkbox"
            checked={visible.has(d)}
            onChange={() => onToggle(d)}
            className="accent-purple-500"
          />
          <span
            className="w-3 h-3 rounded-full flex-shrink-0"
            style={{ backgroundColor: DISCIPLINE_COLORS[d] }}
          />
          <span className="text-gray-300 text-sm">{DISCIPLINE_LABELS[d]}</span>
        </label>
      ))}
    </div>
  )
}
