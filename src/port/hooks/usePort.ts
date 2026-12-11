import { useQuery } from '@tanstack/react-query'
import { portQuery } from '../api/port-api'

export function usePort() {
  return useQuery(portQuery())
}
