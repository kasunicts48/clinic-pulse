import { useEffect, useId, useRef, useState } from 'react'
import {
  downloadTenantExport,
  exportTenantData,
} from '../../services/clinicService'
import { htmlDocumentToPdfBlob } from '../../utils/htmlDocumentToPdf'
import { notify } from '../../utils/notify'
import { toUserFacingMessage } from '../../utils/userFacingError'
import { SkeletonProfile } from '../ui/Skeleton'

export interface PdpaExportPreviewModalProps {
  open: boolean
  tenantId: string
  onClose: () => void
  /** Called after a successful PDF download (e.g. refresh audit log). */
  onDownloaded?: () => void
}

/**
 * Receipt-style preview for PDPA export: styled HTML tables, then Download PDF
 * that matches the preview (client-rendered from the iframe document).
 */
export function PdpaExportPreviewModal({
  open,
  tenantId,
  onClose,
  onDownloaded,
}: PdpaExportPreviewModalProps) {
  const titleId = useId()
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewReady, setPreviewReady] = useState(false)
  const [isLoadingPreview, setIsLoadingPreview] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)

  useEffect(() => {
    if (!open) {
      return
    }

    let cancelled = false
    let objectUrl: string | null = null

    setIsLoadingPreview(true)
    setPreviewReady(false)
    setPreviewUrl(null)

    void (async () => {
      try {
        const file = await exportTenantData(tenantId, 'html', { embed: true })
        if (cancelled) return
        objectUrl = URL.createObjectURL(file.blob)
        setPreviewUrl(objectUrl)
      } catch (error: unknown) {
        if (cancelled) return
        notify.error(
          toUserFacingMessage(error, "Couldn't load the export preview."),
        )
      } finally {
        if (!cancelled) {
          setIsLoadingPreview(false)
        }
      }
    })()

    return () => {
      cancelled = true
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [open, tenantId])

  useEffect(() => {
    if (open) return
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current)
      return null
    })
    setPreviewReady(false)
    setIsDownloading(false)
  }, [open])

  if (!open) {
    return null
  }

  const handleDownloadPdf = async () => {
    setIsDownloading(true)
    try {
      const previewDoc = iframeRef.current?.contentDocument
      if (!previewDoc?.body) {
        throw new Error('Export preview is not ready yet.')
      }

      // Render PDF from the same HTML the user sees; audit via server pdf export.
      const [pdfBlob, auditFile] = await Promise.all([
        htmlDocumentToPdfBlob(previewDoc),
        exportTenantData(tenantId, 'pdf'),
      ])

      downloadTenantExport({
        blob: pdfBlob,
        filename: auditFile.filename,
        contentType: 'application/pdf',
      })
      onDownloaded?.()
      onClose()
    } catch (error: unknown) {
      notify.error(
        toUserFacingMessage(error, "Couldn't download the PDF export."),
      )
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-3 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[min(92svh,52rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
      >
        <div className="border-b border-border px-4 py-3">
          <h2 id={titleId} className="cp-section-title">
            PDPA export preview
          </h2>
          <p className="cp-section-sub mt-1">
            Review tables below, then download the PDF package — or cancel.
          </p>
        </div>

        <div className="border-b border-border bg-canvas px-4 py-2 text-xs text-muted">
          Export preview — Download PDF matches this layout
        </div>

        <div className="min-h-0 flex-1 overflow-hidden bg-surface-muted p-3">
          {isLoadingPreview ? (
            <div className="rounded-lg border border-border bg-surface p-4">
              <SkeletonProfile label="Loading export preview" />
            </div>
          ) : null}
          {previewUrl ? (
            <iframe
              ref={iframeRef}
              title="PDPA data export preview"
              src={previewUrl}
              onLoad={() => {
                setPreviewReady(true)
              }}
              className="h-[min(58svh,36rem)] w-full rounded-xl border border-border bg-white shadow-sm"
            />
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3">
          <button
            type="button"
            className="cp-btn"
            disabled={isDownloading}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="cp-btn-primary"
            disabled={
              isDownloading ||
              isLoadingPreview ||
              !previewReady ||
              !previewUrl
            }
            onClick={() => {
              void handleDownloadPdf()
            }}
          >
            {isDownloading ? 'Downloading…' : 'Download PDF'}
          </button>
        </div>
      </div>
    </div>
  )
}
