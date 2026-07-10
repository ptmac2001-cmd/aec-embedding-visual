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
          placeholder="Search AEC terms..."
          className="flex-1 bg-gray-800/80 border border-gray-600 rounded-lg px-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 backdrop-blur"
        />
        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className="bg-purple-600 hover:bg-purple-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
        >
          {isLoading ? 'Searching...' : 'Search'}
        </button>
      </form>
      {isLoading && (
        <p className="text-gray-500 text-xs mt-1.5">
          Running the embedding model in your browser — the first search downloads it (~30 MB).
        </p>
      )}
    </div>
  )
}
