import type { ListWidget } from "@/types/schema";
import { newId } from "@/utils/id";

export type ListImportPayload = Pick<ListWidget, "columns" | "rows">;

/** RFC 4180-style CSV (comma-separated, quoted fields). */
export function parseCsvToMatrix(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, "");
  if (!s.trim()) return [];

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (c === "\r") {
      if (s[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
      continue;
    }
    if (c === "\n") {
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
      continue;
    }
    field += c;
  }

  row.push(field);
  rows.push(row);

  while (
    rows.length > 0 &&
    rows[rows.length - 1].every((cell) => cell === "")
  ) {
    rows.pop();
  }

  return rows;
}

function escapeCsvCell(cell: string): string {
  if (/[",\n\r]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

function normalizeMatrix(raw: unknown[][]): string[][] {
  if (!raw.length) return [];
  const maxW = Math.max(
    raw[0]?.length ?? 0,
    ...raw.slice(1).map((r) => r?.length ?? 0),
    1
  );
  return raw.map((row) =>
    Array.from({ length: maxW }, (_, i) => {
      const v = row?.[i];
      if (v == null || v === "") return "";
      return String(v);
    })
  );
}

/** Build list columns + rows from the first sheet (row 0 = headers). */
export function buildListFromMatrix(matrix: unknown[][]): ListImportPayload | null {
  const rowsStr = normalizeMatrix(matrix);
  if (!rowsStr.length) return null;

  const maxW = Math.max(
    rowsStr[0].length,
    ...rowsStr.slice(1).map((r) => r.length),
    1
  );
  const header = rowsStr[0] ?? [];
  const labels = Array.from({ length: maxW }, (_, i) => {
    const s = (header[i] ?? "").trim();
    return s || `Column ${i + 1}`;
  });

  const columns = labels.map((label, order) => ({
    id: newId(),
    label,
    copyEnabled: true,
    order,
    widthPx: null,
  }));
  const colIds = columns.map((c) => c.id);

  const dataRows = rowsStr.slice(1);
  const rows = dataRows.map((row, order) => {
    const cells: Record<string, string> = {};
    for (let i = 0; i < maxW; i++) {
      cells[colIds[i]] = row[i] ?? "";
    }
    return { id: newId(), cells, order };
  });

  if (!rows.length) {
    const cells: Record<string, string> = {};
    for (const c of columns) cells[c.id] = "";
    return { columns, rows: [{ id: newId(), cells, order: 0 }] };
  }

  return { columns, rows };
}

function fileLooksLikeCsv(file: File): boolean {
  const n = file.name.toLowerCase();
  return (
    n.endsWith(".csv") ||
    file.type === "text/csv" ||
    file.type === "application/csv" ||
    file.type === "text/comma-separated-values"
  );
}

export async function readFirstSheetMatrix(file: File): Promise<unknown[][]> {
  if (fileLooksLikeCsv(file)) {
    const text = await file.text();
    return parseCsvToMatrix(text);
  }

  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const name = wb.SheetNames[0];
  if (!name) return [];
  const sheet = wb.Sheets[name];
  return XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: "",
    raw: false,
  }) as unknown[][];
}

export function downloadListCsv(widget: ListWidget): void {
  const cols = [...widget.columns].sort((a, b) => a.order - b.order);
  const rows = [...widget.rows].sort((a, b) => a.order - b.order);
  const lines = [
    cols.map((c) => escapeCsvCell(c.label)).join(","),
    ...rows.map((r) =>
      cols.map((c) => escapeCsvCell(r.cells[c.id] ?? "")).join(",")
    ),
  ];
  const body = lines.join("\r\n");
  const blob = new Blob([`\uFEFF${body}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "list-export.csv";
  a.rel = "noopener";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export async function downloadListSpreadsheet(widget: ListWidget): Promise<void> {
  const XLSX = await import("xlsx");
  const cols = [...widget.columns].sort((a, b) => a.order - b.order);
  const rows = [...widget.rows].sort((a, b) => a.order - b.order);
  const aoa = [
    cols.map((c) => c.label),
    ...rows.map((r) => cols.map((c) => r.cells[c.id] ?? "")),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "List");
  XLSX.writeFile(wb, "list-export.xlsx", { bookType: "xlsx" });
}
