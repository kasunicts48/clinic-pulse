import type {
  CreateDrugCatalogItemInput,
  CreateTenantInput,
  ExtendTrialResult,
  ImportCatalogInput,
  ImportCatalogResult,
  MasterDrugCatalogItem,
  SubscriptionPayment,
  SubscriptionPlan,
  TenantDirectoryEntry,
  UpdateDrugCatalogItemInput,
  UpdateSubscriptionPlanInput,
  UpdateTenantInput,
} from '../types/clinic'
import {
  ApiError,
  getApiClinicConfig,
  tryRefreshSession,
  UNAUTHORIZED_EVENT,
  type UnauthorizedEventDetail,
} from './apiClinicService'

const SESSION_EXPIRED_MESSAGE =
  'Your session expired. Please sign in again.'

function emitSessionExpired(): void {
  window.dispatchEvent(
    new CustomEvent<UnauthorizedEventDetail>(UNAUTHORIZED_EVENT, {
      detail: {
        reason: 'session_expired',
        message: SESSION_EXPIRED_MESSAGE,
      },
    }),
  )
}

async function adminRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const buildHeaders = (): Record<string, string> => {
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
    return {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    }
  }

  const doFetch = async (): Promise<Response> => {
    const config = getApiClinicConfig()
    try {
      return await fetch(`${config.baseUrl}${path}`, {
        ...init,
        headers: buildHeaders(),
      })
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw error
      }
      throw new ApiError(0, 'Failed to fetch')
    }
  }

  let response = await doFetch()

  if (response.status === 401) {
    const refreshed = await tryRefreshSession()
    if (refreshed) {
      response = await doFetch()
    } else {
      emitSessionExpired()
      throw new ApiError(401, SESSION_EXPIRED_MESSAGE)
    }
  }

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
      emitSessionExpired()
    }
    throw new ApiError(response.status, detail)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export async function listTenantDirectory(): Promise<TenantDirectoryEntry[]> {
  return adminRequest<TenantDirectoryEntry[]>('/admin/tenants')
}

export async function createTenant(
  input: CreateTenantInput,
): Promise<TenantDirectoryEntry> {
  return adminRequest<TenantDirectoryEntry>('/admin/tenants', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function updateTenant(
  tenantId: string,
  input: UpdateTenantInput,
): Promise<TenantDirectoryEntry> {
  return adminRequest<TenantDirectoryEntry>(
    `/admin/tenants/${encodeURIComponent(tenantId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  )
}

export async function deactivateTenant(
  tenantId: string,
): Promise<TenantDirectoryEntry> {
  return adminRequest<TenantDirectoryEntry>(
    `/admin/tenants/${encodeURIComponent(tenantId)}/deactivate`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  )
}

export async function reactivateTenant(
  tenantId: string,
): Promise<TenantDirectoryEntry> {
  return adminRequest<TenantDirectoryEntry>(
    `/admin/tenants/${encodeURIComponent(tenantId)}/reactivate`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  )
}

export async function assignTenantPlan(
  tenantId: string,
  planId: string,
): Promise<TenantDirectoryEntry> {
  return adminRequest<TenantDirectoryEntry>(
    `/admin/tenants/${encodeURIComponent(tenantId)}/assign-plan`,
    {
      method: 'POST',
      body: JSON.stringify({ planId }),
    },
  )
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

export async function activateDrugCatalogItem(
  id: string,
): Promise<MasterDrugCatalogItem> {
  return adminRequest<MasterDrugCatalogItem>(
    `/admin/drug-catalog/${encodeURIComponent(id)}/activate`,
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
