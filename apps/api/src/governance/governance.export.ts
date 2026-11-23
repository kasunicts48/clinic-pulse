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

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>ClinicPulse data export — ${escapeHtml(input.clinicName)}</title>
  <style>
    @page { margin: 12mm; }
    body { font-family: Georgia, "Times New Roman", serif; color: #111; font-size: 11px; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .meta { color: #444; margin-bottom: 16px; }
    h2 { font-size: 14px; margin: 18px 0 8px; border-bottom: 1px solid #ccc; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { background: #f3f3f3; }
    .actions { margin: 12px 0 20px; }
    @media print { .actions { display: none; } }
  </style>
</head>
<body>
  <div class="actions">
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <h1>${escapeHtml(input.clinicName)} — PDPA data export</h1>
  <p class="meta">tenant_id: ${escapeHtml(input.tenantId)} · generated ${escapeHtml(input.generatedAt)}</p>
  ${tables}
</body>
</html>`;
}

/**
 * Minimal single-page PDF (text lines) for automated download without extra deps.
 * Suitable for retention archives; printable HTML remains the rich layout.
 */
export function buildSimplePdf(lines: string[]): Buffer {
  const sanitized = lines.map((line) =>
    line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'),
  );
  const contentLines = [
    'BT',
    '/F1 10 Tf',
    '50 780 Td',
    '14 TL',
    ...sanitized.flatMap((line, index) =>
      index === 0 ? [`(${line}) Tj`] : ['T*', `(${line}) Tj`],
    ),
    'ET',
  ];
  const stream = contentLines.join('\n');
  const objects = [
    '1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n',
    '2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n',
    '3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n',
    `4 0 obj<< /Length ${Buffer.byteLength(stream, 'utf8')} >>stream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n',
  ];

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
