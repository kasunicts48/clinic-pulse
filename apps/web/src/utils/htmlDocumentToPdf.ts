import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'

/**
 * Rasterize a loaded HTML document (e.g. export preview iframe) into a multi-page A4 PDF blob.
 */
export async function htmlDocumentToPdfBlob(
  documentNode: Document,
): Promise<Blob> {
  const source = documentNode.body
  if (!source) {
    throw new Error('Preview document has no body to export.')
  }

  const canvas = await html2canvas(source, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    windowWidth: Math.max(
      source.scrollWidth,
      documentNode.documentElement.scrollWidth,
      800,
    ),
    windowHeight: Math.max(
      source.scrollHeight,
      documentNode.documentElement.scrollHeight,
      600,
    ),
  })

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const marginMm = 10
  const usableWidth = pageWidth - marginMm * 2
  const usableHeight = pageHeight - marginMm * 2

  const pxPerMm = canvas.width / usableWidth
  const pageHeightPx = Math.floor(usableHeight * pxPerMm)

  let sourceY = 0
  let pageIndex = 0

  while (sourceY < canvas.height) {
    const sliceHeightPx = Math.min(pageHeightPx, canvas.height - sourceY)
    const pageCanvas = document.createElement('canvas')
    pageCanvas.width = canvas.width
    pageCanvas.height = sliceHeightPx

    const ctx = pageCanvas.getContext('2d')
    if (!ctx) {
      throw new Error('Could not create PDF page canvas.')
    }
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height)
    ctx.drawImage(
      canvas,
      0,
      sourceY,
      canvas.width,
      sliceHeightPx,
      0,
      0,
      canvas.width,
      sliceHeightPx,
    )

    const sliceHeightMm = sliceHeightPx / pxPerMm
    const imgData = pageCanvas.toDataURL('image/jpeg', 0.92)

    if (pageIndex > 0) {
      pdf.addPage()
    }
    pdf.addImage(
      imgData,
      'JPEG',
      marginMm,
      marginMm,
      usableWidth,
      sliceHeightMm,
    )

    sourceY += sliceHeightPx
    pageIndex += 1
  }

  return pdf.output('blob')
}
