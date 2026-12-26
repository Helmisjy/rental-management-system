import { BadRequestException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';

export interface ParsedSpreadsheetRow {
  rowNumber: number;
  values: Record<string, string>;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  mei: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  agu: 8,
  sep: 9,
  oct: 10,
  okt: 10,
  nov: 11,
  dec: 12,
  des: 12,
};

export function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/\*+$/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function cellValueToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return cellValueToString(val.result as ExcelJS.CellValue);
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText
        .map((part) => part.text ?? '')
        .join('')
        .trim();
    }
    return '';
  }
  return String(val).trim();
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvBuffer(buffer: Buffer): ParsedSpreadsheetRow[] {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (rawLines.length < 2) {
    return [];
  }

  const headerLine = rawLines[0];
  const commaCount = (headerLine.match(/,/g) ?? []).length;
  const semiCount = (headerLine.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const headers = splitCsvLine(headerLine, delimiter).map(normalizeHeaderKey);
  const rows: ParsedSpreadsheetRow[] = [];

  for (let i = 1; i < rawLines.length; i += 1) {
    const cells = splitCsvLine(rawLines[i], delimiter);
    const values: Record<string, string> = {};
    let hasData = false;
    headers.forEach((h, idx) => {
      if (!h) return;
      const v = (cells[idx] ?? '').trim();
      if (v) hasData = true;
      values[h] = v;
    });
    if (hasData) {
      rows.push({ rowNumber: i + 1, values });
    }
  }
  return rows;
}

export async function parseSpreadsheetRows(
  buffer: Buffer,
  originalName: string,
): Promise<ParsedSpreadsheetRow[]> {
  const lower = originalName.toLowerCase();
  if (lower.endsWith('.csv')) {
    return parseCsvBuffer(buffer);
  }
  if (!lower.endsWith('.xlsx')) {
    throw new BadRequestException(
      'Format file tidak didukung. Gunakan file Excel (.xlsx) atau CSV (.csv).',
    );
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new BadRequestException('File Excel tidak memiliki worksheet.');
  }

  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber - 1] = normalizeHeaderKey(cellValueToString(cell.value));
  });

  if (headers.filter(Boolean).length === 0) {
    throw new BadRequestException(
      'Baris header (baris 1) pada file Excel kosong. Gunakan template resmi.',
    );
  }

  const rows: ParsedSpreadsheetRow[] = [];
  for (let r = 2; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const values: Record<string, string> = {};
    let hasData = false;
    for (let c = 0; c < headers.length; c += 1) {
      const h = headers[c];
      if (!h) continue;
      const v = cellValueToString(row.getCell(c + 1).value);
      if (v) hasData = true;
      values[h] = v;
    }
    if (hasData) {
      rows.push({ rowNumber: r, values });
    }
  }

  return rows;
}

export function pickFirstValue(
  values: Record<string, string>,
  aliases: string[],
): string {
  for (const key of aliases) {
    const v = values[key];
    if (v !== undefined && v !== '') return v.trim();
  }
  return '';
}

export function parseNumberCell(raw: string, fallback = 0): number {
  if (!raw) return fallback;
  // Strip currency labels/spaces
  let cleaned = raw.replace(/rp|idr|\s+/gi, '');
  // Handle thousand separators cleanly (e.g. "1.850.000" or "1,850,000")
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  } else {
    cleaned = cleaned.replace(/,/g, '.');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

export function parseBooleanCell(raw: string, fallback = false): boolean {
  if (!raw) return fallback;
  const norm = raw.trim().toLowerCase();
  if (['true', '1', 'yes', 'ya', 'y'].includes(norm)) return true;
  if (['false', '0', 'no', 'tidak', 'n'].includes(norm)) return false;
  return fallback;
}

export function parseDateCell(raw: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const d = new Date(`${trimmed.slice(0, 10)}T00:00:00.000Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmy) {
    const d = new Date(
      Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])),
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // DD MMM YYYY (e.g. 01 Jan 2028)
  const dMonY = /^(\d{1,2})\s+([a-zA-Z]{3,})\s+(\d{4})$/.exec(trimmed);
  if (dMonY) {
    const m = MONTH_MAP[dMonY[2].slice(0, 3).toLowerCase()];
    if (m) {
      const d = new Date(Date.UTC(Number(dMonY[3]), m - 1, Number(dMonY[1])));
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function styleTemplateHeader(
  sheet: ExcelJS.Worksheet,
  columnWidths: number[],
): void {
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });
  columnWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });
}
