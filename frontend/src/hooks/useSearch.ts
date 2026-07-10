import { useMutation } from '@tanstack/react-query'
import { searchViz } from '../api/embeddings'

export function useSearch() {
  return useMutation({
    mutationFn: ({ query, k }: { query: string; k?: number }) =>
      searchViz(query, k ?? 10),
    onError: (error) => console.error('Search failed:', error),
  })
}
