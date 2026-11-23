import type {
  CreateDrugCatalogItemInput,
  ExtendTrialResult,
  ImportCatalogInput,
  ImportCatalogResult,
  MasterDrugCatalogItem,
  SubscriptionPayment,
  SubscriptionPlan,
  TenantDirectoryEntry,
  UpdateDrugCatalogItemInput,
  UpdateSubscriptionPlanInput,
} from '../types/clinic'
import { getApiClinicConfig } from './apiClinicService'

async function adminRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const config = getApiClinicConfig()
  if (!config.accessToken) {
    throw new Error(
      'API auth token is missing. Set VITE_AUTH_TOKEN or call configureApiClinicService().',
    )
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.accessToken}`,
  }
  if (config.tenantId) {
    headers['x-tenant-id'] = config.tenantId
  }

  const response = await fetch(`${config.baseUrl}${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
  })

  if (!response.ok) {
    let detail = response.statusText
    try {
      const body = (await response.json()) as {
        message?: string | string[]
        statusCode?: number
      }
      if (Array.isArray(body.message)) {
        detail = body.message.join(', ')
      } else if (typeof body.message === 'string') {
        detail = body.message
      }
    } catch {
      // keep statusText
    }
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent('clinicpulse:unauthorized'))
    }
    const prefix =
      response.status === 403
        ? 'Forbidden'
        : response.status === 401
          ? 'Unauthorized'
          : `API ${response.status}`
    const error = new Error(`${prefix}: ${detail}`) as Error & {
      status?: number
    }
    error.status = response.status
    throw error
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export async function listTenantDirectory(): Promise<TenantDirectoryEntry[]> {
  return adminRequest<TenantDirectoryEntry[]>('/admin/tenants')
}

export async function listAdminPlans(): Promise<SubscriptionPlan[]> {
  return adminRequest<SubscriptionPlan[]>('/admin/plans')
}

export async function updateAdminPlan(
  planId: string,
  input: UpdateSubscriptionPlanInput,
): Promise<SubscriptionPlan> {
  return adminRequest<SubscriptionPlan>(`/admin/plans/${planId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export async function extendTenantTrial(
  tenantId: string,
  days: number,
): Promise<ExtendTrialResult> {
  return adminRequest<ExtendTrialResult>(
    `/admin/tenants/${encodeURIComponent(tenantId)}/extend-trial`,
    {
      method: 'POST',
      body: JSON.stringify({ days }),
    },
  )
}

export async function suspendTenant(tenantId: string) {
  return adminRequest(`/admin/tenants/${encodeURIComponent(tenantId)}/suspend`, {
    method: 'POST',
    body: JSON.stringify({}),
  })
}

export async function activateTenant(tenantId: string) {
  return adminRequest(
    `/admin/tenants/${encodeURIComponent(tenantId)}/activate`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  )
}

export async function listPendingTransfers(): Promise<SubscriptionPayment[]> {
  return adminRequest<SubscriptionPayment[]>('/admin/pending-transfers')
}

export async function reviewBankTransfer(
  paymentId: string,
  approve: boolean,
  reviewNote?: string,
) {
  return adminRequest(`/admin/payments/${encodeURIComponent(paymentId)}/review`, {
    method: 'POST',
    body: JSON.stringify({ approve, reviewNote }),
  })
}

export async function listAdminDrugCatalog(options?: {
  q?: string
  includeInactive?: boolean
}): Promise<MasterDrugCatalogItem[]> {
  const params = new URLSearchParams()
  if (options?.q?.trim()) params.set('q', options.q.trim())
  if (options?.includeInactive) params.set('includeInactive', 'true')
  const suffix = params.toString() ? `?${params}` : ''
  return adminRequest<MasterDrugCatalogItem[]>(`/admin/drug-catalog${suffix}`)
}

export async function createDrugCatalogItem(
  input: CreateDrugCatalogItemInput,
): Promise<MasterDrugCatalogItem> {
  return adminRequest<MasterDrugCatalogItem>('/admin/drug-catalog', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function updateDrugCatalogItem(
  id: string,
  input: UpdateDrugCatalogItemInput,
): Promise<MasterDrugCatalogItem> {
  return adminRequest<MasterDrugCatalogItem>(
    `/admin/drug-catalog/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  )
}

export async function deactivateDrugCatalogItem(
  id: string,
): Promise<MasterDrugCatalogItem> {
  return adminRequest<MasterDrugCatalogItem>(
    `/admin/drug-catalog/${encodeURIComponent(id)}/deactivate`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  )
}

export async function importCatalogToTenant(
  tenantId: string,
  input: ImportCatalogInput,
): Promise<ImportCatalogResult> {
  return adminRequest<ImportCatalogResult>(
    `/admin/tenants/${encodeURIComponent(tenantId)}/import-catalog`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  )
}
