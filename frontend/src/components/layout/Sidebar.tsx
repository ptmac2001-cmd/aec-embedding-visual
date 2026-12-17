import type { ReactNode } from 'react'

interface SidebarProps {
  open: boolean
  onToggle: () => void
  children: ReactNode
}

export default function Sidebar({ open, onToggle, children }: SidebarProps) {
  return (
    <>
      {!open && (
        <button
          onClick={onToggle}
          className="absolute top-4 left-4 z-10 glass-chip"
          title="Show panel"
          aria-label="Show panel"
        >
          »
        </button>
      )}
      <aside
        className={`absolute top-4 left-4 bottom-4 z-10 w-76 glass-panel glass-scroll p-4 flex flex-col gap-4 overflow-y-auto pointer-events-auto transition-transform duration-300 ${
          open ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="font-display text-white font-semibold text-xl tracking-tight leading-none">
              The Language of Spaces
            </h1>
            <ul className="text-[12px] text-slate-300 mt-3 leading-snug space-y-1.5">
              <li>
                <span className="text-white font-medium">Each point is an AEC term</span> — 16,803 of
                them.
              </li>
              <li>
                <span className="text-white font-medium">Closer means more similar</span> in meaning,
                as judged by an AEC-trained model.
              </li>
              <li>
                <span className="text-white font-medium">Color is discipline.</span> Click a point to
                see its closest terms.
              </li>
            </ul>
          </div>
          <button
            onClick={onToggle}
            className="text-slate-500 hover:text-white text-base leading-none cursor-pointer transition-colors shrink-0"
            title="Hide panel"
            aria-label="Hide panel"
          >
            «
          </button>
        </div>
        {children}
      </aside>
    </>
  )
}
