import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { AppShell, type AppNavId } from './components/layout/AppShell'
import { ConnectionStatusChip } from './components/sync/ConnectionStatusChip'
import { OfflineSyncBanner } from './components/sync/OfflineSyncBanner'
import { SubscriptionStatusBanner } from './components/subscription/SubscriptionStatusBanner'
import { ThemeToggle } from './components/layout/ThemeToggle'
import { AppToaster } from './components/ui/AppToaster'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { ConfirmProvider } from './hooks/useConfirm'
import { useOfflineSync } from './hooks/useOfflineSync'
import {
  isAssistantEffectiveRole,
  RolePreviewProvider,
  useRolePreview,
} from './hooks/useRolePreview'
import { useCurrentSubscription } from './hooks/useSubscription'
import { ClinicSummaryPage } from './pages/ClinicSummaryPage'
import { ConsultationPage } from './pages/ConsultationPage'
import { DispensingPage } from './pages/DispensingPage'
import { InventoryPage } from './pages/InventoryPage'
import { LoginPage } from './pages/LoginPage'
import { QueuePage } from './pages/QueuePage'
import { RegisterPage } from './pages/RegisterPage'
import { SubscriptionPage } from './pages/SubscriptionPage'
import { SuperAdminPage } from './pages/SuperAdminPage'
import { PatientsPage } from './pages/PatientsPage'
import { StaffPage } from './pages/StaffPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { getActiveTenantId } from './services/authService'
import { getClinicProfile, getTodayQueue } from './services/clinicService'
import type { UserRole } from './types/clinic'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      // Pages/components own visible feedback via onError + notify toasts.
      // Avoid relying on console-only failure reporting.
      throwOnError: false,
    },
  },
})

type AuthScreen = 'login' | 'register'

const VIEW_META: Record<
  AppNavId,
  { title: string; subtitle: string }
> = {
  queue: {
    title: 'Queue',
    subtitle: 'Search, register, intake, and live board',
  },
  patients: {
    title: 'Patients',
    subtitle: 'Directory, profiles, history, and queue actions',
  },
  consultation: {
    title: 'Consultation',
    subtitle: 'Chart, prescribe, and clinical safety checks',
  },
  templates: {
    title: 'Quick prescriptions',
    subtitle: 'Create and manage multi-medicine templates',
  },
  inventory: {
    title: 'Inventory',
    subtitle: 'Batches, pack↔loose stock, expiry & reorder',
  },
  dispensing: {
    title: 'Dispensing',
    subtitle: 'Fill in-house Rx, substitutions, and billing',
  },
  staff: {
    title: 'Staff',
    subtitle: 'Assistants, seats, and visibility settings',
  },
  summary: {
    title: 'Clinic summary',
    subtitle: 'Ops metrics, stock risk, and PDPA export',
  },
  billing: {
    title: 'Subscription billing',
    subtitle: 'Plans, bank transfer, invoices & receipts',
  },
  'super-admin': {
    title: 'Super Admin',
    subtitle: 'Tenants, plans, transfers, and drug catalog',
  },
}

