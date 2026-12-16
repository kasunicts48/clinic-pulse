import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { CatalogImportPreviewModal } from '../components/inventory/CatalogImportPreviewModal'
import { InventoryAlertSummary } from '../components/inventory/InventoryAlertSummary'
import { InventoryStockTable } from '../components/inventory/InventoryStockTable'
import { MultiStockEntryModal } from '../components/inventory/MultiStockEntryModal'
import {
  StockEntryModal,
  type StockEntryMode,
  type StockEntryPayload,
} from '../components/inventory/StockEntryModal'
import { useConfirm } from '../hooks/useConfirm'
import { getActiveTenantId } from '../services/authService'
import {
  activateInventoryItem,
  createInventoryItem,
  createInventoryItemsBatch,
  deactivateInventoryItem,
  importDrugCatalog,
  listDrugCatalog,
  listInventory,
  updateInventoryItem,
} from '../services/clinicService'
import type {
  ImportCatalogResult,
  InventoryItem,
  MasterDrugCatalogItem,
} from '../types/clinic'
import type { CreateInventoryItemInput } from '../types/clinicApi'
import { getExpiryRisk, isLowStock } from '../utils/inventoryStock'
import { buildStockMedicineSuggestions } from '../utils/stockSuggestions'
import { notifyStatus as setStatus } from '../utils/notify'
import { toUserFacingMessage } from '../utils/userFacingError'

type InventoryFilter = 'ALL' | 'LOW' | 'EXPIRED' | 'D30' | 'D60' | 'D90'

