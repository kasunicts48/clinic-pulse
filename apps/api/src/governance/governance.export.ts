function csvEscape(value: unknown): string {
  const raw =
    value === null || value === undefined
      ? ''
      : Array.isArray(value)
        ? value.join('; ')
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value);
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function toCsv(
  headers: string[],
  rows: Array<Record<string, unknown>>,
): string {
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(headers.map((header) => csvEscape(row[header])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

export function buildCombinedCsv(sections: Array<{ name: string; csv: string }>) {
  return sections
    .map((section) => `# ${section.name}\n${section.csv.trimEnd()}`)
    .join('\n\n');
}

export function buildPrintableHtml(input: {
  clinicName: string;
  tenantId: string;
  generatedAt: string;
  sections: Array<{ title: string; headers: string[]; rows: string[][] }>;
  /** When true, open the browser print dialog after load. */
  autoPrint?: boolean;
  /** When false, omit on-page Print/Close chrome (for in-app modal iframe). */
  showChrome?: boolean;
}): string {
  const tables = input.sections
    .map((section) => {
      const head = section.headers
        .map((h) => `<th>${escapeHtml(h)}</th>`)
        .join('');
      const body =
        section.rows.length === 0
          ? `<tr><td colspan="${section.headers.length}">No records</td></tr>`
          : section.rows
              .map(
                (row) =>
                  `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`,
              )
              .join('');
      return `<section><h2>${escapeHtml(section.title)}</h2><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></section>`;
    })
    .join('\n');

  const showChrome = input.showChrome !== false;
  const autoPrintScript =
    input.autoPrint && showChrome
      ? `<script>
  window.addEventListener('load', function () {
    window.setTimeout(function () { window.print(); }, 250);
  });
</script>`
      : '';

  const chrome = showChrome
    ? `<div class="actions">
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
    <button type="button" class="secondary" onclick="window.close()">Close preview</button>
  </div>
  <p class="hint">Use your browser’s print dialog and choose “Save as PDF” for a styled PDF copy of this export.</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>ClinicPulse data export — ${escapeHtml(input.clinicName)}</title>
  <style>
    @page { margin: 12mm; }
    body { font-family: Georgia, "Times New Roman", serif; color: #111; font-size: 11px; line-height: 1.35; margin: 16px; background: #fff; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .meta { color: #444; margin-bottom: 16px; }
    h2 { font-size: 14px; margin: 18px 0 8px; border-bottom: 1px solid #ccc; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { background: #f3f3f3; font-weight: 600; }
    .actions { margin: 0 0 20px; display: flex; gap: 8px; flex-wrap: wrap; }
    .actions button {
      font: inherit; font-size: 12px; padding: 8px 12px; cursor: pointer;
      border: 1px solid #222; background: #111; color: #fff; border-radius: 6px;
    }
    .actions button.secondary { background: #fff; color: #111; }
    .hint { color: #555; font-size: 11px; margin: 0 0 16px; }
    @media print {
      .actions, .hint { display: none; }
      body { margin: 0; }
    }
  </style>
</head>
<body>
  ${chrome}
  <h1>${escapeHtml(input.clinicName)} — PDPA data export</h1>
  <p class="meta">tenant_id: ${escapeHtml(input.tenantId)} · generated ${escapeHtml(input.generatedAt)}</p>
  ${tables}
  ${autoPrintScript}
</body>
</html>`;
}

function pdfEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    // Helvetica WinAnsi-safe: drop unsupported glyphs.
    .replace(/[^\x20-\x7E]/g, '?');
}

function chunkLines(lines: string[], pageSize: number): string[][] {
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += pageSize) {
    pages.push(lines.slice(i, i + pageSize));
  }
  return pages.length > 0 ? pages : [['']];
}

/**
 * Multi-page text PDF for direct download (no browser print dialog).
 * Mirrors the HTML export sections as plain tabular lines.
 */
export function buildExportPdf(input: {
  clinicName: string;
  tenantId: string;
  generatedAt: string;
  sections: Array<{ title: string; headers: string[]; rows: string[][] }>;
}): Buffer {
  const lines: string[] = [
    `${input.clinicName} — PDPA data export`,
    `tenant_id: ${input.tenantId}`,
    `generated: ${input.generatedAt}`,
    '',
  ];

  for (const section of input.sections) {
    lines.push(`== ${section.title} ==`);
    lines.push(section.headers.join(' | '));
    lines.push('-'.repeat(72));
    if (section.rows.length === 0) {
      lines.push('(No records)');
    } else {
      for (const row of section.rows) {
        lines.push(row.map((cell) => cell.replace(/\s+/g, ' ').trim()).join(' | ').slice(0, 110));
      }
    }
    lines.push('');
  }

  const pages = chunkLines(lines, 48);
  const pageCount = pages.length;
  const objects: string[] = [];

  // 1: Catalog, 2: Pages, then per page: Page + Content, finally Font.
  const fontObjNum = 3 + pageCount * 2;
  const pageObjNums: number[] = [];
  for (let i = 0; i < pageCount; i += 1) {
    pageObjNums.push(3 + i * 2);
  }

  objects.push(
    `1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n`,
    `2 0 obj<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageCount} >>endobj\n`,
  );

  for (let i = 0; i < pageCount; i += 1) {
    const pageObj = 3 + i * 2;
    const contentObj = pageObj + 1;
    const pageLines = pages[i].map(pdfEscape);
    const streamParts = [
      'BT',
      '/F1 10 Tf',
      '40 770 Td',
      '12 TL',
      ...pageLines.flatMap((line, index) =>
        index === 0 ? [`(${line}) Tj`] : ['T*', `(${line}) Tj`],
      ),
      'ET',
    ];
    const stream = streamParts.join('\n');
    objects.push(
      `${pageObj} 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentObj} 0 R /Resources << /Font << /F1 ${fontObjNum} 0 R >> >> >>endobj\n`,
      `${contentObj} 0 obj<< /Length ${Buffer.byteLength(stream, 'utf8')} >>stream\n${stream}\nendstream\nendobj\n`,
    );
  }

  objects.push(
    `${fontObjNum} 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n`,
  );

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += object;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