function AuthenticatedWorkspace() {
  const { session, logout } = useAuth()
  const { effectiveRole } = useRolePreview()
  const [view, setView] = useState<AppNavId>('queue')
  const [consultationEntryId, setConsultationEntryId] = useState<string | null>(
    null,
  )
  const [dispensingEntryId, setDispensingEntryId] = useState<string | null>(
    null,
  )

  const role: UserRole = session!.user.role
  const isSuperAdmin = role === 'SUPER_ADMIN'
  const canSeeConsultation = !isAssistantEffectiveRole(effectiveRole)
  const tenantId = getActiveTenantId()
  const offlineSync = useOfflineSync(isSuperAdmin ? null : tenantId)
  const subscriptionQuery = useCurrentSubscription(tenantId)

  const clinicQuery = useQuery({
    queryKey: ['clinic', tenantId],
    queryFn: () => getClinicProfile(tenantId),
    enabled: Boolean(tenantId) && !isSuperAdmin,
  })

  const queueQuery = useQuery({
    queryKey: ['queue', tenantId, 'today'],
    queryFn: () => getTodayQueue(tenantId),
    enabled: Boolean(tenantId) && !isSuperAdmin,
    refetchInterval: 15_000,
  })

  useEffect(() => {
    if (!session) return
    if (session.user.role === 'SUPER_ADMIN') {
      setView('super-admin')
    } else {
      setView((current) => (current === 'super-admin' ? 'queue' : current))
    }
    void queryClient.invalidateQueries()
  }, [session])

  useEffect(() => {
    if (canSeeConsultation) return
    setView((current) =>
      current === 'consultation' ||
      current === 'templates' ||
      current === 'staff'
        ? 'queue'
        : current,
    )
    setConsultationEntryId(null)
  }, [canSeeConsultation])

  const waitingCount = useMemo(() => {
    const entries = queueQuery.data ?? []
    return entries.filter((entry) => entry.status === 'WAITING').length
  }, [queueQuery.data])

  const dispensingCount = useMemo(() => {
    const entries = queueQuery.data ?? []
    return entries.filter((entry) => entry.status === 'READY_FOR_DISPENSING')
      .length
  }, [queueQuery.data])

  const meta = VIEW_META[view]

  return (
    <AppShell
      activeView={view}
      onNavigate={setView}
      role={role}
      userName={session!.user.fullName}
      clinicName={clinicQuery.data?.name}
      badges={{
        queue: waitingCount,
        dispensing: dispensingCount,
      }}
      title={meta.title}
      subtitle={meta.subtitle}
      onLogout={logout}
      headerActions={
        !isSuperAdmin ? (
          <ConnectionStatusChip
            connectionState={offlineSync.connectionState}
            pendingCount={offlineSync.pendingCount}
            failedCount={offlineSync.failedCount}
            isSyncing={offlineSync.isSyncing}
            onSyncNow={() => {
              void offlineSync.syncNow()
            }}
          />
        ) : null
      }
      banner={
        !isSuperAdmin ? (
          <div className="cp-no-print">
            <OfflineSyncBanner
              isOnline={offlineSync.isOnline}
              isSyncing={offlineSync.isSyncing}
              pendingCount={offlineSync.pendingCount}
              failedItems={offlineSync.failedItems}
              onSyncNow={() => {
                void offlineSync.syncNow()
              }}
              onRetryItem={(itemId) => {
                void offlineSync.retryItem(itemId)
              }}
            />
            {view !== 'billing' ? (
              <SubscriptionStatusBanner
                subscription={subscriptionQuery.data}
                isLoading={subscriptionQuery.isLoading}
                onManageBilling={() => setView('billing')}
              />
            ) : null}
          </div>
        ) : null
      }
    >
      {view === 'super-admin' && isSuperAdmin ? <SuperAdminPage /> : null}
      {!isSuperAdmin && view === 'queue' ? (
        <QueuePage
          onOpenConsultation={(entryId) => {
            setConsultationEntryId(entryId)
            setView('consultation')
          }}
          onOpenDispensing={(entryId) => {
            setDispensingEntryId(entryId)
            setView('dispensing')
          }}
        />
      ) : null}
      {!isSuperAdmin && view === 'patients' ? <PatientsPage /> : null}
      {!isSuperAdmin && canSeeConsultation && view === 'consultation' ? (
        <ConsultationPage
          preferredQueueEntryId={consultationEntryId}
          onBackToQueue={() => {
            setConsultationEntryId(null)
            setView('queue')
          }}
          onGoToDispensing={(entryId) => {
            setConsultationEntryId(null)
            setDispensingEntryId(entryId)
            setView('dispensing')
          }}
          onConsultationFinalized={() => {
            setConsultationEntryId(null)
          }}
          onOpenTemplates={() => setView('templates')}
        />
      ) : null}
      {!isSuperAdmin && canSeeConsultation && view === 'templates' ? (
        <TemplatesPage />
      ) : null}
      {!isSuperAdmin && canSeeConsultation && view === 'staff' ? (
        <StaffPage />
      ) : null}
      {!isSuperAdmin && view === 'inventory' ? <InventoryPage /> : null}
      {!isSuperAdmin && view === 'dispensing' ? (
        <DispensingPage preferredQueueEntryId={dispensingEntryId} />
      ) : null}
      {!isSuperAdmin && view === 'summary' ? <ClinicSummaryPage /> : null}
      {!isSuperAdmin && view === 'billing' ? <SubscriptionPage /> : null}
    </AppShell>
  )
}

function AuthGate() {
  const { isAuthenticated } = useAuth()
  const [authScreen, setAuthScreen] = useState<AuthScreen>('login')

  if (!isAuthenticated) {
    return (
      <div className="relative min-h-svh">
        <div className="absolute top-4 right-4 z-10">
          <ThemeToggle />
        </div>
        {authScreen === 'register' ? (
          <RegisterPage onGoLogin={() => setAuthScreen('login')} />
        ) : (
          <LoginPage onGoRegister={() => setAuthScreen('register')} />
        )}
      </div>
    )
  }

  return <AuthenticatedWorkspace />
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RolePreviewProvider>
          <ConfirmProvider>
            <AppToaster />
            <AuthGate />
          </ConfirmProvider>
        </RolePreviewProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App
