import { useQuery } from '@tanstack/react-query'
import { backend } from './backend'

export const qk = {
  parcels: ['parcels'] as const,
  services: ['services'] as const,
  coefficients: ['coefficients'] as const,
  settings: ['settings'] as const,
  clientBookings: ['bookings', 'client'] as const,
  operatorJobs: ['bookings', 'operator'] as const,
  openBoard: ['bookings', 'open'] as const,
  booking: (id: string) => ['booking', id] as const,
  invoices: ['invoices'] as const,
  machines: ['machines'] as const,
  kpis: ['admin', 'kpis'] as const,
  users: ['admin', 'users'] as const,
  operators: ['admin', 'operators'] as const
}

export function useParcels(enabled = true) {
  return useQuery({ queryKey: qk.parcels, queryFn: () => backend.parcels.list(), enabled })
}

export function useParcel(id: string | undefined) {
  return useQuery({
    queryKey: ['parcel', id],
    queryFn: () => backend.parcels.get(id as string),
    enabled: Boolean(id)
  })
}

export function useServices(enabled = true) {
  return useQuery({ queryKey: qk.services, queryFn: () => backend.catalog.services(), enabled })
}

export function useCoefficients(enabled = true) {
  return useQuery({ queryKey: qk.coefficients, queryFn: () => backend.catalog.coefficients(), enabled })
}

export function useSettings(enabled = true) {
  return useQuery({ queryKey: qk.settings, queryFn: () => backend.catalog.settings(), enabled })
}

export function useClientBookings(enabled = true) {
  return useQuery({ queryKey: qk.clientBookings, queryFn: () => backend.bookings.forClient(), enabled })
}

export function useOperatorJobs(enabled = true) {
  return useQuery({ queryKey: qk.operatorJobs, queryFn: () => backend.bookings.forOperator(), enabled })
}

export function useOpenBoard(enabled = true) {
  return useQuery({ queryKey: qk.openBoard, queryFn: () => backend.bookings.openForOperator(), enabled })
}

export function useBooking(id: string | undefined) {
  return useQuery({
    queryKey: qk.booking(id ?? ''),
    queryFn: () => backend.bookings.get(id as string),
    enabled: Boolean(id)
  })
}

export function useAllBookings(enabled = true) {
  return useQuery({ queryKey: ['admin', 'bookings'], queryFn: () => backend.bookings.all(), enabled })
}

export function useInvoices(enabled = true) {
  return useQuery({ queryKey: qk.invoices, queryFn: () => backend.invoices.forMe(), enabled })
}

export function useMachines(enabled = true) {
  return useQuery({ queryKey: qk.machines, queryFn: () => backend.machines.list(), enabled })
}

export function useKpis(enabled = true) {
  return useQuery({ queryKey: qk.kpis, queryFn: () => backend.admin.kpis(), enabled })
}

export function useUsers(enabled = true) {
  return useQuery({ queryKey: qk.users, queryFn: () => backend.profile.users(), enabled })
}

export function useOperators(enabled = true) {
  return useQuery({ queryKey: qk.operators, queryFn: () => backend.profile.operators(), enabled })
}