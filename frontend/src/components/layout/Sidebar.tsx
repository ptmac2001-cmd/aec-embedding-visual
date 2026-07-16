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
              AEC&nbsp;Constellation
            </h1>
            <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
              16,803 industry concepts mapped by a fine-tuned embedding model — every star a term,
              every filament an ontology link.
            </p>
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
