import type { ReportDocument, ReportRenderer } from "./types.js";
import { validateReportDocument } from "./validation.js";

/** Creates the deterministic UTF-8 CSV renderer. String cells are neutralized against spreadsheet formula injection. */
export function createCsvReportRenderer(version = "1.0.0"): ReportRenderer {
  return Object.freeze({
    format: "csv" as const,
    name: "majikah-csv-renderer",
    version,
    mediaType: "text/csv; charset=utf-8",
    async render(document: ReportDocument): Promise<Uint8Array> {
      assertValidDocument(document);
      const records = [
        document.columns.map((column) => csvCell(column.label)),
        ...document.rows.map((row) => row.map(csvCell)),
      ];
      const text = records.map((record) => record.map(escapeCsv).join(",")).join("\r\n") + "\r\n";
      return new TextEncoder().encode(text);
    },
  });
}

/** Creates a dependency-free, single-font PDF renderer with deterministic pagination. */
export function createPdfReportRenderer(version = "1.0.0"): ReportRenderer {
  return Object.freeze({
    format: "pdf" as const,
    name: "majikah-pdf-renderer",
    version,
    mediaType: "application/pdf",
    async render(document: ReportDocument): Promise<Uint8Array> {
      assertValidDocument(document);
      return renderPdf(document);
    },
  });
}

/** Creates a dependency-free XLSX renderer using an uncompressed, standards-based OOXML ZIP package. */
export function createXlsxReportRenderer(version = "1.0.0"): ReportRenderer {
  return Object.freeze({
    format: "xlsx" as const,
    name: "majikah-xlsx-renderer",
    version,
    mediaType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    async render(document: ReportDocument): Promise<Uint8Array> {
      assertValidDocument(document);
      return renderXlsx(document);
    },
  });
}

/** Validates a document and invokes a renderer without changing its cell values. */
export async function renderReportDocument(
  document: ReportDocument,
  renderer: ReportRenderer,
): Promise<Uint8Array> {
  assertValidDocument(document);
  const bytes = await renderer.render(document);
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    throw new Error("Report renderer must return non-empty Uint8Array output bytes.");
  }
  return new Uint8Array(bytes);
}

function assertValidDocument(document: ReportDocument): void {
  const result = validateReportDocument(document);
  if (!result.valid) {
    const details = result.issues.map((issue) => issue.path + ": " + issue.message).join("; ");
    throw new Error("Report document validation failed: " + details);
  }
}

function csvCell(value: string | number | boolean | null): string {
  if (value === null) return "";
  if (typeof value !== "string") return String(value);
  // CSV is opened by spreadsheet applications. Prefix any formula-leading text,
  // including negative numeric-looking strings, with an apostrophe.
  return /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
}

function escapeCsv(value: string): string {
  return /[",\r\n]/.test(value) || /^\s|\s$/.test(value)
    ? '"' + value.replace(/"/g, '""') + '"'
    : value;
}

function renderPdf(document: ReportDocument): Uint8Array {
  const allLines: string[] = [];
  allLines.push(document.title);
  if (document.subtitle !== undefined) allLines.push(document.subtitle);
  allLines.push("");
  allLines.push(document.columns.map((column) => column.label).join(" | "));
  allLines.push("-".repeat(Math.min(110, Math.max(16, document.columns.length * 16))));
  for (const row of document.rows) {
    allLines.push(...wrapPdfLine(row.map(displayCell).join(" | "), 96));
  }
  if (document.footer !== undefined) {
    allLines.push("");
    allLines.push(...wrapPdfLine(document.footer, 96));
  }
  const pageSize = 48;
  const pages: string[][] = [];
  for (let index = 0; index < allLines.length; index += pageSize) {
    pages.push(allLines.slice(index, index + pageSize));
  }
  if (pages.length === 0) pages.push([document.title]);

  const catalogId = 1;
  const pagesId = 2;
  const firstPageId = 3;
  const pageObjectIds = pages.map((_, index) => firstPageId + index * 2);
  const fontId = firstPageId + pages.length * 2;
  const objects: string[] = [];
  objects[catalogId] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => id + " 0 R").join(" ")}] /Count ${pages.length} >>`;
  pages.forEach((lines, index) => {
    const pageId = pageObjectIds[index]!;
    const contentId = pageId + 1;
    const commands = [
      "BT",
      "/F1 9 Tf",
      "40 752 Td",
      "13 TL",
      ...lines.map((line, lineIndex) => (lineIndex === 0 ? "" : "T*") + "(" + escapePdfText(toPdfAscii(line)) + ") Tj").filter(Boolean),
      "ET",
    ].join("\n");
    objects[pageId] = `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`;
  });
  objects[fontId] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";

  let output = "%PDF-1.4\n%MAJIKAH\n";
  const offsets = [0];
  for (let index = 1; index < objects.length; index++) {
    offsets[index] = output.length;
    output += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = output.length;
  output += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let index = 1; index < objects.length; index++) {
    output += String(offsets[index] ?? 0).padStart(10, "0") + " 00000 n \n";
  }
  output += `trailer\n<< /Size ${objects.length} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(output);
}

