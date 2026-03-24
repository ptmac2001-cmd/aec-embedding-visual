import type { ReactNode } from 'react'

interface SidebarProps {
  children: ReactNode
}

export default function Sidebar({ children }: SidebarProps) {
  return (
    <aside className="w-80 bg-gray-900/60 backdrop-blur border-r border-gray-800 p-4 flex flex-col gap-4 overflow-y-auto">
      <div className="flex items-center gap-2 mb-2">
        <div className="w-3 h-3 bg-purple-500 rounded-full" />
        <h1 className="text-white font-semibold text-lg">AEC Embeddings</h1>
      </div>
      {children}
    </aside>
  )
}
