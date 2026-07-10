interface ViewToggleProps {
  is3D: boolean
  onToggle: () => void
}

export default function ViewToggle({ is3D, onToggle }: ViewToggleProps) {
  return (
    <button onClick={onToggle} className="glass-chip">
      {is3D ? '2D View' : '3D View'}
    </button>
  )
}
