import { useQuery } from '@tanstack/react-query'
import { api } from '../../services/api'
export const useModels = () => useQuery({ queryKey: ['models'], queryFn: ({ signal }) => api.models(signal) })
export const useClasses = () => useQuery({ queryKey: ['classes'], queryFn: ({ signal }) => api.classes(signal) })
export const useHealth = () => useQuery({ queryKey: ['health'], queryFn: ({ signal }) => api.health(signal), staleTime: 0 })
export const useReady = (modelId?:string) => useQuery({ queryKey: ['ready',modelId??'all'], queryFn: ({ signal }) => api.ready(signal,modelId), staleTime: 0 })
