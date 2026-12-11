import { queryOptions } from '@tanstack/react-query'
import { portSchema } from '../domain/port'
import { demoOperations } from '../mocks/operations'

export function portQuery() {
  return queryOptions({
    queryKey: ['ports', 'barcelona'],
    staleTime: Infinity,
    queryFn: async ({ signal }) => {
      const { default: data } = await import('../mocks/barcelona.json')
      signal.throwIfAborted()
      return portSchema.parse({ ...data, operations: demoOperations })
    },
  })
}
