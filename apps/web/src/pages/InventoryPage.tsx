import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { InventoryAlertSummary } from '../components/inventory/InventoryAlertSummary'
import { InventoryStockTable } from '../components/inventory/InventoryStockTable'
import {
  StockEntryModal,
  type StockEntryMode,
  type StockEntryPayload,
} from '../components/inventory/StockEntryModal'
import { StatusBanner, type StatusTone } from '../components/ui/StatusBanner'
import { useConfirm } from '../hooks/useConfirm'
import { getActiveTenantId } from '../services/authService'
import {
  createInventoryItem,
  importDrugCatalog,
  listDrugCatalog,
  listInventory,
  updateInventoryItem,
} from '../services/clinicService'
import type { InventoryItem } from '../types/clinic'
import { getExpiryRisk, isLowStock } from '../utils/inventoryStock'
import { toUserFacingMessage } from '../utils/userFacingError'

type InventoryFilter = 'ALL' | 'LOW' | 'EXPIRED' | 'D30' | 'D60' | 'D90'

export function InventoryPage() {
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const TENANT_ID = getActiveTenantId()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<InventoryFilter>('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<StockEntryMode>('create')
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
  const [statusMessage, setStatusMessage] = useState(
    'Dispensary inventory — expiry and reorder alerts are highlighted.',
  )
  const [statusTone, setStatusTone] = useState<StatusTone>('neutral')

  const setStatus = (message: string, tone: StatusTone = 'neutral') => {
    setStatusMessage(message)
    setStatusTone(tone)
  }

  const inventoryQuery = useQuery({
    queryKey: ['inventory', TENANT_ID],
    queryFn: () => listInventory(TENANT_ID),
  })

  const items = inventoryQuery.data ?? []

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return items.filter((item) => {
      if (normalized) {
        const haystack = [
          item.genericName,
          item.brandName,
          item.strength,
          item.batchNumber,
          item.dosageForm,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(normalized)) {
          return false
        }
      }
      const expiry = getExpiryRisk(item.expiryDate)
      switch (filter) {
        case 'LOW':
          return isLowStock(item)
        case 'EXPIRED':
          return expiry.level === 'EXPIRED'
        case 'D30':
          return expiry.level === 'D30'
        case 'D60':
          return expiry.level === 'D60'
        case 'D90':
          return expiry.level === 'D90'
        case 'ALL':
        default:
          return true
      }
    })
  }, [items, query, filter])

  const importCatalogMutation = useMutation({
    mutationFn: async () => {
      const catalog = await listDrugCatalog(TENANT_ID)
      const activeIds = catalog.filter((item) => item.isActive).map((item) => item.id)
      if (activeIds.length === 0) {
        throw new Error('No active master catalog medicines available to import')
      }
      return importDrugCatalog(TENANT_ID, { catalogItemIds: activeIds })
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory', TENANT_ID] })
      setStatus(
        `Catalog import: ${result.imported} added, ${result.skipped} skipped (batch ${result.batchNumber}).`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't import the drug catalog."),
        'error',
      )
    },
  })

  const saveMutation = useMutation({
    mutationFn: async (payload: StockEntryPayload) => {
      if (payload.mode === 'create') {
        return createInventoryItem(TENANT_ID, {
          genericName: payload.genericName,
          brandName: payload.brandName,
          strength: payload.strength,
          dosageForm: payload.dosageForm,
          batchNumber: payload.batchNumber,
          expiryDate: payload.expiryDate,
          packUnit: payload.packUnit,
          looseUnit: payload.looseUnit,
          looseUnitsPerPack: payload.looseUnitsPerPack,
          reorderLevelLoose: payload.reorderLevelLoose,
          unitCostPerLoose: payload.unitCostPerLoose,
          sellingPricePerLoose: payload.sellingPricePerLoose,
          initialPackQuantity: Math.max(0, payload.packsDelta),
          initialLooseQuantity: Math.max(0, payload.looseDelta),
        })
      }
      if (!payload.inventoryItemId) {
        throw new Error('Missing inventory item id for edit')
      }
      return updateInventoryItem(TENANT_ID, {
        inventoryItemId: payload.inventoryItemId,
        genericName: payload.genericName,
        brandName: payload.brandName,
        strength: payload.strength,
        dosageForm: payload.dosageForm,
        batchNumber: payload.batchNumber,
        expiryDate: payload.expiryDate,
        reorderLevelLoose: payload.reorderLevelLoose,
        unitCostPerLoose: payload.unitCostPerLoose,
        sellingPricePerLoose: payload.sellingPricePerLoose,
        packsToAdd: Math.max(0, payload.packsDelta),
        looseDelta: payload.looseDelta,
      })
    },
    onSuccess: async (item) => {
      setModalOpen(false)
      setEditingItem(null)
      await queryClient.invalidateQueries({ queryKey: ['inventory', TENANT_ID] })
      setStatus(
        `Saved ${item.brandName} (${item.genericName}) — stock ${item.looseStockQuantity}.`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't save the inventory item."),
        'error',
      )
    },
  })

  return (
    <div className="cp-page">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={importCatalogMutation.isPending}
          onClick={() => {
            void (async () => {
              const ok = await confirm({
                title: 'Import baseline catalog?',
                description:
                  'Import all active master-catalog medicines into this clinic inventory. Existing matching batches may be skipped.',
                confirmLabel: 'Import catalog',
                tone: 'primary',
              })
              if (!ok) return
              importCatalogMutation.mutate()
            })()
          }}
          className="cp-btn"
        >
          Import baseline catalog
        </button>
        <button
          type="button"
          onClick={() => {
            setModalMode('create')
            setEditingItem(null)
            setModalOpen(true)
          }}
          className="cp-btn-primary"
        >
          Add stock
        </button>
      </div>

      <InventoryAlertSummary items={items} />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <div className="cp-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search generic, brand, batch…"
              className="cp-input sm:max-w-sm"
            />
            <div
              className="flex flex-wrap gap-1.5"
              role="tablist"
              aria-label="Inventory filter"
            >
              {(
                [
                  ['ALL', 'All'],
                  ['LOW', 'Low stock'],
                  ['EXPIRED', 'Expired'],
                  ['D30', '≤30d'],
                  ['D60', '≤60d'],
                  ['D90', '≤90d'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={filter === id}
                  onClick={() => setFilter(id)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                    filter === id
                      ? 'border-accent bg-accent text-white dark:text-gray-950'
                      : 'border-border-strong bg-surface text-muted hover:bg-surface-muted'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <InventoryStockTable
            items={filteredItems}
            isLoading={inventoryQuery.isLoading}
            onEditItem={(item) => {
              setModalMode('edit')
              setEditingItem(item)
              setModalOpen(true)
            }}
          />
        </div>

        <aside className="cp-card p-4 xl:col-span-1">
          <h2 className="cp-section-title">Stock tips</h2>
          <p className="mt-1 text-sm text-muted">
            Pack ↔ loose conversion applies on intake and IN_HOUSE dispense.
            Expired and ≤30-day batches are highlighted in the table.
          </p>
          <StatusBanner
            className="mt-3"
            message={statusMessage}
            tone={statusTone}
          />
        </aside>
      </div>

      <StockEntryModal
        open={modalOpen}
        mode={modalMode}
        item={editingItem}
        isSubmitting={saveMutation.isPending}
        onClose={() => {
          setModalOpen(false)
          setEditingItem(null)
        }}
        onSubmit={(payload) => {
          saveMutation.mutate(payload)
        }}
      />
    </div>
  )
}
