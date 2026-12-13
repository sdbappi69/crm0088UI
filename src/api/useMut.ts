import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'

/** A mutation that refreshes the given query key prefixes (and notifications and the audit log) on success. */
export function useMut<V, R>(fn: (v: V) => Promise<R>, ...keys: QueryKey[]) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      for (const k of [...keys, ['notifications'], ['audit']]) void qc.invalidateQueries({ queryKey: k })
    },
  })
}
