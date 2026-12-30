export interface PdfMetricRow {
  label: string;
  value: string;
}

export interface PdfTableSection {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface PdfReportDocument {
  title: string;
  subtitle: string;
  generatedAt: string;
  filtersSummary: string;
  metrics: PdfMetricRow[];
  tables: PdfTableSection[];
}

function escapePdfText(value: string): string {
  return value
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function truncate(value: string, maxLen: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 3))}...`;
}

/**
 * Generates a standards-compliant binary PDF (1.4) with HemoLink branding,
 * summary metrics, structured tables, empty-state notices, and page numbers.
 * Zero external native dependencies — safe for Vercel serverless execution.
 */
export function buildReportPdfBuffer(doc: PdfReportDocument): Buffer {
  const PAGE_WIDTH = 595; // A4 pt
  const PAGE_HEIGHT = 842; // A4 pt
  const MARGIN_X = 42;
  const TOP_START_Y = 740;
  const BOTTOM_LIMIT_Y = 58;

  const pages: string[][] = [];
  let current: string[] = [];
  let y = TOP_START_Y;

  function startNewPage(isFirst: boolean) {
    current = [];
    // HemoLink Crimson Header Bar
    current.push("0.647 0.110 0.188 rg");
    current.push(`0 ${PAGE_HEIGHT - 64} ${PAGE_WIDTH} 64 re f`);

    current.push("1 1 1 rg");
    current.push("BT /F2 16 Tf");
    current.push(`${MARGIN_X} ${PAGE_HEIGHT - 36} Td (${escapePdfText("HemoLink")}) Tj ET`);
    current.push("BT /F1 10 Tf");
    current.push(`${MARGIN_X + 86} ${PAGE_HEIGHT - 36} Td (${escapePdfText("Reports & Analytics")}) Tj ET`);
    current.push("BT /F1 9 Tf");
    current.push(
      `${PAGE_WIDTH - 210} ${PAGE_HEIGHT - 36} Td (${escapePdfText(`Generated: ${doc.generatedAt}`)}) Tj ET`
    );

    if (isFirst) {
      y = PAGE_HEIGHT - 96;
      current.push("0.125 0.176 0.169 rg");
      current.push("BT /F2 18 Tf");
      current.push(`${MARGIN_X} ${y} Td (${escapePdfText(truncate(doc.title, 60))}) Tj ET`);
      y -= 18;
      current.push("0.408 0.451 0.435 rg");
      current.push("BT /F1 10 Tf");
      current.push(`${MARGIN_X} ${y} Td (${escapePdfText(truncate(doc.subtitle, 90))}) Tj ET`);
      y -= 15;
      current.push("BT /F1 9 Tf");
      current.push(
        `${MARGIN_X} ${y} Td (${escapePdfText(truncate(`Filters: ${doc.filtersSummary}`, 95))}) Tj ET`
      );
      y -= 16;
      // Subtle divider
      current.push("0.910 0.894 0.871 RG 1 w");
      current.push(`${MARGIN_X} ${y} m ${PAGE_WIDTH - MARGIN_X} ${y} l S`);
      y -= 20;
    } else {
      y = PAGE_HEIGHT - 96;
    }

    pages.push(current);
  }

  function ensureSpace(needed: number) {
    if (y - needed < BOTTOM_LIMIT_Y) {
      startNewPage(false);
    }
  }

  startNewPage(true);

  // Summary Metrics Section
  if (doc.metrics.length > 0) {
    ensureSpace(32);
    current.push("0.125 0.176 0.169 rg");
    current.push("BT /F2 12 Tf");
    current.push(`${MARGIN_X} ${y} Td (Summary Metrics) Tj ET`);
    y -= 18;

    const cols = 2;
    const colWidth = (PAGE_WIDTH - MARGIN_X * 2) / cols;
    for (let i = 0; i < doc.metrics.length; i += cols) {
      ensureSpace(22);
      for (let c = 0; c < cols; c++) {
        const metric = doc.metrics[i + c];
        if (!metric) continue;
        const x = MARGIN_X + c * colWidth;
        current.push("0.969 0.949 0.922 rg");
        current.push(`${x} ${y - 6} ${colWidth - 10} 20 re f`);
        current.push("0.408 0.451 0.435 rg");
        current.push("BT /F1 9 Tf");
        current.push(`${x + 8} ${y + 1} Td (${escapePdfText(truncate(metric.label, 28))}) Tj ET`);
        current.push("0.125 0.176 0.169 rg");
        current.push("BT /F2 10 Tf");
        current.push(
          `${x + colWidth - 78} ${y + 1} Td (${escapePdfText(truncate(metric.value, 14))}) Tj ET`
        );
      }
      y -= 26;
    }
    y -= 10;
  }

  // Table Sections
  for (const table of doc.tables) {
    ensureSpace(56);
    current.push("0.125 0.176 0.169 rg");
    current.push("BT /F2 12 Tf");
    current.push(`${MARGIN_X} ${y} Td (${escapePdfText(truncate(table.title, 70))}) Tj ET`);
    y -= 18;

    const colCount = Math.max(1, table.headers.length);
    const totalW = PAGE_WIDTH - MARGIN_X * 2;
    const colW = totalW / colCount;

    // Header row background
    current.push("0.969 0.949 0.922 rg");
    current.push(`${MARGIN_X} ${y - 5} ${totalW} 18 re f`);
    current.push("0.125 0.176 0.169 rg");
    table.headers.forEach((header, idx) => {
      const x = MARGIN_X + idx * colW + 6;
      current.push("BT /F2 8.5 Tf");
      current.push(`${x} ${y + 1} Td (${escapePdfText(truncate(header, 22))}) Tj ET`);
    });
    y -= 20;

    if (table.rows.length === 0) {
      ensureSpace(20);
      current.push("0.408 0.451 0.435 rg");
      current.push("BT /F1 9 Tf");
      current.push(
        `${MARGIN_X + 6} ${y} Td (No data available for the selected filters.) Tj ET`
      );
      y -= 22;
      continue;
    }

    for (const row of table.rows) {
      ensureSpace(18);
      current.push("0.200 0.240 0.230 rg");
      row.forEach((cell, idx) => {
        const x = MARGIN_X + idx * colW + 6;
        current.push("BT /F1 8.5 Tf");
        current.push(`${x} ${y} Td (${escapePdfText(truncate(cell, 24))}) Tj ET`);
      });
      current.push("0.910 0.894 0.871 RG 0.5 w");
      current.push(`${MARGIN_X} ${y - 4} m ${PAGE_WIDTH - MARGIN_X} ${y - 4} l S`);
      y -= 16;
    }
    y -= 16;
  }

  // Add page numbers & footer disclaimer to every page
  const totalPages = pages.length;
  pages.forEach((ops, index) => {
    ops.push("0.910 0.894 0.871 RG 0.5 w");
    ops.push(`${MARGIN_X} 42 m ${PAGE_WIDTH - MARGIN_X} 42 l S`);
    ops.push("0.408 0.451 0.435 rg");
    ops.push("BT /F1 8 Tf");
    ops.push(
      `${MARGIN_X} 28 Td (HemoLink - Verified database report. Contains no private contact information.) Tj ET`
    );
    ops.push("BT /F1 8 Tf");
    ops.push(
      `${PAGE_WIDTH - 96} 28 Td (Page ${index + 1} of ${totalPages}) Tj ET`
    );
  });

  // Assemble PDF objects
  const objects: string[] = [];
  const addObject = (content: string): number => {
    objects.push(content);
    return objects.length;
  };

  const catalogId = addObject(""); // placeholder
  const pagesId = addObject(""); // placeholder
  const fontRegularId = addObject(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  );
  const fontBoldId = addObject(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"
  );

  const pageIds: number[] = [];
  for (const ops of pages) {
    const streamData = ops.join("\n");
    const contentId = addObject(
      `<< /Length ${Buffer.byteLength(streamData, "utf8")} >>\nstream\n${streamData}\nendstream`
    );
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}
