import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createSubscriptionCheckout,
  getCurrentSubscription,
  listSubscriptionInvoices,
  listSubscriptionPayments,
  listSubscriptionPlans,
  submitBankTransfer,
} from '../services/clinicService'
import type {
  CreateSubscriptionCheckoutInput,
  SubmitBankTransferInput,
} from '../types/clinic'

export const subscriptionQueryKeys = {
  current: (tenantId: string) =>
    ['subscription', tenantId, 'current'] as const,
  plans: (tenantId: string) => ['subscription', tenantId, 'plans'] as const,
  payments: (tenantId: string) =>
    ['subscription', tenantId, 'payments'] as const,
  invoices: (tenantId: string) =>
    ['subscription', tenantId, 'invoices'] as const,
}

export function useCurrentSubscription(tenantId: string) {
  return useQuery({
    queryKey: subscriptionQueryKeys.current(tenantId),
    queryFn: () => getCurrentSubscription(tenantId),
    enabled: Boolean(tenantId),
    refetchInterval: 60_000,
  })
}

export function useSubscriptionPlans(tenantId: string) {
  return useQuery({
    queryKey: subscriptionQueryKeys.plans(tenantId),
    queryFn: () => listSubscriptionPlans(tenantId),
    enabled: Boolean(tenantId),
  })
}

export function useSubscriptionPayments(tenantId: string) {
  return useQuery({
    queryKey: subscriptionQueryKeys.payments(tenantId),
    queryFn: () => listSubscriptionPayments(tenantId),
    enabled: Boolean(tenantId),
  })
}

export function useSubscriptionInvoices(tenantId: string) {
  return useQuery({
    queryKey: subscriptionQueryKeys.invoices(tenantId),
    queryFn: () => listSubscriptionInvoices(tenantId),
    enabled: Boolean(tenantId),
  })
}

export function useSubmitBankTransfer(tenantId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SubmitBankTransferInput) =>
      submitBankTransfer(tenantId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: subscriptionQueryKeys.current(tenantId),
        }),
        queryClient.invalidateQueries({
          queryKey: subscriptionQueryKeys.payments(tenantId),
        }),
        queryClient.invalidateQueries({
          queryKey: subscriptionQueryKeys.invoices(tenantId),
        }),
      ])
    },
  })
}

export function useCreateSubscriptionCheckout(tenantId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateSubscriptionCheckoutInput) =>
      createSubscriptionCheckout(tenantId, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: subscriptionQueryKeys.current(tenantId),
        }),
        queryClient.invalidateQueries({
          queryKey: subscriptionQueryKeys.payments(tenantId),
        }),
        queryClient.invalidateQueries({
          queryKey: subscriptionQueryKeys.invoices(tenantId),
        }),
      ])
    },
  })
}
