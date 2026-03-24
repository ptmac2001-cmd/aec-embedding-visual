interface ViewToggleProps {
  is3D: boolean
  onToggle: () => void
}

export default function ViewToggle({ is3D, onToggle }: ViewToggleProps) {
  return (
    <button
      onClick={onToggle}
      className="bg-gray-800/80 hover:bg-gray-700/80 backdrop-blur border border-gray-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
    >
      {is3D ? '2D View' : '3D View'}
    </button>
  )
}
