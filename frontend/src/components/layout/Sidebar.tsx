import type { ReactNode } from 'react'

interface SidebarProps {
  children: ReactNode
}

export default function Sidebar({ children }: SidebarProps) {
  return (
    <aside className="absolute top-4 left-4 bottom-4 z-10 w-76 glass-panel glass-scroll p-4 flex flex-col gap-4 overflow-y-auto pointer-events-auto">
      <div>
        <h1 className="font-display text-white font-semibold text-xl tracking-tight leading-none">
          AEC&nbsp;Constellation
        </h1>
        <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
          16,803 industry concepts mapped by a fine-tuned embedding model — every star a term,
          every filament an ontology link.
        </p>
      </div>
      {children}
    </aside>
  )
}