function displayCell(value: string | number | boolean | null): string {
  return value === null ? "" : String(value);
}

function toPdfAscii(value: string): string {
  // The bundled Helvetica font uses a single-byte encoding. Preserve ASCII and replace unsupported glyphs visibly.
  return Array.from(value, (character) => {
    const code = character.codePointAt(0) ?? 63;
    return code >= 32 && code <= 126 ? character : code === 9 ? " " : "?";
  }).join("");
}

function escapePdfText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapPdfLine(value: string, width: number): string[] {
  const normalized = toPdfAscii(value.replace(/[\r\n\t]+/g, " "));
  if (normalized.length <= width) return [normalized];
  const parts: string[] = [];
  let remaining = normalized;
  while (remaining.length > width) {
    let splitAt = remaining.lastIndexOf(" ", width);
    if (splitAt < Math.floor(width / 2)) splitAt = width;
    parts.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).trimStart();
  }
  if (remaining.length > 0) parts.push(remaining);
  return parts;
}

function renderXlsx(document: ReportDocument): Uint8Array {
  const encoder = new TextEncoder();
  const rows: (readonly (string | number | boolean | null)[])[] = [
    [document.title],
    ...(document.subtitle === undefined ? [] : [[document.subtitle] as const]),
    [],
    document.columns.map((column) => column.label),
    ...document.rows,
    ...(document.footer === undefined ? [] : [[], [document.footer] as const]),
  ];
  const sheetRows = rows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => renderXlsxCell(value, columnIndex + 1, rowIndex + 1)).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;
  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>';
  const entries = [
    { name: "[Content_Types].xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>' },
    { name: "_rels/.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>' },
    { name: "xl/workbook.xml", data: workbook },
    { name: "xl/_rels/workbook.xml.rels", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: "xl/worksheets/sheet1.xml", data: worksheet },
    { name: "docProps/core.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escapeXml(document.title)}</dc:title></cp:coreProperties>` },
    { name: "docProps/app.xml", data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Majikah Accounting Engine</Application></Properties>' },
  ].map((entry) => ({ name: encoder.encode(entry.name), data: encoder.encode(entry.data) }));
  return createStoredZip(entries);
}

function renderXlsxCell(
  value: string | number | boolean | null,
  column: number,
  row: number,
): string {
  if (value === null) return "";
  const reference = columnName(column) + row;
  if (typeof value === "boolean") return `<c r="${reference}" t="b"><v>${value ? 1 : 0}</v></c>`;
  if (typeof value === "number") return `<c r="${reference}"><v>${String(value)}</v></c>`;
  return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function columnName(index: number): string {
  let value = index;
  let result = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function escapeXml(value: string): string {
  const sanitized = Array.from(value, (character) => {
    const codePoint = character.codePointAt(0) ?? 0xfffd;
    const allowed = codePoint === 0x09 || codePoint === 0x0a || codePoint === 0x0d ||
      (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
      (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
      (codePoint >= 0x10000 && codePoint <= 0x10ffff);
    return allowed ? character : "\uFFFD";
  }).join("");
  return sanitized.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

interface ZipEntry {
  readonly name: Uint8Array;
  readonly data: Uint8Array;
}

function createStoredZip(entries: readonly ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const checksum = crc32(entry.data);
    const local = new Uint8Array(30 + entry.name.length + entry.data.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 0x0021, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, entry.data.length, true);
    localView.setUint32(22, entry.data.length, true);
    localView.setUint16(26, entry.name.length, true);
    localView.setUint16(28, 0, true);
    local.set(entry.name, 30);
    local.set(entry.data, 30 + entry.name.length);
    localParts.push(local);

    const central = new Uint8Array(46 + entry.name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 0x0021, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, entry.data.length, true);
    centralView.setUint32(24, entry.data.length, true);
    centralView.setUint16(28, entry.name.length, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, offset, true);
    central.set(entry.name, 46);
    centralParts.push(central);
    offset += local.length;
  }
  const centralDirectory = concatenate(centralParts);
  const localDirectory = concatenate(localParts);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralDirectory.length, true);
  endView.setUint32(16, localDirectory.length, true);
  endView.setUint16(20, 0, true);
  return concatenate([localDirectory, centralDirectory, end]);
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concatenate(parts: readonly Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}