export function InventoryPage() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const TENANT_ID = getActiveTenantId()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<InventoryFilter>('ALL')
  const [showArchived, setShowArchived] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<StockEntryMode>('create')
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null)
  const [multiStockOpen, setMultiStockOpen] = useState(false)
  const [catalogPreviewOpen, setCatalogPreviewOpen] = useState(false)
  const [catalogPreview, setCatalogPreview] = useState<MasterDrugCatalogItem[]>(
    [],
  )
  const [catalogPreviewLoading, setCatalogPreviewLoading] = useState(false)
  const [importResult, setImportResult] = useState<ImportCatalogResult | null>(
    null,
  )
  const [importError, setImportError] = useState<string | null>(null)
  const inventoryQuery = useQuery({
    queryKey: ['inventory', TENANT_ID, showArchived],
    queryFn: () =>
      listInventory(TENANT_ID, { includeInactive: showArchived }),
  })

  const drugCatalogQuery = useQuery({
    queryKey: ['drug-catalog', TENANT_ID],
    queryFn: () => listDrugCatalog(TENANT_ID),
    staleTime: 5 * 60_000,
  })

  const items = inventoryQuery.data ?? []
  const medicineSuggestions = useMemo(
    () =>
      buildStockMedicineSuggestions({
        inventory: items,
        catalog: drugCatalogQuery.data,
      }),
    [items, drugCatalogQuery.data],
  )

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

  const openCatalogPreview = async () => {
    setImportResult(null)
    setImportError(null)
    setCatalogPreviewOpen(true)
    setCatalogPreviewLoading(true)
    try {
      const catalog = await listDrugCatalog(TENANT_ID)
      setCatalogPreview(catalog.filter((item) => item.isActive))
    } catch (error: unknown) {
      setImportError(
        toUserFacingMessage(error, "Couldn't load the drug catalog preview."),
      )
      setCatalogPreview([])
    } finally {
      setCatalogPreviewLoading(false)
    }
  }

  const importCatalogMutation = useMutation({
    mutationFn: async (catalogItemIds: string[]) => {
      if (catalogItemIds.length === 0) {
        throw new Error('No active master catalog medicines available to import')
      }
      return importDrugCatalog(TENANT_ID, { catalogItemIds })
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory', TENANT_ID] })
      const failed = result.failed ?? result.failedCatalogIds?.length ?? 0
      setImportResult({
        ...result,
        failed,
        failedCatalogIds: result.failedCatalogIds ?? [],
      })
      setImportError(null)
      setStatus(
        `Catalog import: ${result.imported} imported, ${result.skipped} skipped, ${failed} failed (batch ${result.batchNumber}).`,
        failed > 0 ? 'error' : 'success',
      )
    },
    onError: (error: unknown) => {
      const message = toUserFacingMessage(
        error,
        "Couldn't import the drug catalog.",
      )
      setImportError(message)
      setImportResult(null)
      setStatus(message, 'error')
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

  const archiveMutation = useMutation({
    mutationFn: (itemId: string) => deactivateInventoryItem(TENANT_ID, itemId),
    onSuccess: async (item) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory', TENANT_ID] })
      setStatus(
        `Archived ${item.brandName} (batch ${item.batchNumber}). Hidden from dispense matching.`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't archive the inventory item."),
        'error',
      )
    },
  })

  const restoreMutation = useMutation({
    mutationFn: (itemId: string) => activateInventoryItem(TENANT_ID, itemId),
    onSuccess: async (item) => {
      await queryClient.invalidateQueries({ queryKey: ['inventory', TENANT_ID] })
      setStatus(
        `Restored ${item.brandName} (batch ${item.batchNumber}).`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't restore the inventory item."),
        'error',
      )
    },
  })

  const multiSaveMutation = useMutation({
    mutationFn: async (items: CreateInventoryItemInput[]) =>
      createInventoryItemsBatch(TENANT_ID, { items }),
    onSuccess: async (result) => {
      setMultiStockOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['inventory', TENANT_ID] })
      setStatus(
        `Added ${result.created} stock item${result.created === 1 ? '' : 's'} in one batch.`,
        'success',
      )
    },
    onError: (error: unknown) => {
      setStatus(
        toUserFacingMessage(error, "Couldn't save the stock batch."),
        'error',
      )
    },
  })

  return (
    <div className="cp-page">
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          disabled={importCatalogMutation.isPending}
          onClick={() => {
            void openCatalogPreview()
          }}
          className="cp-btn"
        >
          Import baseline catalog
        </button>
        <button
          type="button"
          onClick={() => setMultiStockOpen(true)}
          className="cp-btn"
        >
          Add multiple stock items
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
          <div className="cp-card cp-card-pad flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search generic, brand, batch…"
                className="cp-input sm:max-w-sm"
              />
              <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={showArchived}
                  onChange={(event) => setShowArchived(event.target.checked)}
                />
                Show archived
              </label>
            </div>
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
                  className={filter === id ? 'cp-chip-active' : 'cp-chip'}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <InventoryStockTable
            items={filteredItems}
            isLoading={inventoryQuery.isLoading}
            isArchiveBusy={
              archiveMutation.isPending || restoreMutation.isPending
            }
            onEditItem={(item) => {
              setModalMode('edit')
              setEditingItem(item)
              setModalOpen(true)
            }}
            onArchiveItem={(item) => {
              void (async () => {
                const ok = await confirm({
                  title: 'Archive inventory batch?',
                  description: `Archive ${item.brandName} (batch ${item.batchNumber}). It will be hidden from stock lists and dispense matching. Past prescriptions keep their link.`,
                  confirmLabel: 'Archive',
                  tone: 'danger',
                })
                if (!ok) return
                archiveMutation.mutate(item.id)
              })()
            }}
            onRestoreItem={(item) => {
              void (async () => {
                const ok = await confirm({
                  title: 'Restore inventory batch?',
                  description: `Restore ${item.brandName} (batch ${item.batchNumber}) to active stock.`,
                  confirmLabel: 'Restore',
                  tone: 'primary',
                })
                if (!ok) return
                restoreMutation.mutate(item.id)
              })()
            }}
          />
        </div>

        <aside className="cp-card cp-card-pad xl:col-span-1">
          <h2 className="cp-section-title">Stock tips</h2>
          <p className="cp-section-sub mt-1.5">
            Pack ↔ loose conversion applies on intake and in-house dispense.
            Expired and ≤30-day batches are highlighted in the table.
          </p>
        </aside>
      </div>

      <StockEntryModal
        open={modalOpen}
        mode={modalMode}
        item={editingItem}
        medicineSuggestions={medicineSuggestions}
        isSubmitting={saveMutation.isPending}
        onClose={() => {
          setModalOpen(false)
          setEditingItem(null)
        }}
        onSubmit={(payload) => {
          saveMutation.mutate(payload)
        }}
      />

      <MultiStockEntryModal
        open={multiStockOpen}
        medicineSuggestions={medicineSuggestions}
        isSubmitting={multiSaveMutation.isPending}
        onClose={() => {
          if (!multiSaveMutation.isPending) {
            setMultiStockOpen(false)
          }
        }}
        onSubmit={(items) => {
          multiSaveMutation.mutate(items)
        }}
      />

      <CatalogImportPreviewModal
        open={catalogPreviewOpen}
        catalog={catalogPreview}
        inventory={items}
        isLoading={catalogPreviewLoading}
        isImporting={importCatalogMutation.isPending}
        importResult={importResult}
        importError={importError}
        onClose={() => {
          if (importCatalogMutation.isPending) {
            return
          }
          setCatalogPreviewOpen(false)
          setImportResult(null)
          setImportError(null)
        }}
        onConfirmImport={(catalogItemIds) => {
          setImportResult(null)
          setImportError(null)
          importCatalogMutation.mutate(catalogItemIds)
        }}
      />
    </div>
  )
}
