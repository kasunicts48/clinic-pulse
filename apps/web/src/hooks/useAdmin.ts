import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as apiAdminService from '../services/apiAdminService'
import type {
  CreateDrugCatalogItemInput,
  CreateTenantInput,
  ImportCatalogInput,
  UpdateDrugCatalogItemInput,
  UpdateSubscriptionPlanInput,
  UpdateTenantInput,
} from '../types/clinic'

export const adminQueryKeys = {
  tenants: ['admin', 'tenants'] as const,
  plans: ['admin', 'plans'] as const,
  transfers: ['admin', 'pending-transfers'] as const,
  catalog: (q = '', includeInactive = true) =>
    ['admin', 'drug-catalog', q, includeInactive] as const,
}

export function useAdminTenants(enabled = true) {
  return useQuery({
    queryKey: adminQueryKeys.tenants,
    queryFn: () => apiAdminService.listTenantDirectory(),
    enabled,
  })
}

export function useAdminPlans(enabled = true) {
  return useQuery({
    queryKey: adminQueryKeys.plans,
    queryFn: () => apiAdminService.listAdminPlans(),
    enabled,
  })
}

export function usePendingTransfers(enabled = true) {
  return useQuery({
    queryKey: adminQueryKeys.transfers,
    queryFn: () => apiAdminService.listPendingTransfers(),
    enabled,
  })
}

export function useAdminDrugCatalog(
  enabled = true,
  q = '',
  includeInactive = true,
) {
  return useQuery({
    queryKey: adminQueryKeys.catalog(q, includeInactive),
    queryFn: () =>
      apiAdminService.listAdminDrugCatalog({ q, includeInactive }),
    enabled,
  })
}

export function useAdminMutations() {
  const queryClient = useQueryClient()

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
    ])
  }

  return {
    updatePlan: useMutation({
      mutationFn: ({
        planId,
        input,
      }: {
        planId: string
        input: UpdateSubscriptionPlanInput
      }) => apiAdminService.updateAdminPlan(planId, input),
      onSuccess: invalidateAll,
    }),
    extendTrial: useMutation({
      mutationFn: ({ tenantId, days }: { tenantId: string; days: number }) =>
        apiAdminService.extendTenantTrial(tenantId, days),
      onSuccess: invalidateAll,
    }),
    createTenant: useMutation({
      mutationFn: (input: CreateTenantInput) =>
        apiAdminService.createTenant(input),
      onSuccess: invalidateAll,
    }),
    updateTenant: useMutation({
      mutationFn: ({
        tenantId,
        input,
      }: {
        tenantId: string
        input: UpdateTenantInput
      }) => apiAdminService.updateTenant(tenantId, input),
      onSuccess: invalidateAll,
    }),
    suspendTenant: useMutation({
      mutationFn: (tenantId: string) => apiAdminService.suspendTenant(tenantId),
      onSuccess: invalidateAll,
    }),
    activateTenant: useMutation({
      mutationFn: (tenantId: string) => apiAdminService.activateTenant(tenantId),
      onSuccess: invalidateAll,
    }),
    deactivateTenant: useMutation({
      mutationFn: (tenantId: string) =>
        apiAdminService.deactivateTenant(tenantId),
      onSuccess: invalidateAll,
    }),
    reactivateTenant: useMutation({
      mutationFn: (tenantId: string) =>
        apiAdminService.reactivateTenant(tenantId),
      onSuccess: invalidateAll,
    }),
    assignTenantPlan: useMutation({
      mutationFn: ({
        tenantId,
        planId,
      }: {
        tenantId: string
        planId: string
      }) => apiAdminService.assignTenantPlan(tenantId, planId),
      onSuccess: invalidateAll,
    }),
    reviewTransfer: useMutation({
      mutationFn: ({
        paymentId,
        approve,
        reviewNote,
      }: {
        paymentId: string
        approve: boolean
        reviewNote?: string
      }) => apiAdminService.reviewBankTransfer(paymentId, approve, reviewNote),
      onSuccess: invalidateAll,
    }),
    createCatalogItem: useMutation({
      mutationFn: (input: CreateDrugCatalogItemInput) =>
        apiAdminService.createDrugCatalogItem(input),
      onSuccess: invalidateAll,
    }),
    updateCatalogItem: useMutation({
      mutationFn: ({
        id,
        input,
      }: {
        id: string
        input: UpdateDrugCatalogItemInput
      }) => apiAdminService.updateDrugCatalogItem(id, input),
      onSuccess: invalidateAll,
    }),
    deactivateCatalogItem: useMutation({
      mutationFn: (id: string) => apiAdminService.deactivateDrugCatalogItem(id),
      onSuccess: invalidateAll,
    }),
    activateCatalogItem: useMutation({
      mutationFn: (id: string) => apiAdminService.activateDrugCatalogItem(id),
      onSuccess: invalidateAll,
    }),
    importCatalog: useMutation({
      mutationFn: ({
        tenantId,
        input,
      }: {
        tenantId: string
        input: ImportCatalogInput
      }) => apiAdminService.importCatalogToTenant(tenantId, input),
      onSuccess: invalidateAll,
    }),
  }
}
