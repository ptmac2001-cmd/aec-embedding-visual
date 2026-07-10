import { useState, type FormEvent } from 'react'

interface SearchBarProps {
  onSearch: (query: string) => void
  isLoading: boolean
}

export default function SearchBar({ onSearch, isLoading }: SearchBarProps) {
  const [query, setQuery] = useState('')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (query.trim()) {
      onSearch(query.trim())
    }
  }

  return (
    <div>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find your star… e.g. digital twin"
          className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-400/60 focus:bg-white/8 transition-colors"
        />
        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className="bg-violet-500/80 hover:bg-violet-400/90 disabled:bg-white/5 disabled:text-slate-600 disabled:cursor-not-allowed text-white px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer shadow-[0_0_16px_rgba(139,92,246,0.35)]"
        >
          {isLoading ? '…' : 'Search'}
        </button>
      </form>
      {isLoading && (
        <p className="text-slate-500 text-[11px] mt-1.5 animate-pulse">
          Running the embedding model in your browser — the first search downloads it (~30 MB).
        </p>
      )}
    </div>
  )
}
